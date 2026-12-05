/**
 * Lightweight Vertex AI SSE Stream Transformer with Sentence-Buffered Specialist Dosing Guard
 *
 * Designed for Cloudflare Workers Free (<= 10 ms CPU budget per request):
 * - Streams Vertex AI `streamGenerateContent?alt=sse` lines through a Web `TransformStream`
 *   with zero external libraries.
 * - Filters out `thought: true` internal reasoning parts so only user-facing text streams.
 * - When `applyLoungeGuard` is true (Specialist Lounge), buffers tokens up to sentence
 *   boundaries (`.`, `!`, `?`, `।`, `\n`) and runs `detectPatientDirectedDosing` BEFORE
 *   releasing each sentence downstream. If a dosing violation is detected, suppresses the
 *   offending sentence and emits a single `aegisReplace: true` event carrying
 *   `SAFE_DOSING_REPLY`, terminating unsafe generation immediately.
 */

import {
  SAFE_DOSING_REPLY,
  collectRequestText,
  detectPatientDirectedDosing,
  extractDoseAmounts,
} from "./dosingGuard";

export interface SseStreamSummary {
  promptTokens?: number;
  outputTokens?: number;
  cachedTokens?: number;
  outputGuard: "pass" | "replaced" | "off";
  finishReason?: string;
}

export interface VertexSseTransformOptions {
  applyLoungeGuard: boolean;
  requestContents: unknown;
  onComplete?: (summary: SseStreamSummary) => void | Promise<void>;
}

interface ParsedVertexChunk {
  text: string;
  finishReason?: string;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    cachedContentTokenCount?: number;
    totalTokenCount?: number;
  };
  modelVersion?: string;
  groundingMetadata?: unknown;
}

function parseVertexSseJson(rawJson: string): ParsedVertexChunk | null {
  try {
    const parsed = JSON.parse(rawJson) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: unknown; thought?: unknown }> };
        finishReason?: unknown;
        groundingMetadata?: unknown;
      }>;
      usageMetadata?: ParsedVertexChunk["usageMetadata"];
      modelVersion?: unknown;
    };

    const cand = parsed.candidates?.[0];
    const parts = cand?.content?.parts || [];
    const text = parts
      .filter((p) => !p?.thought && typeof p?.text === "string")
      .map((p) => p.text as string)
      .join("");

    return {
      text,
      finishReason: typeof cand?.finishReason === "string" ? cand.finishReason : undefined,
      usageMetadata: parsed.usageMetadata,
      modelVersion: typeof parsed.modelVersion === "string" ? parsed.modelVersion : undefined,
      groundingMetadata: cand?.groundingMetadata,
    };
  } catch {
    return null;
  }
}

/**
 * Splits `buffer` into `[readyPrefix, remainder]` at the last complete sentence boundary
 * (`.`, `!`, `?`, `।` followed by whitespace, or `\n`). Decimals like `7.9` stay intact.
 */
export function splitAtSafeSentenceBoundary(buffer: string): [string, string] {
  let splitIdx = -1;
  for (let i = 0; i < buffer.length; i++) {
    const ch = buffer[i];
    if (ch === "\n") {
      splitIdx = i + 1;
    } else if (
      (ch === "." || ch === "!" || ch === "?" || ch === "।") &&
      i + 1 < buffer.length &&
      /\s/.test(buffer[i + 1])
    ) {
      splitIdx = i + 2;
    }
  }
  if (splitIdx <= 0) {
    return ["", buffer];
  }
  return [buffer.slice(0, splitIdx), buffer.slice(splitIdx)];
}

function formatSseEvent(payload: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

function buildGeminiDeltaEvent(
  text: string,
  meta?: {
    finishReason?: string;
    usageMetadata?: ParsedVertexChunk["usageMetadata"];
    modelVersion?: string;
    groundingMetadata?: unknown;
    aegisReplace?: boolean;
    aegisOutputGuard?: "pass" | "replaced" | "off";
  },
): Uint8Array {
  const candidate: Record<string, unknown> = {
    content: {
      role: "model",
      parts: text ? [{ text }] : [],
    },
  };
  if (meta?.finishReason) candidate.finishReason = meta.finishReason;
  if (meta?.groundingMetadata !== undefined) candidate.groundingMetadata = meta.groundingMetadata;

  const payload: Record<string, unknown> = {
    candidates: [candidate],
  };
  if (meta?.usageMetadata) payload.usageMetadata = meta.usageMetadata;
  if (meta?.modelVersion) payload.modelVersion = meta.modelVersion;
  if (meta?.aegisReplace) payload.aegisReplace = true;
  if (meta?.aegisOutputGuard) payload.aegisOutputGuard = meta.aegisOutputGuard;
  return formatSseEvent(payload);
}

/**
 * Wraps a Vertex AI SSE `ReadableStream<Uint8Array>` with our lightweight line parser
 * and sentence-buffered Specialist Lounge dosing guard.
 */
export function createGuardedVertexSseStream(
  upstreamBody: ReadableStream<Uint8Array>,
  options: VertexSseTransformOptions,
): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const knownDoses = options.applyLoungeGuard
    ? new Set(extractDoseAmounts(collectRequestText(options.requestContents)))
    : new Set<string>();

  let lineRemainder = "";
  let sentenceBuffer = "";
  let emittedText = "";
  let guardReplaced = false;
  let lastFinishReason: string | undefined;
  let lastUsage: ParsedVertexChunk["usageMetadata"] | undefined;
  let lastModelVersion: string | undefined;
  let lastGrounding: unknown;

  const checkAndEmitGuard = (
    candidateText: string,
    controller: TransformStreamDefaultController<Uint8Array>,
  ): boolean => {
    const combined = `${emittedText}${candidateText}`;
    const verdict = detectPatientDirectedDosing(combined, { knownDoses });
    if (verdict.matched) {
      guardReplaced = true;
      sentenceBuffer = "";
      controller.enqueue(
        buildGeminiDeltaEvent(SAFE_DOSING_REPLY, {
          finishReason: "STOP",
          usageMetadata: lastUsage,
          modelVersion: lastModelVersion,
          aegisReplace: true,
          aegisOutputGuard: "replaced",
        }),
      );
      return true;
    }
    return false;
  };

  const processDataLine = (
    dataStr: string,
    controller: TransformStreamDefaultController<Uint8Array>,
  ) => {
    if (guardReplaced) return;
    const trimmed = dataStr.trim();
    if (!trimmed || trimmed === "[DONE]") return;

    const parsed = parseVertexSseJson(trimmed);
    if (!parsed) return;

    if (parsed.finishReason) lastFinishReason = parsed.finishReason;
    if (parsed.usageMetadata) lastUsage = parsed.usageMetadata;
    if (parsed.modelVersion) lastModelVersion = parsed.modelVersion;
    if (parsed.groundingMetadata !== undefined) lastGrounding = parsed.groundingMetadata;

    if (!parsed.text) {
      // Metadata-only chunk (usage / finishReason) — emitted on flush for guarded streams
      if (!options.applyLoungeGuard && (parsed.finishReason || parsed.usageMetadata)) {
        controller.enqueue(
          buildGeminiDeltaEvent("", {
            finishReason: parsed.finishReason,
            usageMetadata: parsed.usageMetadata,
            modelVersion: parsed.modelVersion,
            groundingMetadata: parsed.groundingMetadata,
            aegisOutputGuard: "off",
          }),
        );
      }
      return;
    }

    if (!options.applyLoungeGuard) {
      emittedText += parsed.text;
      controller.enqueue(
        buildGeminiDeltaEvent(parsed.text, {
          finishReason: parsed.finishReason,
          usageMetadata: parsed.usageMetadata,
          modelVersion: parsed.modelVersion,
          groundingMetadata: parsed.groundingMetadata,
          aegisOutputGuard: "off",
        }),
      );
      return;
    }

    // Sentence-buffered dosing guard for Specialist Lounge streams
    sentenceBuffer += parsed.text;
    const [ready, rest] = splitAtSafeSentenceBoundary(sentenceBuffer);
    if (ready) {
      if (checkAndEmitGuard(ready, controller)) {
        return;
      }
      emittedText += ready;
      sentenceBuffer = rest;
      controller.enqueue(
        buildGeminiDeltaEvent(ready, {
          modelVersion: lastModelVersion,
          aegisOutputGuard: "pass",
        }),
      );
    }
  };

  const transformer = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      lineRemainder += decoder.decode(chunk, { stream: true });
      const lines = lineRemainder.split(/\r?\n/);
      lineRemainder = lines.pop() ?? "";
      for (const line of lines) {
        if (line.startsWith("data:")) {
          processDataLine(line.slice(5), controller);
        }
      }
    },
    async flush(controller) {
      lineRemainder += decoder.decode();
      if (lineRemainder.trim().startsWith("data:")) {
        processDataLine(lineRemainder.trim().slice(5), controller);
      }

      if (!guardReplaced && options.applyLoungeGuard) {
        if (sentenceBuffer) {
          if (!checkAndEmitGuard(sentenceBuffer, controller)) {
            emittedText += sentenceBuffer;
            controller.enqueue(
              buildGeminiDeltaEvent(sentenceBuffer, {
                finishReason: lastFinishReason,
                usageMetadata: lastUsage,
                modelVersion: lastModelVersion,
                groundingMetadata: lastGrounding,
                aegisOutputGuard: "pass",
              }),
            );
            sentenceBuffer = "";
          }
        } else if (lastFinishReason || lastUsage || lastGrounding !== undefined) {
          controller.enqueue(
            buildGeminiDeltaEvent("", {
              finishReason: lastFinishReason,
              usageMetadata: lastUsage,
              modelVersion: lastModelVersion,
              groundingMetadata: lastGrounding,
              aegisOutputGuard: "pass",
            }),
          );
        }
      }

      const summary: SseStreamSummary = {
        promptTokens: lastUsage?.promptTokenCount,
        outputTokens: lastUsage?.candidatesTokenCount,
        cachedTokens: lastUsage?.cachedContentTokenCount,
        outputGuard: !options.applyLoungeGuard ? "off" : guardReplaced ? "replaced" : "pass",
        finishReason: lastFinishReason,
      };
      if (options.onComplete) {
        try {
          await options.onComplete(summary);
        } catch {
          // Telemetry failures must never fail stream completion
        }
      }
    },
  });

  return upstreamBody.pipeThrough(transformer);
}

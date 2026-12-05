/**
 * Native AWS Bedrock Converse API adapter for Cloudflare Workers (ap-south-1 Mumbai).
 *
 * Uses AWS Bedrock API Key Bearer authentication (zero SigV4 library overhead, <2ms CPU)
 * and normalizes responses into a dual-compatible format supporting both OpenAI
 * (`choices[0].message.content`) and native Bedrock Converse (`output.message.content`) clients.
 */

import { isPlainObject } from "./payloadSecurity";
import type { AllowedModelSpec } from "./modelRegistry";

export const DEFAULT_BEDROCK_CONVERSE_REGION = "ap-south-1";

type ConverseImageFormat = "png" | "jpeg" | "gif" | "webp";

export interface ConverseContentBlock {
  text?: string;
  image?: {
    format: ConverseImageFormat;
    source: { bytes: string };
  };
}

export interface ConverseMessage {
  role: "user" | "assistant";
  content: ConverseContentBlock[];
}

export interface ConverseRequestBody {
  messages: ConverseMessage[];
  system?: Array<{ text: string }>;
  inferenceConfig: {
    maxTokens: number;
    temperature?: number;
    topP?: number;
  };
}

function normalizeImageFormat(raw: string): ConverseImageFormat | null {
  const lower = raw.trim().toLowerCase();
  if (lower === "jpg" || lower === "jpeg" || lower === "image/jpeg" || lower === "image/jpg") {
    return "jpeg";
  }
  if (lower === "png" || lower === "image/png") return "png";
  if (lower === "webp" || lower === "image/webp") return "webp";
  if (lower === "gif" || lower === "image/gif") return "gif";
  return null;
}

function parseDataUrlImage(dataUrl: string): { format: ConverseImageFormat; bytes: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const format = normalizeImageFormat(match[1]);
  if (!format) return null;
  return { format, bytes: match[2].replace(/\s+/g, "") };
}

function convertMessageContentToBlocks(
  rawContent: unknown,
  allowImages: boolean,
): ConverseContentBlock[] {
  if (typeof rawContent === "string") {
    const trimmed = rawContent.trim();
    return trimmed ? [{ text: trimmed }] : [];
  }
  if (!Array.isArray(rawContent)) {
    return [];
  }

  const blocks: ConverseContentBlock[] = [];
  for (const part of rawContent) {
    if (typeof part === "string" && part.trim()) {
      blocks.push({ text: part.trim() });
      continue;
    }
    if (!isPlainObject(part)) continue;

    // Plain text block (OpenAI { type: "text", text } or Converse { text })
    if (typeof part.text === "string" && part.text.trim()) {
      blocks.push({ text: part.text.trim() });
      continue;
    }

    if (!allowImages) continue;

    // Native Bedrock Converse image block: { image: { format, source: { bytes } } }
    if (isPlainObject(part.image) && isPlainObject(part.image.source)) {
      const format = typeof part.image.format === "string" ? normalizeImageFormat(part.image.format) : null;
      const bytes = typeof part.image.source.bytes === "string" ? part.image.source.bytes.trim() : "";
      if (format && bytes) {
        blocks.push({ image: { format, source: { bytes } } });
      }
      continue;
    }

    // OpenAI vision block: { type: "image_url", image_url: { url: "data:image/...;base64,..." } }
    if (part.type === "image_url" && isPlainObject(part.image_url) && typeof part.image_url.url === "string") {
      const parsed = parseDataUrlImage(part.image_url.url);
      if (parsed) {
        blocks.push({ image: { format: parsed.format, source: { bytes: parsed.bytes } } });
      }
    }
  }

  return blocks;
}

/**
 * Converts a validated Edge Worker Bedrock request into a native AWS Bedrock Converse body.
 * Automatically omits `temperature` for models like `global.amazon.ergo-1.0` that reject it.
 */
export function buildConverseRequestBody(params: {
  rawMessages: unknown[];
  systemPrompt?: string;
  temperature?: number;
  maxTokens: number;
  modelSpec: AllowedModelSpec;
}): { ok: true; body: ConverseRequestBody } | { ok: false; error: string } {
  const systemBlocks: Array<{ text: string }> = [];
  if (typeof params.systemPrompt === "string" && params.systemPrompt.trim()) {
    systemBlocks.push({ text: params.systemPrompt.trim() });
  }

  const messages: ConverseMessage[] = [];
  for (const item of params.rawMessages) {
    if (!isPlainObject(item)) continue;
    const role = typeof item.role === "string" ? item.role.trim().toLowerCase() : "";
    if (role === "system") {
      const blocks = convertMessageContentToBlocks(item.content, false);
      for (const b of blocks) {
        if (b.text) systemBlocks.push({ text: b.text });
      }
      continue;
    }
    if (role !== "user" && role !== "assistant") continue;
    const blocks = convertMessageContentToBlocks(item.content, params.modelSpec.supportsVision);
    if (blocks.length > 0) {
      messages.push({ role, content: blocks });
    }
  }

  if (messages.length === 0) {
    return { ok: false, error: "Bedrock Converse requires at least one non-empty user or assistant message" };
  }

  const clampedMaxTokens = Math.max(1, Math.min(params.modelSpec.maxTokens, Math.floor(params.maxTokens)));
  const inferenceConfig: ConverseRequestBody["inferenceConfig"] = {
    maxTokens: clampedMaxTokens,
  };

  if (
    params.modelSpec.supportsTemperature &&
    typeof params.temperature === "number" &&
    Number.isFinite(params.temperature)
  ) {
    inferenceConfig.temperature = Math.max(0, Math.min(1, params.temperature));
  }

  const body: ConverseRequestBody = {
    messages,
    inferenceConfig,
  };
  if (systemBlocks.length > 0) {
    body.system = systemBlocks;
  }

  return { ok: true, body };
}

/**
 * Extracts visible text from Bedrock Converse output, cleanly skipping `reasoningContent` blocks
 * emitted by chain-of-thought models like Amazon Ergo 1.0.
 */
export function extractConverseVisibleText(raw: Record<string, unknown>): string {
  const output = isPlainObject(raw.output) ? raw.output : null;
  const message = output && isPlainObject(output.message) ? output.message : null;
  const content = message && Array.isArray(message.content) ? message.content : [];
  const textParts: string[] = [];
  for (const block of content) {
    if (isPlainObject(block) && typeof block.text === "string") {
      textParts.push(block.text);
    }
  }
  return textParts.join("").trim();
}

export function normalizeConverseResponse(
  raw: Record<string, unknown>,
  modelId: string,
  region: string,
): Record<string, unknown> {
  const text = extractConverseVisibleText(raw);
  const stopReason = typeof raw.stopReason === "string" ? raw.stopReason : "end_turn";
  const usageRaw = isPlainObject(raw.usage) ? raw.usage : {};
  const inputTokens = typeof usageRaw.inputTokens === "number" ? usageRaw.inputTokens : 0;
  const outputTokens = typeof usageRaw.outputTokens === "number" ? usageRaw.outputTokens : 0;
  const totalTokens = typeof usageRaw.totalTokens === "number" ? usageRaw.totalTokens : inputTokens + outputTokens;

  return {
    id: `bedrock-converse-${Date.now()}`,
    model: modelId,
    region,
    provider: "aws-bedrock-converse",
    stopReason,
    choices: [
      {
        index: 0,
        message: {
          role: "assistant",
          content: text,
        },
        finish_reason: stopReason === "max_tokens" ? "length" : "stop",
      },
    ],
    output: raw.output,
    usage: {
      prompt_tokens: inputTokens,
      completion_tokens: outputTokens,
      total_tokens: totalTokens,
      inputTokens,
      outputTokens,
      totalTokens,
    },
  };
}

export async function invokeBedrockConverse(params: {
  modelSpec: AllowedModelSpec;
  body: ConverseRequestBody;
  apiKey: string;
  region?: string;
  signal?: AbortSignal;
}): Promise<{ ok: true; status: number; data: Record<string, unknown> } | { ok: false; status: number; errorBody: string }> {
  const region = params.region || params.modelSpec.region || DEFAULT_BEDROCK_CONVERSE_REGION;
  const endpoint = `https://bedrock-runtime.${encodeURIComponent(region)}.amazonaws.com/model/${encodeURIComponent(params.modelSpec.id)}/converse`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
      "Authorization": `Bearer ${params.apiKey}`,
      "User-Agent": "AegisHealthAI-Edge/2.1",
    },
    body: JSON.stringify(params.body),
    signal: params.signal,
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    return { ok: false, status: response.status, errorBody };
  }

  const rawJson = (await response.json()) as Record<string, unknown>;
  const normalized = normalizeConverseResponse(rawJson, params.modelSpec.id, region);
  return { ok: true, status: 200, data: normalized };
}

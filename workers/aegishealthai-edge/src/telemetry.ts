/**
 * Zero-PHI Structured AI Telemetry for Cloudflare Workers Observability
 *
 * Emits a single compact JSON log line per AI call with token counts, latency,
 * provider/model, safety guard flags, and a 12-hex irreversible SHA-256 hash of UID.
 * NEVER logs prompt text, clinical outputs, raw UIDs, emails, or patient identifiers.
 */

import { isPlainObject } from "./payloadSecurity";

export interface ZeroPhiAiTelemetryEvent {
  event: "aegis_ai_telemetry";
  requestId: string;
  route: string;
  feature: string;
  provider: string;
  model: string;
  status: number;
  latencyMs: number;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  cachedTokens: number;
  uidHash: string;
  modelArmor: "pass" | "blocked" | "skipped" | "off";
  outputGuard: "pass" | "replaced" | "off";
}

export async function hashUidForTelemetry(uid?: string): Promise<string> {
  if (!uid || !uid.trim()) return "anon";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(uid.trim()));
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < 6; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export interface ExtractedTokenUsage {
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  cachedTokens: number;
}

function asNonNegInt(val: unknown): number {
  return typeof val === "number" && Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
}

/**
 * Extracts token usage from Gemini (`usageMetadata`), OpenAI/NIM (`usage.prompt_tokens`),
 * or AWS Bedrock Converse (`usage.inputTokens`) payloads.
 */
export function extractTokenUsageFromResponse(payload: unknown): ExtractedTokenUsage {
  if (!isPlainObject(payload)) {
    return { promptTokens: 0, outputTokens: 0, totalTokens: 0, cachedTokens: 0 };
  }

  // Gemini / Vertex AI format
  if (isPlainObject(payload.usageMetadata)) {
    const um = payload.usageMetadata;
    const promptTokens = asNonNegInt(um.promptTokenCount);
    const outputTokens = asNonNegInt(um.candidatesTokenCount) + asNonNegInt(um.thoughtsTokenCount);
    const totalTokens = asNonNegInt(um.totalTokenCount) || promptTokens + outputTokens;
    const cachedTokens = asNonNegInt(um.cachedContentTokenCount);
    return { promptTokens, outputTokens, totalTokens, cachedTokens };
  }

  // OpenAI / NVIDIA NIM / AWS Bedrock Converse normalized format
  if (isPlainObject(payload.usage)) {
    const u = payload.usage;
    const promptTokens = asNonNegInt(u.prompt_tokens ?? u.inputTokens);
    const outputTokens = asNonNegInt(u.completion_tokens ?? u.outputTokens);
    const totalTokens = asNonNegInt(u.total_tokens ?? u.totalTokens) || promptTokens + outputTokens;
    const cachedTokens = asNonNegInt(u.cacheReadInputTokens ?? (isPlainObject(u.prompt_tokens_details) ? u.prompt_tokens_details.cached_tokens : 0));
    return { promptTokens, outputTokens, totalTokens, cachedTokens };
  }

  return { promptTokens: 0, outputTokens: 0, totalTokens: 0, cachedTokens: 0 };
}

export async function emitZeroPhiAiTelemetry(params: {
  requestId: string;
  route: string;
  feature: string | null;
  provider: string;
  model: string;
  status: number;
  startMs: number;
  responsePayload?: unknown;
  uid?: string;
  modelArmor: ZeroPhiAiTelemetryEvent["modelArmor"];
  outputGuard: ZeroPhiAiTelemetryEvent["outputGuard"];
}): Promise<ZeroPhiAiTelemetryEvent> {
  const usage = extractTokenUsageFromResponse(params.responsePayload);
  const uidHash = await hashUidForTelemetry(params.uid);
  const entry: ZeroPhiAiTelemetryEvent = {
    event: "aegis_ai_telemetry",
    requestId: params.requestId,
    route: params.route,
    feature: params.feature || "general",
    provider: params.provider,
    model: params.model,
    status: params.status,
    latencyMs: Math.max(0, Date.now() - params.startMs),
    promptTokens: usage.promptTokens,
    outputTokens: usage.outputTokens,
    totalTokens: usage.totalTokens,
    cachedTokens: usage.cachedTokens,
    uidHash,
    modelArmor: params.modelArmor,
    outputGuard: params.outputGuard,
  };
  console.log(JSON.stringify(entry));
  return entry;
}

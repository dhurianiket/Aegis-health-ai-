/**
 * Vertex AI Context Caching adapter for aegishealthai-edge
 *
 * Allows authenticated sessions to cache large static specialist guidelines or
 * repeated longitudinal patient history on Vertex AI `cachedContents`, unlocking
 * up to 95% input-token savings on `gemini-4-argon` ($4.00 -> $0.20/1M) and
 * `gemini-4-hydrogen` ($1.50 -> $0.075/1M) without sacrificing model accuracy.
 */

import { isPlainObject } from "./payloadSecurity";
import {
  normalizeVertexContents,
  normalizeVertexSystemInstruction,
  resolveVertexModel,
} from "./gcpAuth";

const CONTEXT_CACHE_ALLOWED_MODELS = new Set([
  "gemini-4-argon",
  "gemini-4-hydrogen",
]);

const MIN_TTL_SECONDS = 300; // 5 minutes
const MAX_TTL_SECONDS = 3600; // 60 minutes (hard ceiling prevents stale storage burn)
const DEFAULT_TTL_SECONDS = 1800; // 30 minutes

export interface ValidatedContextCacheRequest {
  model: string;
  ttlSeconds: number;
  systemInstruction?: unknown;
  contents?: unknown;
  displayName?: string;
}

export function validateContextCachePayload(
  rawBody: Record<string, unknown>,
): { ok: true; data: ValidatedContextCacheRequest } | { ok: false; code?: string; error: string } {
  const requestedModel = typeof rawBody.model === "string" ? rawBody.model.trim() : "gemini-4-hydrogen";
  const resolvedModel = resolveVertexModel(requestedModel);
  if (!CONTEXT_CACHE_ALLOWED_MODELS.has(resolvedModel)) {
    return {
      ok: false,
      code: "MODEL_NOT_ALLOWED",
      error: `Context caching is only allowed for gemini-4-argon and gemini-4-hydrogen (received '${requestedModel}')`,
    };
  }

  let ttlSeconds = DEFAULT_TTL_SECONDS;
  if (rawBody.ttlSeconds !== undefined) {
    if (typeof rawBody.ttlSeconds !== "number" || !Number.isFinite(rawBody.ttlSeconds)) {
      return { ok: false, error: "ttlSeconds must be a finite number" };
    }
    ttlSeconds = Math.max(MIN_TTL_SECONDS, Math.min(MAX_TTL_SECONDS, Math.floor(rawBody.ttlSeconds)));
  }

  const hasSystem =
    rawBody.systemInstruction !== undefined &&
    (typeof rawBody.systemInstruction === "string" || isPlainObject(rawBody.systemInstruction));
  const hasContents =
    rawBody.contents !== undefined &&
    (typeof rawBody.contents === "string" || Array.isArray(rawBody.contents));

  if (!hasSystem && !hasContents) {
    return { ok: false, error: "Context cache request requires systemInstruction and/or contents" };
  }

  let displayName: string | undefined;
  if (typeof rawBody.displayName === "string" && rawBody.displayName.trim()) {
    displayName = rawBody.displayName.trim().replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 64);
  }

  return {
    ok: true,
    data: {
      model: resolvedModel,
      ttlSeconds,
      systemInstruction: hasSystem ? normalizeVertexSystemInstruction(rawBody.systemInstruction) : undefined,
      contents: hasContents ? normalizeVertexContents(rawBody.contents) : undefined,
      displayName,
    },
  };
}

export async function createVertexContextCache(params: {
  validated: ValidatedContextCacheRequest;
  projectId: string;
  location: string;
  accessToken: string;
  signal?: AbortSignal;
}): Promise<
  | {
      ok: true;
      name: string;
      model: string;
      expireTime: string;
      usageMetadata?: Record<string, unknown>;
    }
  | { ok: false; status: number; error: string }
> {
  const { validated, projectId, location, accessToken, signal } = params;
  const host =
    location === "global"
      ? "https://aiplatform.googleapis.com"
      : `https://${encodeURIComponent(location)}-aiplatform.googleapis.com`;
  const endpoint = `${host}/v1/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(location)}/cachedContents`;

  const body: Record<string, unknown> = {
    model: `projects/${projectId}/locations/${location}/publishers/google/models/${validated.model}`,
    ttl: `${validated.ttlSeconds}s`,
  };
  if (validated.displayName) {
    body.displayName = validated.displayName;
  }
  if (validated.systemInstruction !== undefined) {
    body.systemInstruction = validated.systemInstruction;
  }
  if (validated.contents !== undefined) {
    body.contents = validated.contents;
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${accessToken}`,
      "x-goog-user-project": projectId,
      "Content-Type": "application/json",
      "User-Agent": "AegisHealthAI-Edge/2.1",
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    return {
      ok: false,
      status: res.status >= 500 ? 502 : res.status,
      error: `Vertex AI Context Cache returned HTTP ${res.status}`,
    };
  }

  const raw = (await res.json()) as Record<string, unknown>;
  const name = typeof raw.name === "string" ? raw.name : "";
  if (!name) {
    return { ok: false, status: 502, error: "Vertex AI Context Cache response missing resource name" };
  }

  return {
    ok: true,
    name,
    model: validated.model,
    expireTime: typeof raw.expireTime === "string" ? raw.expireTime : "",
    usageMetadata: isPlainObject(raw.usageMetadata) ? raw.usageMetadata : undefined,
  };
}

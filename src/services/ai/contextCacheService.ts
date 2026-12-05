/**
 * Client-Side Vertex AI Context Caching Service
 *
 * Creates and reuses short-lived Vertex AI `cachedContents` resources via
 * `POST /api/ai/context-cache` for large repeated clinical contexts (Specialist Lounge
 * guidelines + longitudinal patient context), unlocking 95% input-token discounts on
 * `gemini-4-argon` and `gemini-4-hydrogen` while failing open cleanly on any error.
 */

import { getAuthToken } from "../../lib/authTokenProvider";
import { getEdgeApiBaseUrl } from "../../lib/geminiClient";
import { VERTEX_VERIFIED_MODELS } from "./modelRegistry";

export interface ContextCacheEntry {
  name: string;
  model: string;
  expiresAtMs: number;
}

const MIN_CACHE_CHARS = 4_000;
const EXPIRY_SAFETY_MARGIN_MS = 60_000;
const memoryCache = new Map<string, ContextCacheEntry>();

export function clearVertexContextCacheForTests(): void {
  memoryCache.clear();
}

export async function getOrCreateVertexContextCache(params: {
  cacheKey: string;
  model: string;
  systemInstruction?: string;
  contents?: unknown;
  ttlSeconds?: number;
  signal?: AbortSignal;
}): Promise<string | null> {
  const normalizedModel =
    params.model === VERTEX_VERIFIED_MODELS.ARGON || params.model === VERTEX_VERIFIED_MODELS.HYDROGEN
      ? params.model
      : VERTEX_VERIFIED_MODELS.HYDROGEN;

  // Only cache genuinely large contexts so tiny prompts never waste a create call
  const approxLength =
    (params.systemInstruction?.length || 0) +
    (typeof params.contents === "string"
      ? params.contents.length
      : params.contents
        ? JSON.stringify(params.contents).length
        : 0);
  if (approxLength < MIN_CACHE_CHARS) {
    return null;
  }

  const fullKey = `${normalizedModel}:${params.cacheKey}`;
  const existing = memoryCache.get(fullKey);
  if (existing && existing.expiresAtMs - EXPIRY_SAFETY_MARGIN_MS > Date.now()) {
    return existing.name;
  }

  const token = await getAuthToken();
  if (!token) {
    return null;
  }

  try {
    const res = await fetch(`${getEdgeApiBaseUrl()}/api/ai/context-cache`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
      },
      body: JSON.stringify({
        model: normalizedModel,
        systemInstruction: params.systemInstruction,
        contents: params.contents,
        ttlSeconds: params.ttlSeconds ?? 1800,
      }),
      signal: params.signal,
    });

    if (!res.ok) {
      return null;
    }

    const json = (await res.json()) as { name?: unknown; expireTime?: unknown };
    if (typeof json.name !== "string" || !json.name.includes("/cachedContents/")) {
      return null;
    }

    const parsedExp = typeof json.expireTime === "string" ? Date.parse(json.expireTime) : Number.NaN;
    const expiresAtMs = Number.isNaN(parsedExp)
      ? Date.now() + (params.ttlSeconds ?? 1800) * 1000
      : parsedExp;

    memoryCache.set(fullKey, {
      name: json.name,
      model: normalizedModel,
      expiresAtMs,
    });
    return json.name;
  } catch {
    return null;
  }
}

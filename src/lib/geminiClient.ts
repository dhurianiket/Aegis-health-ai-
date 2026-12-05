/**
 * Gemini client routed through Cloudflare Worker `aegishealthai-edge`.
 * POST https://api.aegishealthai.co.in/api/ai/generate
 *
 * Auth: Verified Firebase ID Token (JWT RS256 cryptographically verified at Cloudflare Edge via Google JWKs).
 * Edge enforces Turnstile bot defense + RS256 JWT cryptographic authentication.
 * Never embed GEMINI_API_KEY or server secrets in source / commits.
 */

import { getAuthToken, hasAuthTokenProvider, setAuthTokenProvider } from './authTokenProvider';
export { setAuthTokenProvider } from './authTokenProvider';
export type { TokenProvider } from './authTokenProvider';
import { getTurnstileToken, setTurnstileTokenProvider } from './turnstileTokenProvider';
export { setTurnstileTokenProvider, getTurnstileToken } from './turnstileTokenProvider';
export type { TurnstileTokenProvider } from './turnstileTokenProvider';

export interface GeminiGenerateConfig {
  temperature?: number;
  topP?: number;
  topK?: number;
  maxOutputTokens?: number;
  responseMimeType?: string;
  responseSchema?: unknown;
  thinkingConfig?: {
    thinkingLevel?: 'low' | 'medium' | 'high' | 'xhigh' | string;
    thinkingBudget?: number;
  };
  systemInstruction?: unknown;
  safetySettings?: unknown;
  [key: string]: unknown;
}

export interface GeminiGenerateParams {
  model?: string;
  contents: unknown;
  config?: GeminiGenerateConfig;
  generationConfig?: Record<string, unknown>;
  safetySettings?: unknown;
  systemInstruction?: unknown;
  /** Optional Vertex AI Search Grounding (`tools: [{ googleSearch: {} }]`). */
  enableGoogleSearchGrounding?: boolean;
  /** Optional Vertex AI context cache resource name (`projects/.../cachedContents/...`). */
  cachedContent?: string;
  /** Caller cancellation (e.g. the Lounge Stop button). Aborts the in-flight fetch. */
  signal?: AbortSignal;
  /**
   * Feature flag forwarded to the edge Worker in the JSON body (`aegisFeature`),
   * e.g. "specialist" enables the Lounge output guard. Sent in the body (not a
   * custom header) so it never triggers a CORS preflight change.
   */
  feature?: string;
}

export interface GeminiGenerateResponse {
  text: string;
  /** Model id the edge was actually called with (after any fallback). */
  modelUsed?: string;
  /** `modelVersion` reported by Gemini in the response, when present. */
  modelVersion?: string;
  /** finishReason of the first candidate (e.g. "STOP", "MAX_TOKENS"). */
  finishReason?: string;
  /** Grounding citations/search metadata returned when search grounding is enabled. */
  groundingMetadata?: unknown;
  /** When true, the edge clinical output guard replaced the full stream text with a safe reply. */
  replaceAll?: boolean;
  candidates?: unknown[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
    [key: string]: unknown;
  };
  raw: unknown;
}

type EdgeErrorBody = {
  error?: string;
  message?: string;
  request_id?: string;
};

const DEFAULT_EDGE_API_URL = 'https://api.aegishealthai.co.in';
const DEFAULT_MODEL = 'gemini-4-hydrogen';
const SECONDARY_FALLBACK = 'gemini-4-argon';

const FLASH_ALIASES = new Set([
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
]);

const PRO_ALIASES = new Set(['gemini-3.1-pro-preview', 'gemini-2.5-pro', 'gemini-1.5-pro']);

/** True for caller-initiated cancellation (AbortController.abort()). */
export function isAbortError(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { name?: unknown }).name === 'AbortError';
}

function createAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The operation was aborted.', 'AbortError');
  }
  const e = new Error('The operation was aborted.');
  e.name = 'AbortError';
  return e;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw createAbortError();
}

export function getEdgeApiBaseUrl(): string {
  const raw =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_EDGE_API_URL) ||
    DEFAULT_EDGE_API_URL;
  return String(raw).replace(/\/$/, '');
}

/**
 * The SPA authenticates to the edge ONLY with the signed-in user's Firebase ID token.
 * There is intentionally no shared/static bearer: anything in a VITE_* variable is
 * compiled into the public JS bundle and must never be a secret.
 */
export function isEdgeConfigured(): boolean {
  return hasAuthTokenProvider();
}

export function normalizeModel(model: string | undefined): string {
  if (!model) return DEFAULT_MODEL;
  if (FLASH_ALIASES.has(model)) return DEFAULT_MODEL;
  if (PRO_ALIASES.has(model)) return 'gemini-4-argon';
  return model;
}

/**
 * A pinned model id the project/region can't serve (404 NOT_FOUND or
 * "model … not found / not supported"). Treated like "unavailable" so pinned
 * stable models still fall back to the default model.
 */
export function isModelNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object' || isAbortError(err)) return false;
  const e = err as { status?: unknown; code?: unknown; message?: unknown };
  const errorMsg = String(e.message || '').toLowerCase();
  const errorStatus = e.status ?? e.code;
  return (
    errorStatus === 404 ||
    errorStatus === 'NOT_FOUND' ||
    (errorMsg.includes('model') && (errorMsg.includes('not found') || errorMsg.includes('is not supported')))
  );
}

function isUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== 'object' || isAbortError(err)) return false;
  const e = err as { status?: unknown; code?: unknown; message?: unknown };
  const errorMsg = String(e.message || '').toLowerCase();
  const errorStatus = e.status ?? e.code;
  return (
    errorStatus === 503 ||
    errorStatus === 502 ||
    errorStatus === 504 ||
    errorStatus === 'UNAVAILABLE' ||
    errorMsg.includes('503') ||
    errorMsg.includes('502') ||
    errorMsg.includes('504') ||
    errorMsg.includes('demand') ||
    errorMsg.includes('unavailable')
  );
}

export function isLocationRoutingError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: unknown; code?: unknown; message?: unknown };
  const errorMsg = String(e.message || '').toLowerCase();
  // Avoid matching clinical prose that merely contains the word "location".
  return (
    errorMsg.includes('user location is not supported') ||
    errorMsg.includes('failed_precondition') ||
    errorMsg.includes('pop routing') ||
    (errorMsg.includes('location') && errorMsg.includes('not supported'))
  );
}

export function isNetworkOrRoutingError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: unknown; code?: unknown; message?: unknown; name?: unknown };
  const errorMsg = String(e.message || '').toLowerCase();
  const errorName = String(e.name || '').toLowerCase();
  const errorStatus = e.status ?? e.code;

  // Do NOT treat AbortError as retryable — user/cancel aborts must surface immediately.
  if (errorName === 'aborterror' || errorMsg.includes('aborted')) {
    return false;
  }

  return (
    isLocationRoutingError(err) ||
    errorStatus === 502 ||
    errorStatus === 504 ||
    errorStatus === 0 ||
    errorName === 'typeerror' ||
    errorMsg.includes('failed to fetch') ||
    errorMsg.includes('networkerror') ||
    errorMsg.includes('network request failed') ||
    errorMsg.includes('load failed') ||
    errorMsg.includes('net::err') ||
    errorMsg.includes('econnrefused') ||
    errorMsg.includes('fetch failed') ||
    errorMsg.includes('connection')
  );
}

function extractText(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const p = payload as {
    text?: unknown;
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  if (typeof p.text === 'string') return p.text;
  const parts = p.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    return parts.map((part) => (part && typeof part.text === 'string' ? part.text : '')).join('');
  }
  return '';
}

export function normalizeSystemInstruction(si: unknown): unknown {
  if (si === undefined || si === null) return undefined;
  if (typeof si === 'string') {
    return { role: 'user', parts: [{ text: si }] };
  }
  if (typeof si === 'object' && si !== null) {
    const obj = si as Record<string, unknown>;
    if (typeof obj.text === 'string' && !obj.parts) {
      return { role: 'user', parts: [{ text: obj.text }] };
    }
  }
  return si;
}

function buildEdgeBody(params: GeminiGenerateParams, model: string): Record<string, unknown> {
  const config = params.config || {};
  const {
    systemInstruction: configSystemInstruction,
    safetySettings: configSafetySettings,
    ...generationFromConfig
  } = config;

  const generationConfig: Record<string, unknown> = {
    ...(params.generationConfig || {}),
    ...generationFromConfig,
  };
  // SDK uses `config`; edge contract uses `generationConfig`
  delete generationConfig.systemInstruction;
  delete generationConfig.safetySettings;

  const body: Record<string, unknown> = {
    model,
    contents: params.contents,
  };
  if (params.feature) {
    body.aegisFeature = params.feature;
  }

  if (Object.keys(generationConfig).length > 0) {
    body.generationConfig = generationConfig;
  }

  const rawSystemInstruction =
    params.systemInstruction ?? configSystemInstruction;
  const systemInstruction = normalizeSystemInstruction(rawSystemInstruction);
  if (systemInstruction !== undefined) {
    body.systemInstruction = systemInstruction;
  }

  const safetySettings = params.safetySettings ?? configSafetySettings;
  if (safetySettings !== undefined) {
    body.safetySettings = safetySettings;
  }

  if (params.enableGoogleSearchGrounding === true) {
    body.tools = [{ googleSearch: {} }];
  }

  if (typeof params.cachedContent === 'string' && params.cachedContent.trim().length > 0) {
    body.cachedContent = params.cachedContent.trim();
  }

  return body;
}

export class EdgeGeminiError extends Error {
  status?: number | string;
  code?: number | string;
  requestId?: string;

  constructor(message: string, init?: { status?: number | string; requestId?: string }) {
    super(message);
    this.name = 'EdgeGeminiError';
    this.status = init?.status;
    this.code = init?.status;
    this.requestId = init?.requestId;
  }
}

/** @internal exported for unit tests */
export async function callEdgeGenerate(
  params: GeminiGenerateParams,
  model: string,
  fetchImpl: typeof fetch = fetch,
  baseUrlOverride?: string,
  turnstileTokenOverride?: string,
): Promise<GeminiGenerateResponse> {
  // Auth: user Firebase ID token only (JWT RS256 cryptographically verified at Cloudflare Edge).
  const idToken = await getAuthToken();
  const authBearer = (idToken || '').trim();

  if (!authBearer) {
    throw new EdgeGeminiError(
      'Authentication required: Please sign in with a verified account to access Aegis AI.',
    );
  }

  const turnstileToken = turnstileTokenOverride || (await getTurnstileToken());
  const base = baseUrlOverride || getEdgeApiBaseUrl();
  const url = `${base}/api/ai/generate`;
  const requestId =
    (typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `aegis-${Date.now()}`);

  throwIfAborted(params.signal);

  const timeoutMs = 90_000;
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);
  // Propagate caller cancellation (Stop button) to the in-flight fetch.
  const onCallerAbort = () => controller.abort();
  params.signal?.addEventListener('abort', onCallerAbort, { once: true });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${authBearer}`,
    'X-Request-Id': requestId,
  };
  if (turnstileToken) {
    headers['X-Turnstile-Token'] = turnstileToken;
  }

  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(buildEdgeBody(params, model)),
      signal: controller.signal,
    });
  } catch (err: unknown) {
    clearTimeout(timeoutHandle);
    params.signal?.removeEventListener('abort', onCallerAbort);
    if (params.signal?.aborted) {
      // User cancelled: surface a real AbortError (never retried, never shown as an error).
      throw createAbortError();
    }
    if (isAbortError(err)) {
      throw new EdgeGeminiError('Edge Gemini request timed out or was aborted', {
        status: 408,
        requestId,
      });
    }
    throw err;
  } finally {
    clearTimeout(timeoutHandle);
  }

  let rawText: string;
  try {
    rawText = await response.text();
  } catch (err: unknown) {
    if (params.signal?.aborted) throw createAbortError();
    throw err;
  } finally {
    params.signal?.removeEventListener('abort', onCallerAbort);
  }
  throwIfAborted(params.signal);
  let parsed: unknown = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    parsed = { raw: rawText };
  }

  if (!response.ok) {
    const errBody = (parsed || {}) as EdgeErrorBody;
    throw new EdgeGeminiError(
      errBody.error || errBody.message || `Edge Gemini request failed (${response.status})`,
      {
        status: response.status,
        requestId: errBody.request_id || response.headers.get('x-request-id') || requestId,
      },
    );
  }

  const usageMetadata =
    parsed && typeof parsed === 'object' && 'usageMetadata' in parsed
      ? (parsed as { usageMetadata?: GeminiGenerateResponse['usageMetadata'] }).usageMetadata
      : undefined;

  const modelVersion =
    parsed && typeof parsed === 'object' && typeof (parsed as { modelVersion?: unknown }).modelVersion === 'string'
      ? (parsed as { modelVersion: string }).modelVersion
      : undefined;
  const firstCandidate =
    parsed && typeof parsed === 'object'
      ? (parsed as { candidates?: Array<{ finishReason?: unknown; groundingMetadata?: unknown }> }).candidates?.[0]
      : undefined;
  const finishReason = typeof firstCandidate?.finishReason === 'string' ? firstCandidate.finishReason : undefined;
  const groundingMetadata = firstCandidate?.groundingMetadata;

  return {
    text: extractText(parsed),
    modelUsed: model,
    modelVersion,
    finishReason,
    ...(groundingMetadata !== undefined ? { groundingMetadata } : {}),
    candidates:
      parsed && typeof parsed === 'object' && 'candidates' in parsed
        ? (parsed as { candidates?: unknown[] }).candidates
        : undefined,
    usageMetadata,
    raw: parsed,
  };
}

export async function callEdgeWithPoPRetry(
  params: GeminiGenerateParams,
  model: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GeminiGenerateResponse> {
  let lastErr: unknown;
  const primaryUrl = getEdgeApiBaseUrl();

  for (let i = 0; i < 3; i++) {
    try {
      return await callEdgeGenerate(params, model, fetchImpl, primaryUrl);
    } catch (err: unknown) {
      lastErr = err;
      if (params.signal?.aborted || isAbortError(err)) throw err;
      if (isNetworkOrRoutingError(err) && i < 2) {
        await new Promise((r) => setTimeout(r, 150 * (i + 1) + Math.random() * 50));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function generateWithFallback(
  params: GeminiGenerateParams,
  fetchImpl: typeof fetch,
): Promise<GeminiGenerateResponse> {
  const originalModel = params.model;
  const effectiveModel = normalizeModel(params.model);

  const attempt = async (model: string) => {
    throwIfAborted(params.signal);
    return callEdgeWithPoPRetry(params, model, fetchImpl);
  };
  const shouldFallBack = (err: unknown) => isUnavailableError(err) || isModelNotFoundError(err);

  const fallbacks = [DEFAULT_MODEL, SECONDARY_FALLBACK].filter((m) => m !== effectiveModel);

  try {
    return await attempt(effectiveModel);
  } catch (err: unknown) {
    if (!shouldFallBack(err) || fallbacks.length === 0) throw err;

    let lastErr: unknown = err;
    let prevLabel = originalModel ? `${originalModel} (${effectiveModel})` : effectiveModel;
    for (const nextModel of fallbacks) {
      console.warn(
        `[Gemini Edge] Model "${prevLabel}" unavailable. Retrying with "${nextModel}"...`,
      );
      try {
        return await attempt(nextModel);
      } catch (retryErr: unknown) {
        if (!shouldFallBack(retryErr)) throw retryErr;
        lastErr = retryErr;
        prevLabel = nextModel;
      }
    }
    throw lastErr;
  }
}

async function* streamEdgeOnce(
  params: GeminiGenerateParams,
  model: string,
  fetchImpl: typeof fetch,
): AsyncGenerator<GeminiGenerateResponse> {
  const idToken = await getAuthToken();
  const authBearer = (idToken || '').trim();
  if (!authBearer) {
    throw new EdgeGeminiError(
      'Authentication required: Please sign in with a verified account to access Aegis AI.',
    );
  }

  const turnstileToken = await getTurnstileToken();
  const base = getEdgeApiBaseUrl();
  const url = `${base}/api/ai/generate`;
  const requestId =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `aegis-${Date.now()}`;

  throwIfAborted(params.signal);

  const timeoutMs = 90_000;
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);
  const onCallerAbort = () => controller.abort();
  params.signal?.addEventListener('abort', onCallerAbort, { once: true });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream, application/json',
    Authorization: `Bearer ${authBearer}`,
    'X-Request-Id': requestId,
  };
  if (turnstileToken) {
    headers['X-Turnstile-Token'] = turnstileToken;
  }

  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...buildEdgeBody(params, model), stream: true }),
      signal: controller.signal,
    });
  } catch (err: unknown) {
    clearTimeout(timeoutHandle);
    params.signal?.removeEventListener('abort', onCallerAbort);
    if (params.signal?.aborted) throw createAbortError();
    if (isAbortError(err)) {
      throw new EdgeGeminiError('Edge Gemini request timed out or was aborted', {
        status: 408,
        requestId,
      });
    }
    throw err;
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();

  // Standard JSON response (non-streaming fallback or unit-test fetch mocks)
  if (!response.ok || !contentType.includes('text/event-stream') || !response.body) {
    let rawText = '';
    try {
      rawText = await response.text();
    } catch (err: unknown) {
      if (params.signal?.aborted) throw createAbortError();
      throw err;
    } finally {
      clearTimeout(timeoutHandle);
      params.signal?.removeEventListener('abort', onCallerAbort);
    }

    throwIfAborted(params.signal);
    let parsed: unknown = null;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsed = { raw: rawText };
    }

    if (!response.ok) {
      const errBody = (parsed || {}) as EdgeErrorBody;
      throw new EdgeGeminiError(
        errBody.error || errBody.message || `Edge Gemini request failed (${response.status})`,
        {
          status: response.status,
          requestId: errBody.request_id || response.headers.get('x-request-id') || requestId,
        },
      );
    }

    const usageMetadata =
      parsed && typeof parsed === 'object' && 'usageMetadata' in parsed
        ? (parsed as { usageMetadata?: GeminiGenerateResponse['usageMetadata'] }).usageMetadata
        : undefined;
    const modelVersion =
      parsed && typeof parsed === 'object' && typeof (parsed as { modelVersion?: unknown }).modelVersion === 'string'
        ? (parsed as { modelVersion: string }).modelVersion
        : undefined;
    const firstCandidate =
      parsed && typeof parsed === 'object'
        ? (parsed as { candidates?: Array<{ finishReason?: unknown; groundingMetadata?: unknown }> }).candidates?.[0]
        : undefined;
    const finishReason = typeof firstCandidate?.finishReason === 'string' ? firstCandidate.finishReason : undefined;
    const groundingMetadata = firstCandidate?.groundingMetadata;

    yield {
      text: extractText(parsed),
      modelUsed: model,
      modelVersion,
      finishReason,
      ...(groundingMetadata !== undefined ? { groundingMetadata } : {}),
      candidates:
        parsed && typeof parsed === 'object' && 'candidates' in parsed
          ? (parsed as { candidates?: unknown[] }).candidates
          : undefined,
      usageMetadata,
      raw: parsed,
    };
    return;
  }

  // True Token-by-Token SSE Stream consumption
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let lineBuffer = '';

  const parseSseData = (dataStr: string): GeminiGenerateResponse | null => {
    const trimmed = dataStr.trim();
    if (!trimmed || trimmed === '[DONE]') return null;
    try {
      const parsed = JSON.parse(trimmed) as {
        candidates?: Array<{ finishReason?: unknown; groundingMetadata?: unknown }>;
        usageMetadata?: GeminiGenerateResponse['usageMetadata'];
        modelVersion?: unknown;
        aegisReplace?: unknown;
      };
      const firstCandidate = parsed.candidates?.[0];
      return {
        text: extractText(parsed),
        modelUsed: model,
        modelVersion: typeof parsed.modelVersion === 'string' ? parsed.modelVersion : undefined,
        finishReason: typeof firstCandidate?.finishReason === 'string' ? firstCandidate.finishReason : undefined,
        ...(firstCandidate?.groundingMetadata !== undefined
          ? { groundingMetadata: firstCandidate.groundingMetadata }
          : {}),
        ...(parsed.aegisReplace === true ? { replaceAll: true } : {}),
        candidates: parsed.candidates,
        usageMetadata: parsed.usageMetadata,
        raw: parsed,
      };
    } catch {
      return null;
    }
  };

  try {
    while (true) {
      throwIfAborted(params.signal);
      const { value, done } = await reader.read();
      if (done) break;
      lineBuffer += decoder.decode(value, { stream: true });
      const lines = lineBuffer.split(/\r?\n/);
      lineBuffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const evt = parseSseData(line.slice(5));
        if (evt) yield evt;
      }
    }
    lineBuffer += decoder.decode();
    const trailing = lineBuffer.trim();
    if (trailing.startsWith('data:')) {
      const evt = parseSseData(trailing.slice(5));
      if (evt) yield evt;
    }
  } catch (err: unknown) {
    if (params.signal?.aborted) throw createAbortError();
    throw err;
  } finally {
    clearTimeout(timeoutHandle);
    params.signal?.removeEventListener('abort', onCallerAbort);
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }
}

async function* streamWithFallback(
  params: GeminiGenerateParams,
  fetchImpl: typeof fetch,
): AsyncGenerator<GeminiGenerateResponse> {
  const effectiveModel = normalizeModel(params.model);
  const fallbacks = [DEFAULT_MODEL, SECONDARY_FALLBACK].filter((m) => m !== effectiveModel);
  const modelsToTry = [effectiveModel, ...fallbacks];
  const shouldFallBack = (err: unknown) =>
    isUnavailableError(err) || isModelNotFoundError(err) || isNetworkOrRoutingError(err);

  let lastErr: unknown;
  for (let i = 0; i < modelsToTry.length; i++) {
    const model = modelsToTry[i];
    let emittedAny = false;
    try {
      for await (const chunk of streamEdgeOnce(params, model, fetchImpl)) {
        emittedAny = true;
        yield chunk;
      }
      return;
    } catch (err: unknown) {
      if (params.signal?.aborted || isAbortError(err) || emittedAny || !shouldFallBack(err)) {
        throw err;
      }
      lastErr = err;
    }
  }
  throw lastErr;
}

/**
 * Chat turn input. `contextParts` are extra user-role text parts placed BEFORE
 * the message in the same user turn (e.g. a delimited `<patient_data>` block),
 * so untrusted record data never has to live in the system instruction.
 */
export type EdgeChatMessageInput = string | { message: string; contextParts?: readonly string[] };

export interface EdgeChatSession {
  sendMessageStream: (input: EdgeChatMessageInput) => Promise<AsyncGenerator<GeminiGenerateResponse>>;
  sendMessage: (input: EdgeChatMessageInput) => Promise<GeminiGenerateResponse>;
}

export interface EdgeChatCreateParams {
  model?: string;
  history?: unknown;
  config?: GeminiGenerateConfig;
  /** Optional Vertex AI context cache resource name (`projects/.../cachedContents/...`). */
  cachedContent?: string;
  /** Caller cancellation for every request made by this session. */
  signal?: AbortSignal;
  /** Edge feature flag (see GeminiGenerateParams.feature). */
  feature?: string;
}

export interface AegisAI {
  models: {
    generateContent: (params: GeminiGenerateParams) => Promise<GeminiGenerateResponse>;
    generateContentStream: (
      params: GeminiGenerateParams,
    ) => Promise<AsyncGenerator<GeminiGenerateResponse>>;
  };
  chats: {
    create: (params?: EdgeChatCreateParams) => EdgeChatSession;
  };
}


/** @internal exported for unit tests */
export function buildChatContents(history: unknown, input: EdgeChatMessageInput): unknown[] {
  const contents: unknown[] = [];
  if (Array.isArray(history)) {
    for (const item of history) {
      contents.push(item);
    }
  }
  const message = typeof input === 'string' ? input : input.message;
  const contextParts = typeof input === 'string' ? [] : (input.contextParts ?? []);
  const parts = [
    ...contextParts.filter((t) => t.trim().length > 0).map((text) => ({ text })),
    { text: message },
  ];
  contents.push({ role: 'user', parts });
  return contents;
}

function createChatSession(
  createParams: EdgeChatCreateParams | undefined,
  fetchImpl: typeof fetch,
): EdgeChatSession {
  const model = createParams?.model;
  const history = createParams?.history;
  const config = createParams?.config;
  const cachedContent = createParams?.cachedContent;
  const signal = createParams?.signal;
  const feature = createParams?.feature;
  const effectiveConfig =
    cachedContent && config
      ? (() => {
          const { systemInstruction: _omitted, ...rest } = config;
          return rest;
        })()
      : config;

  const run = (input: EdgeChatMessageInput) =>
    generateWithFallback(
      {
        model,
        contents: buildChatContents(history, input),
        config: effectiveConfig,
        systemInstruction: cachedContent ? undefined : config?.systemInstruction,
        cachedContent,
        signal,
        feature,
      },
      fetchImpl,
    );

  return {
    sendMessage: async (input) => run(input),
    sendMessageStream: async (input) => streamWithFallback(
      {
        model,
        contents: buildChatContents(history, input),
        config: effectiveConfig,
        systemInstruction: cachedContent ? undefined : config?.systemInstruction,
        cachedContent,
        signal,
        feature,
      },
      fetchImpl,
    ),
  };
}

let aiInstance: AegisAI | null = null;
let fetchImplForTests: typeof fetch | null = null;

/** Test-only: inject fetch and reset singleton */
export function __setGeminiFetchForTests(fetchImpl: typeof fetch | null): void {
  fetchImplForTests = fetchImpl;
  aiInstance = null;
}

export function getAI(): AegisAI {
  if (!aiInstance) {
    if (!hasAuthTokenProvider()) {
      throw new Error(
        'Authentication required: Please sign in with a verified account to access Aegis AI.',
      );
    }

    const activeFetch = fetchImplForTests || fetch;

    aiInstance = {
      models: {
        generateContent: (params: GeminiGenerateParams) =>
          generateWithFallback(params, activeFetch),
        generateContentStream: async (params: GeminiGenerateParams) =>
          streamWithFallback(params, activeFetch),
      },
      chats: {
        create: (params?: EdgeChatCreateParams) => createChatSession(params, activeFetch),
      },
    };
  }
  return aiInstance;
}

export default getAI;

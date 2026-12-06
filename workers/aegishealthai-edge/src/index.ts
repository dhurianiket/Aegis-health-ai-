/**
 * Cloudflare Worker: aegishealthai-edge
 * Endpoints:
 * - POST /api/ai/generate -> Proxies Gemini API with Firebase Auth & App Check verification
 * - GET  /api/health      -> Health probe
 *
 * Authentication Strategy:
 * 1. Primary: Firebase ID Token (JWT RS256 cryptographically verified via Google JWKs)
 * 2. Secondary: Firebase App Check (reCAPTCHA v3 verified via X-Firebase-AppCheck)
 *
 * There is NO shared-secret / static bearer path: only a verified Firebase ID
 * token authenticates a request (the former EDGE_SHARED_SECRET fallback was
 * removed because a copy of that bearer once shipped in the public bundle).
 *
 * Client aborts are propagated to the upstream Gemini fetch via request.signal
 * (requires the `enable_request_signal` compatibility flag, set in wrangler.json).
 *
 * Specialist Lounge requests (feature flag "specialist", sent by the SPA as the
 * `aegisFeature` body field or `X-Aegis-Feature` header) additionally get a
 * server-side maxOutputTokens ceiling and a patient-directed-dosing output
 * guard (see ./dosingGuard.ts). Other routes (e.g. report extraction) are
 * never passed through the guard.
 */

import {
  LOUNGE_FEATURE,
  applyLoungeOutputGuard,
  applyOpenAiOutputGuard,
  clampLoungeGenerationConfig,
  resolveFeature,
} from "./dosingGuard";
import {
  isPlainObject,
  parseJsonSafely,
  parseSafeJsonBody,
} from "./payloadSecurity";
import {
  getGcpAccessToken,
  getGcpIdentityToken,
  normalizeVertexContents,
  normalizeVertexSystemInstruction,
  resolveVertexModel,
  sanitizeDiscoverySnippet,
} from "./gcpAuth";
import {
  buildHealthcareFhirBaseUrl,
  deriveFhirTenantPrefix,
  prepareTenantTransactionBundle,
  type PreparedFhirTransaction,
} from "./fhirCloud";
import {
  extractOpenAiMessagesTextForScreening,
  extractPromptTextForScreening,
  screenPromptWithModelArmor,
} from "./modelArmor";
import {
  fetchGoogleAirQuality,
  synthesizeClinicalSpeech,
  validateLatLngPayload,
  validateTtsPayload,
} from "./cloudServices";
import {
  getAllowedNimModel,
  getAllowedVertexModel,
  listBedrockCatalogModels,
  resolveAllowedBedrockModel,
} from "./modelRegistry";
import {
  DEFAULT_BEDROCK_CONVERSE_REGION,
  buildConverseRequestBody,
  invokeBedrockConverse,
} from "./bedrockConverse";
import { emitZeroPhiAiTelemetry } from "./telemetry";
import { createVertexContextCache, validateContextCachePayload } from "./contextCache";
import {
  transcribeAudioWithBedrockVoxtral,
  transcribeAudioWithVertex,
  validateAudioTranscribePayload,
} from "./audioTranscribe";
import { createGuardedVertexSseStream } from "./sseStream";
import { deidentifyClinicalText, validateDeidPayload } from "./deidentify";
import {
  DEFAULT_COMPREHEND_REGION,
  normalizeClinicalCodesWithComprehend,
  validateNormalizeCodesPayload,
} from "./comprehendMedical";
import {
  invokeCloudRunMedGemma,
  invokeCloudRunTxGemma,
  validateHearPayload,
  validateMedGemmaPayload,
  validateMedSigLipPayload,
  validatePrivateCloudRunUrl,
  validateTxGemmaPayload,
} from "./haiDefMedical";
import {
  MAX_DICOM_UPLOAD_BYTES,
  buildDicomOwnershipTransaction,
  buildHealthcareDicomBaseUrl,
  buildStowRsMultipartBody,
  extractBasicDicomMetadata,
  extractFirstInstanceFromDicomMetadata,
  extractStudyUidFromStowResponse,
  isValidDicomUid,
  parseOwnedDicomStudiesFromFhirBundle,
  summarizeDicomStudyMetadata,
  uint8ArrayToBase64,
  validateDicomPart10Bytes,
} from "./dicomCloud";
import {
  computeAbdmReceiptSha256,
  getAbdmGatewaySessionToken,
  getAbdmGatewayStatus,
  validateAbdmConsentNotifyPayload,
  validateAbdmLinkContextPayload,
  validateAbdmOtpRequestPayload,
  validateAbdmOtpVerifyPayload,
} from "./abdmBridge";

export interface Env {
  GEMINI_API_KEY?: string;
  GCP_VERTEX_SA_JSON?: string;
  GCP_VERTEX_LOCATION?: string;
  HEALTHCARE_LOCATION?: string;
  HEALTHCARE_DATASET_ID?: string;
  HEALTHCARE_FHIR_STORE_ID?: string;
  HEALTHCARE_DICOM_STORE_ID?: string;
  ABDM_BASE_URL?: string;
  ABDM_CLIENT_ID?: string;
  ABDM_CLIENT_SECRET?: string;
  ABDM_CM_ID?: string;
  ABDM_HIP_ID?: string;
  INBOUND_LAB_WEBHOOK_FUNCTION_URL?: string;
  MODEL_ARMOR_LOCATION?: string;
  MODEL_ARMOR_TEMPLATE_ID?: string;
  DISCOVERY_ENGINE_ID?: string;
  DISCOVERY_ENGINE_LOCATION?: string;
  NVIDIA_NIM_API_KEY?: string;
  BEDROCK_API_KEY?: string;
  BEDROCK_REGION?: string;
  BEDROCK_MANTLE_API_KEY?: string;
  BEDROCK_MANTLE_ENDPOINT?: string;
  AWS_COMPREHEND_ACCESS_KEY_ID?: string;
  AWS_COMPREHEND_SECRET_ACCESS_KEY?: string;
  AWS_COMPREHEND_REGION?: string;
  MEDGEMMA_ENABLED?: string;
  MEDGEMMA_CLOUDRUN_URL?: string;
  TXGEMMA_ENABLED?: string;
  TXGEMMA_CLOUDRUN_URL?: string;
  MED_ENCODERS_ENABLED?: string;
  MED_ENCODERS_CLOUDRUN_URL?: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_ENFORCE?: string;
  LAB_WEBHOOK_SECRET?: string;
  FIREBASE_PROJECT_ID?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CF_AI_GATEWAY_ID?: string;
  CF_AIG_TOKEN?: string;
  IP_RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  USER_RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

const DEFAULT_FIREBASE_PROJECT_ID = "aegis-health-app-90697";
const GOOGLE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

const ALLOWED_ORIGINS = new Set([
  "https://aegishealthai.co.in",
  "https://www.aegishealthai.co.in",
  "https://aegis-health-app-90697.web.app",
  "https://aegis-health-app-90697.firebaseapp.com",
  "http://localhost:5173",
  "http://localhost:4173",
]);

// In-memory JWK cache with 6-hour TTL
let jwksCache: { keys: any[]; fetchedAt: number } | null = null;
const JWKS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const pad = base64.length % 4;
  const padded = pad ? base64 + "=".repeat(4 - pad) : base64;
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function parseJwtParts(token: string): { header: Record<string, unknown>; payload: Record<string, unknown>; signatureBytes: Uint8Array; signedData: Uint8Array } | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const headerJson = decoder.decode(base64UrlToUint8Array(parts[0]));
    const payloadJson = decoder.decode(base64UrlToUint8Array(parts[1]));
    const parsedHeader = parseJsonSafely(headerJson);
    const parsedPayload = parseJsonSafely(payloadJson);
    if (!parsedHeader.ok || !parsedPayload.ok) {
      return null;
    }
    const signatureBytes = base64UrlToUint8Array(parts[2]);
    const signedData = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    return {
      header: parsedHeader.data,
      payload: parsedPayload.data,
      signatureBytes,
      signedData,
    };
  } catch {
    return null;
  }
}

async function getGooglePublicKeys(): Promise<any[]> {
  const now = Date.now();
  if (jwksCache && now - jwksCache.fetchedAt < JWKS_CACHE_TTL_MS) {
    return jwksCache.keys;
  }

  try {
    const res = await (fetch as any)(GOOGLE_JWKS_URL, {
      cf: { cacheTtl: 21600, cacheEverything: true },
    });
    if (!res.ok) throw new Error(`Failed to fetch Google JWKs: HTTP ${res.status}`);
    const data = await res.json() as { keys: any[] };
    jwksCache = { keys: data.keys, fetchedAt: now };
    return data.keys;
  } catch (err) {
    console.error("[Auth] Error fetching Google JWKs:", err);
    return jwksCache?.keys || [];
  }
}

/**
 * Cryptographically verifies a Firebase ID Token using native WebCrypto RS256
 */
async function verifyFirebaseIdToken(token: string, projectId: string): Promise<{ valid: boolean; uid?: string; email?: string; error?: string }> {
  const parsed = parseJwtParts(token);
  if (!parsed) return { valid: false, error: "Malformed JWT" };

  const { header, payload, signatureBytes, signedData } = parsed;

  if (
    header.alg !== "RS256" ||
    typeof header.kid !== "string" ||
    header.kid.length === 0 ||
    header.kid.length > 128
  ) {
    return { valid: false, error: "Invalid JWT header algorithm or missing key ID" };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.iss !== expectedIssuer) {
    return { valid: false, error: `Invalid issuer: expected ${expectedIssuer}, got ${payload.iss}` };
  }
  if (payload.aud !== projectId) {
    return { valid: false, error: `Invalid audience: expected ${projectId}, got ${payload.aud}` };
  }
  if (typeof payload.sub !== "string" || payload.sub.length === 0 || payload.sub.length > 128) {
    return { valid: false, error: "Missing or invalid JWT subject (sub)" };
  }
  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
    return { valid: false, error: "Token has expired" };
  }
  if (typeof payload.iat !== "number" || !Number.isFinite(payload.iat) || payload.iat > nowSec + 300) {
    return { valid: false, error: "Token issued-at (iat) is in the future" };
  }
  if (typeof payload.auth_time !== "number" || !Number.isFinite(payload.auth_time) || payload.auth_time > nowSec + 300) {
    return { valid: false, error: "Token auth_time is in the future" };
  }

  const keys = await getGooglePublicKeys();
  const matchingJwk = keys.find((k) => k && typeof k === "object" && k.kid === header.kid);
  if (
    !matchingJwk ||
    matchingJwk.kty !== "RSA" ||
    (matchingJwk.alg && matchingJwk.alg !== "RS256") ||
    (matchingJwk.use && matchingJwk.use !== "sig")
  ) {
    return { valid: false, error: `No valid RSA public key found for kid ${header.kid}` };
  }

  try {
    const cryptoKey = await crypto.subtle.importKey(
      "jwk",
      matchingJwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );

    const verified = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      signatureBytes,
      signedData,
    );

    if (!verified) {
      return { valid: false, error: "Cryptographic signature mismatch" };
    }

    return {
      valid: true,
      uid: payload.sub,
      email: typeof payload.email === "string" ? payload.email : undefined,
    };
  } catch (cryptoErr: any) {
    return { valid: false, error: `Crypto verification failed: ${cryptoErr?.message}` };
  }
}

interface TurnstileVerifyResult {
  success: boolean;
  "error-codes"?: string[];
  challenge_ts?: string;
  hostname?: string;
  action?: string;
  cdata?: string;
}

const ALLOWED_TURNSTILE_HOSTNAMES = new Set([
  "aegishealthai.co.in",
  "www.aegishealthai.co.in",
  "aegis-health-app-90697.web.app",
  "aegis-health-app-90697.firebaseapp.com",
  "localhost",
  "127.0.0.1",
]);

async function verifyTurnstileToken(
  token: string,
  secret: string,
  remoteIp?: string,
): Promise<{ valid: boolean; result?: TurnstileVerifyResult; error?: string }> {
  if (!token || typeof token !== "string" || token.length > 2048) {
    return { valid: false, error: "Missing or malformed Turnstile token" };
  }

  try {
    const formData = new URLSearchParams();
    formData.append("secret", secret);
    formData.append("response", token);
    if (remoteIp) {
      formData.append("remoteip", remoteIp);
    }

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formData,
    });

    if (!res.ok) {
      return { valid: false, error: `Turnstile siteverify HTTP ${res.status}` };
    }

    const data = (await res.json()) as TurnstileVerifyResult;
    if (!data.success) {
      return {
        valid: false,
        result: data,
        error: `Turnstile verification failed: ${(data["error-codes"] || []).join(", ")}`,
      };
    }

    // Verify hostname if provided
    if (data.hostname && !ALLOWED_TURNSTILE_HOSTNAMES.has(data.hostname)) {
      return {
        valid: false,
        result: data,
        error: `Turnstile hostname rejected: ${data.hostname}`,
      };
    }

    return { valid: true, result: data };
  } catch (err: any) {
    return { valid: false, error: `Turnstile request error: ${err?.message}` };
  }
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  const subtle = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (a: ArrayBufferView, b: ArrayBufferView) => boolean;
  };
  if (typeof subtle.timingSafeEqual === "function") {
    return subtle.timingSafeEqual(a, b);
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function verifyWebhookHmacSha256(
  payload: string,
  signatureHeader: string | null,
  secret: string | undefined,
): Promise<boolean> {
  if (!secret || !signatureHeader) return false;
  const normalizedHex = signatureHeader.trim().toLowerCase().replace(/^sha256=/, "");
  if (!/^[0-9a-f]{64}$/.test(normalizedHex)) return false;

  const providedBytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    providedBytes[i] = parseInt(normalizedHex.slice(i * 2, i * 2 + 2), 16);
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const expectedSig = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(payload)),
  );
  return timingSafeEqualBytes(expectedSig, providedBytes);
}

const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_RATE_LIMIT_ENTRIES = 10_000;
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

export function resetRateLimitersForTest(): void {
  rateLimitStore.clear();
}

export function resetJwksCacheForTest(): void {
  jwksCache = null;
}

function evictRateLimitEntries(now: number): void {
  for (const [k, v] of rateLimitStore.entries()) {
    if (v.resetAt <= now) {
      rateLimitStore.delete(k);
    }
  }
  while (rateLimitStore.size >= MAX_RATE_LIMIT_ENTRIES) {
    const oldestKey = rateLimitStore.keys().next().value;
    if (oldestKey === undefined) break;
    rateLimitStore.delete(oldestKey);
  }
}

async function enforceRateLimit(
  binding: { limit(options: { key: string }): Promise<{ success: boolean }> } | undefined,
  key: string,
  maxRequests: number,
  windowMs: number = RATE_LIMIT_WINDOW_MS,
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  if (binding) {
    try {
      const outcome = await binding.limit({ key });
      if (!outcome.success) {
        return { allowed: false, retryAfterSec: Math.ceil(windowMs / 1000) };
      }
    } catch (err) {
      console.warn("[RateLimit] Cloudflare binding error, falling back to isolate limiter:", err);
    }
  }

  const now = Date.now();
  const existing = rateLimitStore.get(key);
  if (!existing || existing.resetAt <= now) {
    if (rateLimitStore.size >= MAX_RATE_LIMIT_ENTRIES) {
      evictRateLimitEntries(now);
    }
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: Math.ceil(windowMs / 1000) };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: Math.ceil((existing.resetAt - now) / 1000) };
}

function getVerifiedClientIp(request: Request): string {
  // Always trust Cloudflare's verified edge header; never read spoofable X-Forwarded-For.
  return request.headers.get("CF-Connecting-IP")?.trim() || "unknown";
}

const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, private",
  "Pragma": "no-cache",
};

function withNoStoreHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", NO_STORE_HEADERS["Cache-Control"]);
  headers.set("Pragma", NO_STORE_HEADERS.Pragma);
  headers.set("X-Content-Type-Options", "nosniff");
  if (!headers.has("Cross-Origin-Resource-Policy")) {
    headers.set("Cross-Origin-Resource-Policy", "same-site");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function rateLimitExceededResponse(
  retryAfterSec: number,
  corsHeaders: Record<string, string>,
  requestId: string,
): Response {
  return new Response(
    JSON.stringify({
      error: "Too Many Requests",
      message: "Rate limit exceeded. Please wait before retrying.",
      request_id: requestId,
    }),
    {
      status: 429,
      headers: {
        ...corsHeaders,
        ...NO_STORE_HEADERS,
        "Content-Type": "application/json",
        "Retry-After": String(retryAfterSec),
      },
    },
  );
}

function getCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin") || "";
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : "https://aegishealthai.co.in";

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Request-Id, X-Firebase-AppCheck, X-Turnstile-Token, cf-turnstile-response, X-Aegis-Feature",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

export default {
  async fetch(request: Request, env: Env, ctx: any): Promise<Response> {
    const corsHeaders = getCorsHeaders(request);
    const url = new URL(request.url);
    const requestId = request.headers.get("X-Request-Id") || crypto.randomUUID();

    // 1. Handle CORS Preflight
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    // 2b. RFC 9116 security.txt (static public metadata; only cacheable Edge route)
    if (url.pathname === "/.well-known/security.txt" || url.pathname === "/security.txt") {
      const securityTxt = [
        "Contact: mailto:founder@aegishealthai.co.in",
        "Expires: 2027-12-31T23:59:59.000Z",
        "Preferred-Languages: en, mr, hi",
        "Canonical: https://aegishealthai.co.in/.well-known/security.txt",
        "Policy: https://aegishealthai.co.in/security.html",
        "Acknowledgments: https://aegishealthai.co.in/security.html#acknowledgments",
        "Hiring: https://aegishealthai.co.in/about.html",
        "",
      ].join("\n");

      return new Response(securityTxt, {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=86400",
        },
      });
    }

    const response = await handleDynamicRoute(request, env, corsHeaders, url, requestId);
    return withNoStoreHeaders(response);
  },
};

async function fetchWithGatewayFailover(
  gatewayUrl: string,
  gatewayHeaders: Record<string, string>,
  directUrl: string,
  directHeaders: Record<string, string>,
  payload: string,
  clientSignal: AbortSignal | undefined,
  label: string,
): Promise<{ response: Response; usedGateway: boolean }> {
  try {
    const gwResponse = await fetch(gatewayUrl, {
      method: "POST",
      headers: gatewayHeaders,
      body: payload,
      signal: clientSignal,
    });

    if (!gwResponse.ok && (gwResponse.status >= 502 || gwResponse.status === 401)) {
      console.warn(`[AIGateway] ${label} gateway returned HTTP ${gwResponse.status}, failing over to direct endpoint`);
      const directResponse = await fetch(directUrl, {
        method: "POST",
        headers: directHeaders,
        body: payload,
        signal: clientSignal,
      });
      return { response: directResponse, usedGateway: false };
    }

    return { response: gwResponse, usedGateway: true };
  } catch (gatewayErr) {
    if (clientSignal?.aborted) throw gatewayErr;
    console.warn(`[AIGateway] ${label} gateway fetch exception, failing over to direct endpoint:`, gatewayErr);
    const directResponse = await fetch(directUrl, {
      method: "POST",
      headers: directHeaders,
      body: payload,
      signal: clientSignal,
    });
    return { response: directResponse, usedGateway: false };
  }
}

async function handleFhirCloudRoute(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
  requestId: string,
  action: "sync" | "status" | "delete",
): Promise<Response> {
  const clientIp = getVerifiedClientIp(request);
  const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `fhir:ip:${clientIp}`, 30);
  if (!ipLimit.allowed) {
    return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
  }

  const authHeader = request.headers.get("Authorization") || "";
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!bearerToken) {
    return new Response(
      JSON.stringify({ error: "Unauthorized", message: "Missing Authorization Bearer token", request_id: requestId }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
  let userUid: string | undefined;
  if (bearerToken.includes(".")) {
    const verifyResult = await verifyFirebaseIdToken(bearerToken, projectId);
    if (verifyResult.valid && verifyResult.uid) {
      userUid = verifyResult.uid;
    } else {
      console.warn(`[Auth] JWT verification failed for FHIR ${action} ${requestId}:`, verifyResult.error);
    }
  }

  if (!userUid) {
    return new Response(
      JSON.stringify({
        error: "Unauthorized",
        message: "Invalid or expired credentials. Please provide a verified Firebase ID token.",
        request_id: requestId,
      }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const userLimit = await enforceRateLimit(env.USER_RATE_LIMITER, `fhir:uid:${userUid}`, 20);
  if (!userLimit.allowed) {
    return rateLimitExceededResponse(userLimit.retryAfterSec, corsHeaders, requestId);
  }

  const datasetId = (env.HEALTHCARE_DATASET_ID || "aegis-health-india").trim();
  const fhirStoreId = (env.HEALTHCARE_FHIR_STORE_ID || "aegis-fhir-r4").trim();
  const location = (env.HEALTHCARE_LOCATION || "asia-south1").trim();

  if (!env.GCP_VERTEX_SA_JSON) {
    return new Response(
      JSON.stringify({
        error: "Service Unavailable",
        message: "Cloud Healthcare credentials are not configured on edge.",
        request_id: requestId,
      }),
      { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const clientSignal: AbortSignal | undefined = request.signal ?? undefined;

  let preparedSyncData: PreparedFhirTransaction | undefined;
  if (action === "sync") {
    const parsed = await parseSafeJsonBody(request, 2 * 1024 * 1024);
    if (!parsed.ok) {
      return new Response(
        JSON.stringify({ error: "Bad Request", message: parsed.error, request_id: requestId }),
        { status: parsed.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (!isPlainObject(parsed.data.bundle)) {
      return new Response(
        JSON.stringify({ error: "Bad Request", message: "Request body must contain a FHIR R4 bundle object.", request_id: requestId }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const prepared = await prepareTenantTransactionBundle(parsed.data.bundle, userUid);
    if (!prepared.ok) {
      return new Response(
        JSON.stringify({ error: "Bad Request", message: prepared.error, request_id: requestId }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    preparedSyncData = prepared.data;
  }

  try {
    const tokenInfo = await getGcpAccessToken(env.GCP_VERTEX_SA_JSON);
    const gcpProjectId = tokenInfo.projectId || projectId;
    const fhirBaseUrl = buildHealthcareFhirBaseUrl(gcpProjectId, location, datasetId, fhirStoreId);
    const tenantPrefix = await deriveFhirTenantPrefix(userUid);
    const patientId = `${tenantPrefix}-self`;

    const gcpHeaders = {
      "Authorization": `Bearer ${tokenInfo.token}`,
      "x-goog-user-project": gcpProjectId,
      "Accept": "application/fhir+json",
      "User-Agent": "AegisHealthAI-Edge/2.0",
    };

    if (action === "sync" && preparedSyncData) {
      const syncRes = await fetch(fhirBaseUrl, {
        method: "POST",
        headers: {
          ...gcpHeaders,
          "Content-Type": "application/fhir+json; charset=utf-8",
        },
        body: JSON.stringify(preparedSyncData.transactionBundle),
        signal: clientSignal,
      });

      if (!syncRes.ok) {
        let diag = `Cloud Healthcare API returned HTTP ${syncRes.status}`;
        try {
          const errJson = (await syncRes.json()) as { issue?: Array<{ diagnostics?: unknown }> };
          const firstDiag = errJson?.issue?.[0]?.diagnostics;
          if (typeof firstDiag === "string" && firstDiag.trim()) {
            diag = firstDiag.trim().slice(0, 200);
          }
        } catch {
          // Ignore non-JSON upstream error bodies
        }
        const statusCode = syncRes.status === 400 || syncRes.status === 422 ? 400 : 502;
        return new Response(
          JSON.stringify({
            error: statusCode === 400 ? "Bad Request" : "Cloud Healthcare Error",
            message: diag,
            request_id: requestId,
          }),
          { status: statusCode, headers: { ...corsHeaders, "Content-Type": "application/json", "X-AI-Provider": "cloud-healthcare-fhir" } },
        );
      }

      return new Response(
        JSON.stringify({
          status: "synced",
          region: location,
          datasetId,
          fhirStoreId,
          patientId,
          syncedCount: preparedSyncData.resourceCount,
          resourceTypes: preparedSyncData.resourceTypes,
          syncedAt: new Date().toISOString(),
          request_id: requestId,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId, "X-AI-Provider": "cloud-healthcare-fhir" } },
      );
    }

    if (action === "status") {
      const patientRes = await fetch(`${fhirBaseUrl}/Patient/${encodeURIComponent(patientId)}`, {
        method: "GET",
        headers: gcpHeaders,
        signal: clientSignal,
      });

      if (patientRes.status === 404) {
        return new Response(
          JSON.stringify({
            configured: true,
            region: location,
            datasetId,
            fhirStoreId,
            patientId,
            synced: false,
            counts: { observations: 0, diagnosticReports: 0, documentReferences: 0 },
            request_id: requestId,
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
        );
      }

      if (!patientRes.ok) {
        return new Response(
          JSON.stringify({
            error: "Cloud Healthcare Error",
            message: `Failed to query FHIR Patient record (HTTP ${patientRes.status})`,
            request_id: requestId,
          }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const countTypes = ["Observation", "DiagnosticReport", "DocumentReference"] as const;
      const countValues = await Promise.all(
        countTypes.map(async (rType) => {
          const countRes = await fetch(
            `${fhirBaseUrl}/${rType}?subject=${encodeURIComponent(`Patient/${patientId}`)}&_summary=count`,
            { method: "GET", headers: gcpHeaders, signal: clientSignal },
          );
          if (!countRes.ok) return 0;
          const json = (await countRes.json()) as { total?: unknown };
          return typeof json.total === "number" && Number.isFinite(json.total) ? json.total : 0;
        }),
      );

      return new Response(
        JSON.stringify({
          configured: true,
          region: location,
          datasetId,
          fhirStoreId,
          patientId,
          synced: true,
          counts: {
            observations: countValues[0],
            diagnosticReports: countValues[1],
            documentReferences: countValues[2],
          },
          request_id: requestId,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
      );
    }

    // action === "delete" (DPDP Act 2023 cascading patient FHIR erasure)
    const childSearchSpecs: Array<{ resourceType: string; param: "subject" | "patient" }> = [
      { resourceType: "DocumentReference", param: "subject" },
      { resourceType: "DiagnosticReport", param: "subject" },
      { resourceType: "Observation", param: "subject" },
      { resourceType: "MedicationStatement", param: "subject" },
      { resourceType: "Condition", param: "subject" },
      { resourceType: "AllergyIntolerance", param: "patient" },
    ];

    const childDeleteUrls: string[] = [];
    for (const spec of childSearchSpecs) {
      const searchRes = await fetch(
        `${fhirBaseUrl}/${spec.resourceType}?${spec.param}=${encodeURIComponent(`Patient/${patientId}`)}&_elements=id&_count=100`,
        { method: "GET", headers: gcpHeaders, signal: clientSignal },
      );
      if (!searchRes.ok) {
        return new Response(
          JSON.stringify({
            error: "Cloud Healthcare Error",
            message: `Failed to enumerate ${spec.resourceType} records for deletion`,
            request_id: requestId,
          }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const searchData = (await searchRes.json()) as {
        entry?: Array<{ resource?: { id?: unknown } }>;
      };
      if (Array.isArray(searchData.entry)) {
        for (const item of searchData.entry) {
          const id = item?.resource?.id;
          if (typeof id === "string" && id.startsWith(`${tenantPrefix}-`)) {
            childDeleteUrls.push(`${spec.resourceType}/${encodeURIComponent(id)}`);
          }
        }
      }
    }

    const patientCheckRes = await fetch(`${fhirBaseUrl}/Patient/${encodeURIComponent(patientId)}`, {
      method: "GET",
      headers: gcpHeaders,
      signal: clientSignal,
    });
    const patientExists = patientCheckRes.ok;

    const deleteUrls = patientExists
      ? [...childDeleteUrls, `Patient/${encodeURIComponent(patientId)}`]
      : childDeleteUrls;

    if (deleteUrls.length === 0) {
      return new Response(
        JSON.stringify({
          status: "deleted",
          region: location,
          datasetId,
          fhirStoreId,
          patientId,
          deletedCount: 0,
          request_id: requestId,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
      );
    }

    const deleteBundle = {
      resourceType: "Bundle",
      type: "transaction",
      entry: deleteUrls.map((url) => ({
        request: { method: "DELETE", url },
      })),
    };

    const deleteRes = await fetch(fhirBaseUrl, {
      method: "POST",
      headers: {
        ...gcpHeaders,
        "Content-Type": "application/fhir+json; charset=utf-8",
      },
      body: JSON.stringify(deleteBundle),
      signal: clientSignal,
    });

    if (!deleteRes.ok) {
      return new Response(
        JSON.stringify({
          error: "Cloud Healthcare Error",
          message: `Cloud Healthcare API returned HTTP ${deleteRes.status} during FHIR erasure`,
          request_id: requestId,
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({
        status: "deleted",
        region: location,
        datasetId,
        fhirStoreId,
        patientId,
        deletedCount: deleteUrls.length,
        request_id: requestId,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
    );
  } catch (err) {
    if (clientSignal?.aborted) {
      return new Response(
        JSON.stringify({ error: "Client Closed Request", code: "CLIENT_ABORTED", request_id: requestId }),
        { status: 499, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    console.error(`[CloudHealthcare] Error during FHIR ${action} on request ${requestId}:`, err);
    return new Response(
      JSON.stringify({
        error: "Cloud Healthcare Error",
        message: "Failed to communicate with Google Cloud Healthcare FHIR R4 store",
        request_id: requestId,
      }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
}

function decodeBase64ToUint8Array(base64: string): Uint8Array | null {
  try {
    const clean = base64.replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
    if (!clean) return null;
    const binary = atob(clean);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

async function handleDicomCloudRoute(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
  requestId: string,
  action: "list" | "upload" | "metadata" | "rendered" | "delete",
  studyUidParam?: string,
): Promise<Response> {
  const clientIp = getVerifiedClientIp(request);
  const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `dicom:ip:${clientIp}`, 30);
  if (!ipLimit.allowed) {
    return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
  }

  const authHeader = request.headers.get("Authorization") || "";
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
  let userUid: string | undefined;
  if (bearerToken.includes(".")) {
    const verifyResult = await verifyFirebaseIdToken(bearerToken, projectId);
    if (verifyResult.valid && verifyResult.uid) {
      userUid = verifyResult.uid;
    }
  }
  if (!userUid) {
    return new Response(
      JSON.stringify({
        error: "Unauthorized",
        message: "Invalid or expired credentials. Please provide a verified Firebase ID token.",
        request_id: requestId,
      }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const userLimit = await enforceRateLimit(env.USER_RATE_LIMITER, `dicom:uid:${userUid}`, 20);
  if (!userLimit.allowed) {
    return rateLimitExceededResponse(userLimit.retryAfterSec, corsHeaders, requestId);
  }

  const location = (env.HEALTHCARE_LOCATION || "asia-south1").trim();
  const datasetId = (env.HEALTHCARE_DATASET_ID || "aegis-health-india").trim();
  const fhirStoreId = (env.HEALTHCARE_FHIR_STORE_ID || "aegis-fhir-r4").trim();
  const dicomStoreId = (env.HEALTHCARE_DICOM_STORE_ID || "").trim();

  if (!env.GCP_VERTEX_SA_JSON || !dicomStoreId) {
    return new Response(
      JSON.stringify({
        error: "Service Unavailable",
        message: "Cloud Healthcare DICOM Store is not configured on edge.",
        request_id: requestId,
      }),
      { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  if ((action === "metadata" || action === "rendered" || action === "delete") && !isValidDicomUid(studyUidParam)) {
    return new Response(
      JSON.stringify({
        error: "Bad Request",
        message: "Invalid DICOM StudyInstanceUID format.",
        request_id: requestId,
      }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const clientSignal: AbortSignal | undefined = request.signal ?? undefined;
  const startMs = Date.now();

  try {
    const tokenInfo = await getGcpAccessToken(env.GCP_VERTEX_SA_JSON);
    const gcpProjectId = tokenInfo.projectId || projectId;
    const fhirBaseUrl = buildHealthcareFhirBaseUrl(gcpProjectId, location, datasetId, fhirStoreId);
    const dicomBaseUrl = buildHealthcareDicomBaseUrl(gcpProjectId, location, datasetId, dicomStoreId);
    const tenantPrefix = await deriveFhirTenantPrefix(userUid);
    const patientId = `${tenantPrefix}-self`;

    const gcpAuthHeaders = {
      Authorization: `Bearer ${tokenInfo.token}`,
      "x-goog-user-project": gcpProjectId,
      "User-Agent": "AegisHealthAI-Edge/2.0",
    };

    const fetchOwnedStudies = async () => {
      const searchUrl = `${fhirBaseUrl}/DocumentReference?subject=${encodeURIComponent(`Patient/${patientId}`)}&_count=100`;
      const res = await fetch(searchUrl, {
        method: "GET",
        headers: { ...gcpAuthHeaders, Accept: "application/fhir+json" },
        signal: clientSignal,
      });
      if (res.status === 404) return [];
      if (!res.ok) {
        throw new Error(`FHIR ownership index query failed (HTTP ${res.status})`);
      }
      const bundle = await res.json();
      return parseOwnedDicomStudiesFromFhirBundle(bundle, patientId);
    };

    if (action === "list") {
      const studies = await fetchOwnedStudies();
      return new Response(
        JSON.stringify({
          configured: true,
          region: location,
          datasetId,
          dicomStoreId,
          patientId,
          studies,
          count: studies.length,
          request_id: requestId,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
      );
    }

    if (action === "upload") {
      const contentType = (request.headers.get("Content-Type") || "").toLowerCase();
      let dicomBytes: Uint8Array | null = null;
      let fileName = "study.dcm";
      let overrideModality: string | undefined;
      let overrideDescription: string | undefined;

      if (contentType.includes("application/dicom")) {
        const rawBuf = new Uint8Array(await request.arrayBuffer());
        dicomBytes = rawBuf;
        const reqUrl = new URL(request.url);
        fileName = (reqUrl.searchParams.get("fileName") || "study.dcm").slice(0, 120);
      } else {
        const parsed = await parseSafeJsonBody(request, Math.ceil(MAX_DICOM_UPLOAD_BYTES * 1.4));
        if (!parsed.ok) {
          return new Response(
            JSON.stringify({ error: "Bad Request", message: parsed.error, request_id: requestId }),
            { status: parsed.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
        const rawB64 = typeof parsed.data.dicomBase64 === "string" ? parsed.data.dicomBase64 : "";
        dicomBytes = decodeBase64ToUint8Array(rawB64);
        if (typeof parsed.data.fileName === "string" && parsed.data.fileName.trim()) {
          fileName = parsed.data.fileName.trim().slice(0, 120);
        }
        if (typeof parsed.data.modality === "string" && parsed.data.modality.trim()) {
          overrideModality = parsed.data.modality.trim().slice(0, 16);
        }
        if (typeof parsed.data.studyDescription === "string" && parsed.data.studyDescription.trim()) {
          overrideDescription = parsed.data.studyDescription.trim().slice(0, 120);
        }
      }

      if (!dicomBytes) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Missing or invalid DICOM binary payload.", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const validCheck = validateDicomPart10Bytes(dicomBytes);
      if (!validCheck.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: validCheck.error, request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const parsedMeta = extractBasicDicomMetadata(dicomBytes);
      const boundary = `aegis-dcm-${crypto.randomUUID().replace(/-/g, "")}`;
      const multipartBody = buildStowRsMultipartBody(dicomBytes, boundary);

      const stowRes = await fetch(`${dicomBaseUrl}/studies`, {
        method: "POST",
        headers: {
          ...gcpAuthHeaders,
          Accept: "application/dicom+json",
          "Content-Type": `multipart/related; type="application/dicom"; boundary=${boundary}`,
        },
        body: multipartBody,
        signal: clientSignal,
      });

      if (!stowRes.ok) {
        const statusCode = stowRes.status === 400 || stowRes.status === 409 ? stowRes.status : 502;
        return new Response(
          JSON.stringify({
            error: statusCode === 400 ? "Invalid DICOM File" : "Cloud Healthcare DICOM Error",
            message: `Cloud Healthcare STOW-RS rejected upload (HTTP ${stowRes.status}).`,
            request_id: requestId,
          }),
          { status: statusCode, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      let stowJson: unknown = null;
      try {
        stowJson = await stowRes.json();
      } catch {
        stowJson = null;
      }

      const studyInstanceUid = extractStudyUidFromStowResponse(
        stowJson,
        parsedMeta.studyInstanceUid,
      );
      if (!studyInstanceUid) {
        return new Response(
          JSON.stringify({
            error: "Cloud Healthcare DICOM Error",
            message: "Uploaded DICOM lacked a valid StudyInstanceUID in STOW-RS response.",
            request_id: requestId,
          }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const uploadedAt = new Date().toISOString();
      const ownership = await buildDicomOwnershipTransaction({
        tenantPrefix,
        patientId,
        studyInstanceUid,
        modality: parsedMeta.modality || overrideModality || "OT",
        studyDate: parsedMeta.studyDate,
        studyDescription: parsedMeta.studyDescription || overrideDescription || "DICOM Imaging Study",
        fileName,
        uploadedAt,
      });

      const fhirRes = await fetch(fhirBaseUrl, {
        method: "POST",
        headers: {
          ...gcpAuthHeaders,
          Accept: "application/fhir+json",
          "Content-Type": "application/fhir+json; charset=utf-8",
        },
        body: JSON.stringify(ownership.transactionBundle),
        signal: clientSignal,
      });

      if (!fhirRes.ok) {
        // Compensating delete so unindexed orphaned DICOM studies cannot remain in the store.
        await fetch(`${dicomBaseUrl}/studies/${encodeURIComponent(studyInstanceUid)}`, {
          method: "DELETE",
          headers: gcpAuthHeaders,
        }).catch(() => {});
        return new Response(
          JSON.stringify({
            error: "Cloud Healthcare Error",
            message: `Failed to bind DICOM tenant ownership in FHIR store (HTTP ${fhirRes.status}).`,
            request_id: requestId,
          }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      await emitZeroPhiAiTelemetry({
        requestId,
        route: "/api/dicom/studies",
        feature: "dicom_stow_rs",
        provider: "vertex-ai",
        model: "cloud-healthcare-dicom",
        uid: userUid,
        status: 201,
        startMs,
        modelArmor: "off",
        outputGuard: "off",
      });

      return new Response(
        JSON.stringify({
          status: "stored",
          region: location,
          datasetId,
          dicomStoreId,
          studyInstanceUid,
          docRefId: ownership.docRefId,
          modality: parsedMeta.modality || overrideModality || "OT",
          studyDate: parsedMeta.studyDate,
          studyDescription: parsedMeta.studyDescription || overrideDescription || "DICOM Imaging Study",
          fileName,
          uploadedAt,
          request_id: requestId,
        }),
        { status: 201, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
      );
    }

    // Ownership verification for metadata and delete (prevents cross-tenant IDOR)
    const ownedStudies = await fetchOwnedStudies();
    const targetStudy = ownedStudies.find((s) => s.studyInstanceUid === studyUidParam);
    if (!targetStudy) {
      return new Response(
        JSON.stringify({
          error: "Not Found",
          message: "DICOM study not found for this account.",
          request_id: requestId,
        }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "metadata") {
      const metaRes = await fetch(
        `${dicomBaseUrl}/studies/${encodeURIComponent(targetStudy.studyInstanceUid)}/metadata`,
        {
          method: "GET",
          headers: { ...gcpAuthHeaders, Accept: "application/dicom+json" },
          signal: clientSignal,
        },
      );
      if (!metaRes.ok) {
        return new Response(
          JSON.stringify({
            error: "Cloud Healthcare DICOM Error",
            message: `Failed to retrieve DICOM metadata (HTTP ${metaRes.status}).`,
            request_id: requestId,
          }),
          { status: metaRes.status === 404 ? 404 : 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const dicomJson = await metaRes.json();
      const summary = summarizeDicomStudyMetadata(dicomJson);
      return new Response(
        JSON.stringify({
          region: location,
          dicomStoreId,
          studyInstanceUid: targetStudy.studyInstanceUid,
          fileName: targetStudy.fileName,
          uploadedAt: targetStudy.uploadedAt,
          summary,
          request_id: requestId,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
      );
    }

    if (action === "rendered") {
      const metaRes = await fetch(
        `${dicomBaseUrl}/studies/${encodeURIComponent(targetStudy.studyInstanceUid)}/metadata`,
        {
          method: "GET",
          headers: { ...gcpAuthHeaders, Accept: "application/dicom+json" },
          signal: clientSignal,
        },
      );
      if (!metaRes.ok) {
        return new Response(
          JSON.stringify({
            error: "Cloud Healthcare DICOM Error",
            message: `Failed to retrieve DICOM metadata for rendering (HTTP ${metaRes.status}).`,
            request_id: requestId,
          }),
          { status: metaRes.status === 404 ? 404 : 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const dicomJson = await metaRes.json();
      const inst = extractFirstInstanceFromDicomMetadata(dicomJson);
      if (!inst) {
        return new Response(
          JSON.stringify({
            error: "No Renderable Instance",
            message: "No renderable DICOM image instance found in this study.",
            request_id: requestId,
          }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const renderedUrl = `${dicomBaseUrl}/studies/${encodeURIComponent(targetStudy.studyInstanceUid)}/series/${encodeURIComponent(inst.seriesInstanceUid)}/instances/${encodeURIComponent(inst.sopInstanceUid)}/rendered`;
      const renderRes = await fetch(renderedUrl, {
        method: "GET",
        headers: { ...gcpAuthHeaders, Accept: "image/jpeg" },
        signal: clientSignal,
      });
      if (!renderRes.ok) {
        return new Response(
          JSON.stringify({
            error: "Cloud Healthcare WADO-RS Error",
            message: `Failed to render DICOM image frame (HTTP ${renderRes.status}).`,
            request_id: requestId,
          }),
          { status: renderRes.status === 404 ? 404 : 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const frameBuf = await renderRes.arrayBuffer();
      if (frameBuf.byteLength === 0) {
        return new Response(
          JSON.stringify({
            error: "Empty Rendered Frame",
            message: "Cloud Healthcare returned an empty WADO-RS frame.",
            request_id: requestId,
          }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (frameBuf.byteLength > 4 * 1024 * 1024) {
        return new Response(
          JSON.stringify({
            error: "Payload Too Large",
            message: "Rendered DICOM frame exceeds 4 MB browser preview cap.",
            request_id: requestId,
          }),
          { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const mimeType = (renderRes.headers.get("Content-Type") || "image/jpeg").split(";")[0].trim() || "image/jpeg";
      const imageBase64 = uint8ArrayToBase64(new Uint8Array(frameBuf));

      return new Response(
        JSON.stringify({
          region: location,
          dicomStoreId,
          studyInstanceUid: targetStudy.studyInstanceUid,
          seriesInstanceUid: inst.seriesInstanceUid,
          sopInstanceUid: inst.sopInstanceUid,
          modality: inst.modality || targetStudy.modality,
          mimeType,
          imageBase64,
          byteLength: frameBuf.byteLength,
          request_id: requestId,
        }),
        {
          status: 200,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
            "Cache-Control": "no-store, private",
            "X-Request-Id": requestId,
          },
        },
      );
    }

    // action === "delete" (DPDP Act 2023 Sec 12 erasure of both DICOM study and FHIR pointer)
    const dicomDelRes = await fetch(
      `${dicomBaseUrl}/studies/${encodeURIComponent(targetStudy.studyInstanceUid)}`,
      {
        method: "DELETE",
        headers: gcpAuthHeaders,
        signal: clientSignal,
      },
    );
    if (!dicomDelRes.ok && dicomDelRes.status !== 404) {
      return new Response(
        JSON.stringify({
          error: "Cloud Healthcare DICOM Error",
          message: `Failed to delete DICOM study (HTTP ${dicomDelRes.status}).`,
          request_id: requestId,
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (targetStudy.docRefId) {
      await fetch(`${fhirBaseUrl}/DocumentReference/${encodeURIComponent(targetStudy.docRefId)}`, {
        method: "DELETE",
        headers: { ...gcpAuthHeaders, Accept: "application/fhir+json" },
        signal: clientSignal,
      }).catch(() => {});
    }

    return new Response(
      JSON.stringify({
        status: "deleted",
        region: location,
        dicomStoreId,
        studyInstanceUid: targetStudy.studyInstanceUid,
        deletedAt: new Date().toISOString(),
        request_id: requestId,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
    );
  } catch (err) {
    if (clientSignal?.aborted) {
      return new Response(
        JSON.stringify({ error: "Client Closed Request", code: "CLIENT_ABORTED", request_id: requestId }),
        { status: 499, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    console.error(`[CloudHealthcareDICOM] Error during DICOM ${action} on request ${requestId}:`, err);
    return new Response(
      JSON.stringify({
        error: "Cloud Healthcare DICOM Error",
        message: "Failed to communicate with Mumbai Cloud Healthcare DICOM Store.",
        request_id: requestId,
      }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
}

async function handleAbdmBridgeRoute(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
  requestId: string,
  action: "otp_request" | "otp_verify" | "link_contexts" | "consent_notify",
): Promise<Response> {
  const clientIp = getVerifiedClientIp(request);
  const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `abdm:ip:${clientIp}`, 30);
  if (!ipLimit.allowed) {
    return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
  }

  const authHeader = request.headers.get("Authorization") || "";
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
  let userUid: string | undefined;
  if (bearerToken.includes(".")) {
    const verifyResult = await verifyFirebaseIdToken(bearerToken, projectId);
    if (verifyResult.valid && verifyResult.uid) {
      userUid = verifyResult.uid;
    }
  }
  if (!userUid) {
    return new Response(
      JSON.stringify({
        error: "Unauthorized",
        message: "Invalid or expired credentials. Please provide a verified Firebase ID token.",
        request_id: requestId,
      }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const userLimit = await enforceRateLimit(env.USER_RATE_LIMITER, `abdm:uid:${userUid}`, 20);
  if (!userLimit.allowed) {
    return rateLimitExceededResponse(userLimit.retryAfterSec, corsHeaders, requestId);
  }

  const parsed = await parseSafeJsonBody(request, 64 * 1024);
  if (!parsed.ok) {
    return new Response(
      JSON.stringify({ error: "Bad Request", message: parsed.error, request_id: requestId }),
      { status: parsed.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const gatewayStatus = getAbdmGatewayStatus(env);
  const clientSignal: AbortSignal | undefined = request.signal ?? undefined;

  if (action === "otp_request") {
    const validated = validateAbdmOtpRequestPayload(parsed.data);
    if (!validated.ok) {
      return new Response(
        JSON.stringify({ error: "Bad Request", message: validated.error, request_id: requestId }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (!gatewayStatus.configured) {
      return new Response(
        JSON.stringify({
          mode: "simulation",
          gatewayReady: false,
          txnId: `sim-txn-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          authMode: validated.data.authMode,
          maskedTarget: validated.data.maskedTarget,
          expiresInSeconds: 300,
          message: "NHA ABDM Sandbox keys pending — running verified local simulation mode.",
          request_id: requestId,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
      );
    }

    const session = await getAbdmGatewaySessionToken(env, clientSignal);
    if (!session.ok) {
      return new Response(
        JSON.stringify({ error: "ABDM Gateway Error", message: session.error, request_id: requestId }),
        { status: session.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const upstream = await fetch(`${session.baseUrl}/abha/api/v3/enrollment/request/otp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
        "REQUEST-ID": requestId,
        TIMESTAMP: new Date().toISOString(),
        "X-CM-ID": session.cmId,
      },
      body: JSON.stringify({
        scope: [validated.data.authMode === "aadhaar" ? "abha-enrol" : "abha-login"],
        loginHint: validated.data.authMode,
        loginId: validated.data.cleanIdentifier,
        otpSystem: validated.data.authMode === "aadhaar" ? "aadhaar" : "abdm",
      }),
      signal: clientSignal,
    });

    if (!upstream.ok) {
      return new Response(
        JSON.stringify({
          error: "ABDM Gateway Error",
          message: `NHA ABDM OTP request failed (HTTP ${upstream.status}).`,
          request_id: requestId,
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const upstreamJson = (await upstream.json()) as { txnId?: string; message?: string };
    return new Response(
      JSON.stringify({
        mode: gatewayStatus.mode,
        gatewayReady: true,
        txnId: upstreamJson.txnId || requestId,
        authMode: validated.data.authMode,
        maskedTarget: validated.data.maskedTarget,
        expiresInSeconds: 300,
        request_id: requestId,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
    );
  }

  if (action === "otp_verify") {
    const validated = validateAbdmOtpVerifyPayload(parsed.data);
    if (!validated.ok) {
      return new Response(
        JSON.stringify({ error: "Bad Request", message: validated.error, request_id: requestId }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (!gatewayStatus.configured) {
      const receiptSha256 = await computeAbdmReceiptSha256([
        "M1_SIM",
        userUid,
        validated.data.txnId,
        validated.data.preferredAddress || "patient",
      ]);
      return new Response(
        JSON.stringify({
          mode: "simulation",
          gatewayReady: false,
          verified: true,
          txnId: validated.data.txnId,
          receiptSha256,
          request_id: requestId,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
      );
    }

    const session = await getAbdmGatewaySessionToken(env, clientSignal);
    if (!session.ok) {
      return new Response(
        JSON.stringify({ error: "ABDM Gateway Error", message: session.error, request_id: requestId }),
        { status: session.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const upstream = await fetch(`${session.baseUrl}/abha/api/v3/profile/login/verify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
        "REQUEST-ID": requestId,
        TIMESTAMP: new Date().toISOString(),
        "X-CM-ID": session.cmId,
      },
      body: JSON.stringify({
        scope: ["abha-login", validated.data.authMode === "aadhaar" ? "aadhaar-verify" : "mobile-verify"],
        authData: {
          authMethods: ["otp"],
          otp: {
            txnId: validated.data.txnId,
            otpValue: validated.data.otp,
          },
        },
      }),
      signal: clientSignal,
    });

    if (!upstream.ok) {
      return new Response(
        JSON.stringify({
          error: "ABDM Verification Failed",
          message: `NHA ABDM OTP verification failed (HTTP ${upstream.status}).`,
          request_id: requestId,
        }),
        { status: upstream.status === 400 || upstream.status === 401 ? 401 : 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const upstreamJson = (await upstream.json()) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        mode: gatewayStatus.mode,
        gatewayReady: true,
        verified: true,
        txnId: validated.data.txnId,
        profileSummary: {
          abhaNumber: typeof upstreamJson.ABHANumber === "string" ? upstreamJson.ABHANumber : undefined,
          abhaAddress: typeof upstreamJson.preferredAbhaAddress === "string" ? upstreamJson.preferredAbhaAddress : undefined,
        },
        request_id: requestId,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
    );
  }

  if (action === "link_contexts") {
    const validated = validateAbdmLinkContextPayload(parsed.data);
    if (!validated.ok) {
      return new Response(
        JSON.stringify({ error: "Bad Request", message: validated.error, request_id: requestId }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const timestamp = new Date().toISOString();
    const receiptSha256 = await computeAbdmReceiptSha256([
      "M2_LINK",
      gatewayStatus.hipId,
      validated.data.abhaAddress,
      validated.data.careContexts.map((c) => c.referenceNumber).join(","),
      timestamp,
    ]);

    if (gatewayStatus.configured) {
      const session = await getAbdmGatewaySessionToken(env, clientSignal);
      if (!session.ok) {
        return new Response(
          JSON.stringify({ error: "ABDM Gateway Error", message: session.error, request_id: requestId }),
          { status: session.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const upstream = await fetch(`${session.baseUrl}/api/hiecm/hip/v3/link/carecontext`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
          "REQUEST-ID": requestId,
          TIMESTAMP: timestamp,
          "X-CM-ID": session.cmId,
          "X-HIP-ID": gatewayStatus.hipId,
        },
        body: JSON.stringify({
          abhaAddress: validated.data.abhaAddress,
          patient: [
            {
              referenceNumber: validated.data.patientReferenceNumber,
              careContexts: validated.data.careContexts.map((c) => ({
                referenceNumber: c.referenceNumber,
                display: c.display,
              })),
              hiType: validated.data.careContexts[0].hiType,
              count: validated.data.careContexts.length,
            },
          ],
        }),
        signal: clientSignal,
      });
      if (!upstream.ok) {
        return new Response(
          JSON.stringify({
            error: "ABDM Link Error",
            message: `NHA M2 care-context link failed (HTTP ${upstream.status}).`,
            request_id: requestId,
          }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
    }

    return new Response(
      JSON.stringify({
        status: "linked",
        mode: gatewayStatus.mode,
        gatewayReady: gatewayStatus.configured,
        hipId: gatewayStatus.hipId,
        linkedCount: validated.data.careContexts.length,
        receiptSha256,
        timestamp,
        request_id: requestId,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
    );
  }

  // action === "consent_notify" (M3 Consent Artifact provenance & gateway notification)
  const validated = validateAbdmConsentNotifyPayload(parsed.data);
  if (!validated.ok) {
    return new Response(
      JSON.stringify({ error: "Bad Request", message: validated.error, request_id: requestId }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const timestamp = new Date().toISOString();
  const receiptSha256 = await computeAbdmReceiptSha256([
    "M3_CONSENT",
    validated.data.consentRequestId,
    validated.data.action,
    validated.data.abhaAddress,
    validated.data.hiuId,
    validated.data.hiTypes.join(","),
    timestamp,
  ]);

  if (gatewayStatus.configured) {
    const session = await getAbdmGatewaySessionToken(env, clientSignal);
    if (!session.ok) {
      return new Response(
        JSON.stringify({ error: "ABDM Gateway Error", message: session.error, request_id: requestId }),
        { status: session.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const upstream = await fetch(`${session.baseUrl}/api/hiecm/consent/v3/request/hip/on-notify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
        "REQUEST-ID": requestId,
        TIMESTAMP: timestamp,
        "X-CM-ID": session.cmId,
        "X-HIP-ID": gatewayStatus.hipId,
      },
      body: JSON.stringify({
        acknowledgement: {
          status: "OK",
          consentId: validated.data.consentRequestId,
        },
        response: { requestId },
      }),
      signal: clientSignal,
    });
    if (!upstream.ok) {
      return new Response(
        JSON.stringify({
          error: "ABDM Consent Notify Error",
          message: `NHA M3 consent notification failed (HTTP ${upstream.status}).`,
          request_id: requestId,
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
  }

  return new Response(
    JSON.stringify({
      status: validated.data.action,
      mode: gatewayStatus.mode,
      gatewayReady: gatewayStatus.configured,
      consentRequestId: validated.data.consentRequestId,
      hipId: gatewayStatus.hipId,
      receiptSha256,
      timestamp,
      request_id: requestId,
    }),
    { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
  );
}

const VERTEX_CACHED_CONTENT_PATTERN =
  /^projects\/([a-zA-Z0-9._-]{1,64})\/locations\/[a-zA-Z0-9._-]{1,32}\/cachedContents\/[a-zA-Z0-9._-]{1,128}$/;

function normalizeGeminiGenerationConfig(
  generationConfig: unknown,
  targetModel: string,
  isLounge: boolean,
  maxAllowedTokens?: number,
): Record<string, unknown> | undefined {
  if (isLounge) {
    return clampLoungeGenerationConfig(generationConfig);
  }
  if (!isPlainObject(generationConfig)) {
    return undefined;
  }
  const cfg: Record<string, unknown> = { ...generationConfig };
  if (
    typeof maxAllowedTokens === "number" &&
    typeof cfg.maxOutputTokens === "number" &&
    Number.isFinite(cfg.maxOutputTokens) &&
    cfg.maxOutputTokens > maxAllowedTokens
  ) {
    cfg.maxOutputTokens = maxAllowedTokens;
  }
  if (
    (targetModel.startsWith("gemini-4") || targetModel === "gemini-3.8-flash") &&
    typeof cfg.maxOutputTokens === "number" &&
    Number.isFinite(cfg.maxOutputTokens) &&
    cfg.maxOutputTokens <= 2048 &&
    cfg.thinkingConfig === undefined
  ) {
    cfg.thinkingConfig = { thinkingLevel: "low" };
  }
  return cfg;
}

function validateGeminiTools(
  rawTools: unknown,
): { ok: true; tools: Array<{ googleSearch: Record<string, never> }> | undefined } | { ok: false; error: string } {
  if (rawTools === undefined) {
    return { ok: true, tools: undefined };
  }
  if (!Array.isArray(rawTools) || rawTools.length === 0 || rawTools.length > 1) {
    return { ok: false, error: "Invalid tools configuration: only [{ googleSearch: {} }] is supported" };
  }
  const tool = rawTools[0];
  if (!isPlainObject(tool) || Object.keys(tool).length !== 1 || !isPlainObject(tool.googleSearch) || Object.keys(tool.googleSearch).length !== 0) {
    return { ok: false, error: "Unsupported tool declaration: only Google Search grounding is allowed" };
  }
  return { ok: true, tools: [{ googleSearch: {} }] };
}

function validateCachedContentResource(
  rawCachedContent: unknown,
  expectedProjectId: string,
): { ok: true; cachedContent: string | undefined } | { ok: false; error: string } {
  if (rawCachedContent === undefined) {
    return { ok: true, cachedContent: undefined };
  }
  if (typeof rawCachedContent !== "string") {
    return { ok: false, error: "cachedContent must be a string resource name" };
  }
  const trimmed = rawCachedContent.trim();
  const match = VERTEX_CACHED_CONTENT_PATTERN.exec(trimmed);
  if (!match || match[1] !== expectedProjectId) {
    return { ok: false, error: "Invalid or cross-project cachedContent resource name" };
  }
  return { ok: true, cachedContent: trimmed };
}

async function handleAuthenticatedJsonCloudProxy<T>(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
  requestId: string,
  opts: { ratePrefix: string; ipMax: number; uidMax: number; maxBodyBytes: number; serviceLabel: string },
  validator: (data: Record<string, unknown>) => { ok: true; data: T } | { ok: false; error: string } | ({ ok: true } & T),
  executor: (
    validated: T,
    tokenInfo: { token: string; projectId?: string },
    projectId: string,
    clientSignal: AbortSignal | undefined,
  ) => Promise<
    | { ok: true; provider: string; body: Record<string, unknown> }
    | { ok: false; status: number; error: string; message: string }
  >,
): Promise<Response> {
  const clientIp = getVerifiedClientIp(request);
  const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `${opts.ratePrefix}:ip:${clientIp}`, opts.ipMax);
  if (!ipLimit.allowed) {
    return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
  }

  const authHeader = request.headers.get("Authorization") || "";
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!bearerToken) {
    return new Response(
      JSON.stringify({ error: "Unauthorized", message: "Missing Authorization Bearer token", request_id: requestId }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
  const verifyResult = bearerToken.includes(".")
    ? await verifyFirebaseIdToken(bearerToken, projectId)
    : { valid: false, error: "Malformed JWT" };
  if (!verifyResult.valid || !verifyResult.uid) {
    return new Response(
      JSON.stringify({
        error: "Unauthorized",
        message: "Invalid or expired credentials. Please provide a verified Firebase ID token.",
        request_id: requestId,
      }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const userLimit = await enforceRateLimit(env.USER_RATE_LIMITER, `${opts.ratePrefix}:uid:${verifyResult.uid}`, opts.uidMax);
  if (!userLimit.allowed) {
    return rateLimitExceededResponse(userLimit.retryAfterSec, corsHeaders, requestId);
  }

  const parsed = await parseSafeJsonBody(request, opts.maxBodyBytes);
  if (!parsed.ok) {
    return new Response(
      JSON.stringify({ error: "Bad Request", message: parsed.error, request_id: requestId }),
      { status: parsed.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const validated = validator(parsed.data);
  if (!validated.ok) {
    return new Response(
      JSON.stringify({ error: "Bad Request", message: (validated as { error: string }).error, request_id: requestId }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  if (!env.GCP_VERTEX_SA_JSON) {
    return new Response(
      JSON.stringify({
        error: "Service Unavailable",
        message: `${opts.serviceLabel} credentials are not configured on edge`,
        request_id: requestId,
      }),
      { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const payloadData = ("data" in validated ? validated.data : validated) as T;
  const clientSignal: AbortSignal | undefined = request.signal ?? undefined;

  try {
    const tokenInfo = await getGcpAccessToken(env.GCP_VERTEX_SA_JSON);
    const execRes = await executor(payloadData, tokenInfo, projectId, clientSignal);
    if (!execRes.ok) {
      return new Response(
        JSON.stringify({ error: execRes.error, message: execRes.message, request_id: requestId }),
        { status: execRes.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    return new Response(JSON.stringify(execRes.body), {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        "X-Request-Id": requestId,
        "X-AI-Provider": execRes.provider,
      },
    });
  } catch {
    if (clientSignal?.aborted) {
      return new Response(
        JSON.stringify({ error: "Client Closed Request", code: "CLIENT_ABORTED", request_id: requestId }),
        { status: 499, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({
        error: `${opts.serviceLabel} Error`,
        message: `Failed to invoke ${opts.serviceLabel} via Google Cloud`,
        request_id: requestId,
      }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
}

async function screenTextWithEdgeModelArmor(params: {
  text: string;
  env: Env;
  projectId: string;
  requestId: string;
  corsHeaders: Record<string, string>;
  signal?: AbortSignal;
}): Promise<
  | { blocked: true; response: Response; status: "blocked" }
  | { blocked: false; status: "pass" | "skipped" | "off" }
> {
  const { text, env, projectId, requestId, corsHeaders, signal } = params;
  if (!env.GCP_VERTEX_SA_JSON || !env.MODEL_ARMOR_TEMPLATE_ID) {
    return { blocked: false, status: "off" };
  }
  if (!text.trim()) {
    return { blocked: false, status: "skipped" };
  }
  try {
    const tokenInfo = await getGcpAccessToken(env.GCP_VERTEX_SA_JSON);
    const armorRes = await screenPromptWithModelArmor({
      text,
      projectId: tokenInfo.projectId || projectId,
      location: env.MODEL_ARMOR_LOCATION || "asia-south1",
      templateId: env.MODEL_ARMOR_TEMPLATE_ID,
      accessToken: tokenInfo.token,
      signal,
    });
    if (armorRes.blocked) {
      console.warn(`[ModelArmor] Blocked request ${requestId} (${armorRes.reason || "policy"})`);
      return {
        blocked: true,
        status: "blocked",
        response: new Response(
          JSON.stringify({
            error: "Prompt Rejected by Security Policy",
            message: "Your request triggered prompt-injection or unsafe-link screening.",
            code: "MODEL_ARMOR_BLOCKED",
            request_id: requestId,
          }),
          {
            status: 400,
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json",
              "X-Request-Id": requestId,
              "X-Model-Armor": "blocked",
            },
          },
        ),
      };
    }
    return { blocked: false, status: armorRes.skipped ? "skipped" : "pass" };
  } catch (err) {
    if (signal?.aborted) throw err;
    console.warn("[ModelArmor] Edge screening unavailable, failing open cleanly:", err);
    return { blocked: false, status: "skipped" };
  }
}

async function handleDynamicRoute(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
  url: URL,
  requestId: string,
): Promise<Response> {
    // 2. Health probe
    if (url.pathname === "/api/health" || url.pathname === "/health") {
      return new Response(
        JSON.stringify({
          status: "healthy",
          vertexAiConfigured: Boolean(env.GCP_VERTEX_SA_JSON),
          clinicalSearchConfigured: Boolean(env.GCP_VERTEX_SA_JSON),
          fhirStoreConfigured: Boolean(
            env.GCP_VERTEX_SA_JSON &&
            env.HEALTHCARE_DATASET_ID &&
            env.HEALTHCARE_FHIR_STORE_ID,
          ),
          fhirRegion: env.HEALTHCARE_LOCATION || "asia-south1",
          dicomStoreConfigured: Boolean(
            env.GCP_VERTEX_SA_JSON &&
            env.HEALTHCARE_DATASET_ID &&
            env.HEALTHCARE_DICOM_STORE_ID,
          ),
          dicomRegion: env.HEALTHCARE_LOCATION || "asia-south1",
          abdmBridgeReady: true,
          abdmMode: getAbdmGatewayStatus(env).mode,
          modelArmorConfigured: Boolean(env.GCP_VERTEX_SA_JSON && env.MODEL_ARMOR_TEMPLATE_ID),
          cloudTtsConfigured: Boolean(env.GCP_VERTEX_SA_JSON),
          airQualityConfigured: Boolean(env.GCP_VERTEX_SA_JSON),
          nimConfigured: Boolean(env.NVIDIA_NIM_API_KEY),
          bedrockConfigured: Boolean(env.BEDROCK_API_KEY || env.BEDROCK_MANTLE_API_KEY),
          bedrockRegion: env.BEDROCK_REGION || DEFAULT_BEDROCK_CONVERSE_REGION,
          contextCacheConfigured: Boolean(env.GCP_VERTEX_SA_JSON),
          audioTranscribeConfigured: Boolean(env.GCP_VERTEX_SA_JSON),
          phiDeidentifyConfigured: true,
          clinicalOntologiesConfigured: Boolean(
            env.AWS_COMPREHEND_ACCESS_KEY_ID && env.AWS_COMPREHEND_SECRET_ACCESS_KEY,
          ),
          sseStreamingEnabled: true,
          medgemmaConfigured: Boolean(
            env.MEDGEMMA_ENABLED === "true" &&
            env.GCP_VERTEX_SA_JSON &&
            validatePrivateCloudRunUrl(env.MEDGEMMA_CLOUDRUN_URL),
          ),
          txgemmaConfigured: Boolean(
            env.TXGEMMA_ENABLED === "true" &&
            env.GCP_VERTEX_SA_JSON &&
            validatePrivateCloudRunUrl(env.TXGEMMA_CLOUDRUN_URL),
          ),
          medEncodersConfigured: Boolean(
            env.MED_ENCODERS_ENABLED === "true" &&
            env.GCP_VERTEX_SA_JSON &&
            validatePrivateCloudRunUrl(env.MED_ENCODERS_CLOUDRUN_URL),
          ),
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (url.pathname === "/api/ai/context-cache" && request.method === "POST") {
      return handleAuthenticatedJsonCloudProxy(
        request,
        env,
        corsHeaders,
        requestId,
        { ratePrefix: "ctx-cache", ipMax: 30, uidMax: 20, maxBodyBytes: 4 * 1024 * 1024, serviceLabel: "Vertex Context Cache" },
        validateContextCachePayload,
        async (validated, tokenInfo, resolvedProjectId, clientSignal) => {
          const textForArmor = [
            extractPromptTextForScreening(validated.systemInstruction),
            extractPromptTextForScreening(validated.contents),
          ]
            .filter(Boolean)
            .join("\n");
          const armorCheck = await screenTextWithEdgeModelArmor({
            text: textForArmor,
            env,
            projectId: tokenInfo.projectId || resolvedProjectId,
            requestId,
            corsHeaders,
            signal: clientSignal,
          });
          if (armorCheck.blocked) {
            return {
              ok: false,
              status: 400,
              error: "Prompt Rejected by Security Policy",
              message: "Context cache content triggered prompt-injection or unsafe-link screening.",
            };
          }

          const cacheRes = await createVertexContextCache({
            validated,
            projectId: tokenInfo.projectId || resolvedProjectId,
            location: env.GCP_VERTEX_LOCATION || "global",
            accessToken: tokenInfo.token,
            signal: clientSignal,
          });
          if (!cacheRes.ok) {
            return { ok: false, status: cacheRes.status, error: "Vertex Context Cache Error", message: cacheRes.error };
          }
          return {
            ok: true,
            provider: "vertex-context-cache",
            body: {
              name: cacheRes.name,
              model: cacheRes.model,
              expireTime: cacheRes.expireTime,
              usageMetadata: cacheRes.usageMetadata,
              provider: "vertex-context-cache",
              request_id: requestId,
            },
          };
        },
      );
    }

    if (url.pathname === "/api/fhir/sync" && request.method === "POST") {
      return handleFhirCloudRoute(request, env, corsHeaders, requestId, "sync");
    }
    if (url.pathname === "/api/fhir/status" && request.method === "GET") {
      return handleFhirCloudRoute(request, env, corsHeaders, requestId, "status");
    }
    if (url.pathname === "/api/fhir/records" && request.method === "DELETE") {
      return handleFhirCloudRoute(request, env, corsHeaders, requestId, "delete");
    }

    // Phase 4: Mumbai Cloud Healthcare DICOM Store (STOW-RS / QIDO-RS / DPDP Erasure)
    if (url.pathname === "/api/dicom/studies" && request.method === "GET") {
      return handleDicomCloudRoute(request, env, corsHeaders, requestId, "list");
    }
    if (url.pathname === "/api/dicom/studies" && request.method === "POST") {
      return handleDicomCloudRoute(request, env, corsHeaders, requestId, "upload");
    }
    const safeDecodeSegment = (raw: string): string => {
      try {
        return decodeURIComponent(raw);
      } catch {
        return "";
      }
    };
    const dicomMetaMatch = url.pathname.match(/^\/api\/dicom\/studies\/([^/]+)\/metadata$/);
    if (dicomMetaMatch && request.method === "GET") {
      return handleDicomCloudRoute(
        request,
        env,
        corsHeaders,
        requestId,
        "metadata",
        safeDecodeSegment(dicomMetaMatch[1]),
      );
    }
    const dicomRenderedMatch = url.pathname.match(/^\/api\/dicom\/studies\/([^/]+)\/rendered$/);
    if (dicomRenderedMatch && request.method === "GET") {
      return handleDicomCloudRoute(
        request,
        env,
        corsHeaders,
        requestId,
        "rendered",
        safeDecodeSegment(dicomRenderedMatch[1]),
      );
    }
    const dicomStudyMatch = url.pathname.match(/^\/api\/dicom\/studies\/([^/]+)$/);
    if (dicomStudyMatch && request.method === "DELETE") {
      return handleDicomCloudRoute(
        request,
        env,
        corsHeaders,
        requestId,
        "delete",
        safeDecodeSegment(dicomStudyMatch[1]),
      );
    }

    // Phase 4: NHA ABDM v3 Gateway Bridge (M1 / M2 / M3)
    if (url.pathname === "/api/abdm/status" && request.method === "GET") {
      return new Response(
        JSON.stringify({
          ...getAbdmGatewayStatus(env),
          request_id: requestId,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId } },
      );
    }
    if (url.pathname === "/api/abdm/v3/m1/otp/request" && request.method === "POST") {
      return handleAbdmBridgeRoute(request, env, corsHeaders, requestId, "otp_request");
    }
    if (url.pathname === "/api/abdm/v3/m1/otp/verify" && request.method === "POST") {
      return handleAbdmBridgeRoute(request, env, corsHeaders, requestId, "otp_verify");
    }
    if (url.pathname === "/api/abdm/v3/m2/care-contexts/link" && request.method === "POST") {
      return handleAbdmBridgeRoute(request, env, corsHeaders, requestId, "link_contexts");
    }
    if (url.pathname === "/api/abdm/v3/m3/consent/notify" && request.method === "POST") {
      return handleAbdmBridgeRoute(request, env, corsHeaders, requestId, "consent_notify");
    }

    if (url.pathname === "/api/audio/synthesize" && request.method === "POST") {
      return handleAuthenticatedJsonCloudProxy(
        request,
        env,
        corsHeaders,
        requestId,
        { ratePrefix: "tts", ipMax: 30, uidMax: 20, maxBodyBytes: 16 * 1024, serviceLabel: "Cloud TTS" },
        validateTtsPayload,
        async (validated, tokenInfo, projectId, clientSignal) => {
          const ttsResult = await synthesizeClinicalSpeech({
            text: validated.text,
            languageCode: validated.languageCode,
            speakingRate: validated.speakingRate,
            projectId: tokenInfo.projectId || projectId,
            accessToken: tokenInfo.token,
            signal: clientSignal,
          });
          if (!ttsResult.ok) {
            return { ok: false, status: ttsResult.status, error: "Cloud TTS Error", message: ttsResult.error };
          }
          return {
            ok: true,
            provider: "google-cloud-tts",
            body: {
              audioContent: ttsResult.audioContent,
              contentType: "audio/mpeg",
              languageCode: ttsResult.languageCode,
              provider: "google-cloud-tts",
              request_id: requestId,
            },
          };
        },
      );
    }

    if (url.pathname === "/api/environment/air-quality" && request.method === "POST") {
      return handleAuthenticatedJsonCloudProxy(
        request,
        env,
        corsHeaders,
        requestId,
        { ratePrefix: "env", ipMax: 30, uidMax: 20, maxBodyBytes: 4 * 1024, serviceLabel: "Air Quality" },
        validateLatLngPayload,
        async (validated, tokenInfo, projectId, clientSignal) => {
          const aqiRes = await fetchGoogleAirQuality({
            latitude: validated.latitude,
            longitude: validated.longitude,
            projectId: tokenInfo.projectId || projectId,
            accessToken: tokenInfo.token,
            signal: clientSignal,
          });
          if (!aqiRes.ok) {
            return { ok: false, status: aqiRes.status, error: "Air Quality Error", message: aqiRes.error };
          }
          return {
            ok: true,
            provider: "google-air-quality",
            body: {
              ...aqiRes.data,
              request_id: requestId,
            },
          };
        },
      );
    }

    // 2b-i. Clinical Audio Transcription Route (Vertex gemini-3.5-transcribe -> gemini-3.8-flash fallback)
    if (url.pathname === "/api/audio/transcribe" && request.method === "POST") {
      const audioStartMs = Date.now();
      return handleAuthenticatedJsonCloudProxy(
        request,
        env,
        corsHeaders,
        requestId,
        {
          ratePrefix: "audio-transcribe",
          ipMax: 20,
          uidMax: 15,
          maxBodyBytes: 12 * 1024 * 1024,
          serviceLabel: "Clinical Audio Transcription",
        },
        validateAudioTranscribePayload,
        async (validated, tokenInfo, resolvedProjectId, clientSignal) => {
          let transcribeRes = await transcribeAudioWithVertex({
            projectId: tokenInfo.projectId || resolvedProjectId,
            location: env.GCP_VERTEX_LOCATION || "global",
            accessToken: tokenInfo.token,
            payload: validated,
            signal: clientSignal,
          });
          let transcribeProvider: "vertex-ai" | "aws-bedrock-voxtral" = "vertex-ai";

          if (
            !transcribeRes.ok &&
            transcribeRes.status !== 400 &&
            transcribeRes.status !== 401 &&
            !clientSignal?.aborted &&
            env.BEDROCK_API_KEY?.trim()
          ) {
            const voxtralRes = await transcribeAudioWithBedrockVoxtral({
              apiKey: env.BEDROCK_API_KEY.trim(),
              region: env.BEDROCK_REGION || DEFAULT_BEDROCK_CONVERSE_REGION,
              payload: validated,
              signal: clientSignal,
            });
            if (voxtralRes.ok) {
              transcribeRes = voxtralRes;
              transcribeProvider = "aws-bedrock-voxtral";
            }
          }

          if (!transcribeRes.ok) {
            await emitZeroPhiAiTelemetry({
              requestId,
              route: "/api/audio/transcribe",
              feature: "audio_transcribe",
              provider: "vertex-ai",
              model: "gemini-3.5-transcribe",
              status: transcribeRes.status,
              startMs: audioStartMs,
              modelArmor: "off",
              outputGuard: "off",
            });
            return {
              ok: false,
              status: transcribeRes.status,
              error: "Audio Transcription Error",
              message: transcribeRes.error,
            };
          }
          await emitZeroPhiAiTelemetry({
            requestId,
            route: "/api/audio/transcribe",
            feature: "audio_transcribe",
            provider: transcribeProvider === "aws-bedrock-voxtral" ? "bedrock-mumbai" : "vertex-ai",
            model: transcribeRes.modelUsed,
            status: 200,
            startMs: audioStartMs,
            responsePayload: { usageMetadata: transcribeRes.usageMetadata },
            modelArmor: "off",
            outputGuard: "off",
          });
          return {
            ok: true,
            provider: transcribeProvider === "aws-bedrock-voxtral" ? "aws-bedrock-voxtral" : "vertex-audio-transcribe",
            body: {
              transcript: transcribeRes.transcript,
              modelUsed: transcribeRes.modelUsed,
              provider: transcribeProvider,
              usageMetadata: transcribeRes.usageMetadata,
              request_id: requestId,
            },
          };
        },
      );
    }

    // 2b-ii. Server-Side Indian Clinical PHI De-Identification (`asia-south1` / NIM GLiNER2 / Deterministic)
    if (url.pathname === "/api/clinical/deidentify" && request.method === "POST") {
      const verifiedClientIp = getVerifiedClientIp(request);
      const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `deid:ip:${verifiedClientIp}`, 60);
      if (!ipLimit.allowed) {
        return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
      }

      const authHeader = request.headers.get("Authorization") || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      if (!bearerToken) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: "Missing Authorization Bearer token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
      const verified = await verifyFirebaseIdToken(bearerToken, projectId);
      if (!verified.valid || !verified.uid) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: verified.error || "Invalid Firebase ID token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const userUid = verified.uid;
      const uidLimit = await enforceRateLimit(env.USER_RATE_LIMITER, `deid:uid:${userUid}`, 40);
      if (!uidLimit.allowed) {
        return rateLimitExceededResponse(uidLimit.retryAfterSec, corsHeaders, requestId);
      }

      const parsedDeid = await parseSafeJsonBody(request, 64 * 1024, false);
      if (!parsedDeid.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: parsedDeid.error, request_id: requestId }),
          { status: parsedDeid.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const validatedDeid = validateDeidPayload(parsedDeid.data);
      if (!validatedDeid.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: validatedDeid.error, request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const clientSignal: AbortSignal | undefined = request.signal ?? undefined;
      let gcpAccessToken: string | undefined;
      let gcpProjectId = projectId;
      if (validatedDeid.data.useCloudDeid && env.GCP_VERTEX_SA_JSON) {
        try {
          const tok = await getGcpAccessToken(env.GCP_VERTEX_SA_JSON);
          gcpAccessToken = tok.token;
          gcpProjectId = tok.projectId || projectId;
        } catch {
          // Deterministic + NIM scrubber remain active
        }
      }

      const result = await deidentifyClinicalText({
        text: validatedDeid.data.text,
        gcpProjectId,
        gcpLocation: env.HEALTHCARE_LOCATION || "asia-south1",
        gcpAccessToken,
        nimApiKey: env.NVIDIA_NIM_API_KEY,
        useCloudDeid: validatedDeid.data.useCloudDeid,
        signal: clientSignal,
      });

      return new Response(
        JSON.stringify({
          ...result,
          request_id: requestId,
        }),
        {
          status: 200,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
            "X-Request-Id": requestId,
          },
        },
      );
    }

    // 2b-iii. Clinical Ontology Normalization (Pre-De-ID -> Amazon Comprehend Medical SNOMED CT / ICD-10-CM / RxNorm)
    if (url.pathname === "/api/clinical/normalize-codes" && request.method === "POST") {
      const verifiedClientIp = getVerifiedClientIp(request);
      const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `norm-codes:ip:${verifiedClientIp}`, 60);
      if (!ipLimit.allowed) {
        return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
      }

      const authHeader = request.headers.get("Authorization") || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      if (!bearerToken) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: "Missing Authorization Bearer token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
      const verified = await verifyFirebaseIdToken(bearerToken, projectId);
      if (!verified.valid || !verified.uid) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: verified.error || "Invalid Firebase ID token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const userUid = verified.uid;
      const uidLimit = await enforceRateLimit(env.USER_RATE_LIMITER, `norm-codes:uid:${userUid}`, 40);
      if (!uidLimit.allowed) {
        return rateLimitExceededResponse(uidLimit.retryAfterSec, corsHeaders, requestId);
      }

      const parsedNorm = await parseSafeJsonBody(request, 16 * 1024, false);
      if (!parsedNorm.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: parsedNorm.error, request_id: requestId }),
          { status: parsedNorm.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const validatedNorm = validateNormalizeCodesPayload(parsedNorm.data);
      if (!validatedNorm.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: validatedNorm.error, request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      if (!env.AWS_COMPREHEND_ACCESS_KEY_ID || !env.AWS_COMPREHEND_SECRET_ACCESS_KEY) {
        return new Response(
          JSON.stringify({
            error: "Service Unavailable",
            message: "Amazon Comprehend Medical credentials are not configured on edge",
            request_id: requestId,
          }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const clientSignal: AbortSignal | undefined = request.signal ?? undefined;
      let gcpAccessToken: string | undefined;
      let gcpProjectId = projectId;
      if (env.GCP_VERTEX_SA_JSON) {
        try {
          const tok = await getGcpAccessToken(env.GCP_VERTEX_SA_JSON);
          gcpAccessToken = tok.token;
          gcpProjectId = tok.projectId || projectId;
        } catch {
          // Deterministic + NIM de-id still executes
        }
      }

      const normStartMs = Date.now();
      const normRes = await normalizeClinicalCodesWithComprehend({
        text: validatedNorm.data.text,
        systems: validatedNorm.data.systems,
        awsAccessKeyId: env.AWS_COMPREHEND_ACCESS_KEY_ID,
        awsSecretAccessKey: env.AWS_COMPREHEND_SECRET_ACCESS_KEY,
        region: env.AWS_COMPREHEND_REGION || DEFAULT_COMPREHEND_REGION,
        gcpProjectId,
        gcpLocation: env.HEALTHCARE_LOCATION || "asia-south1",
        gcpAccessToken,
        nimApiKey: env.NVIDIA_NIM_API_KEY,
        signal: clientSignal,
      });

      if (!normRes.ok) {
        await emitZeroPhiAiTelemetry({
          requestId,
          route: "/api/clinical/normalize-codes",
          feature: "clinical_ontologies",
          provider: "aws-comprehend-medical",
          model: validatedNorm.data.systems.join(","),
          status: normRes.status,
          startMs: normStartMs,
          uid: userUid,
          modelArmor: "off",
          outputGuard: "off",
        });
        return new Response(
          JSON.stringify({ error: "Ontology Normalization Error", message: normRes.error, request_id: requestId }),
          { status: normRes.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      await emitZeroPhiAiTelemetry({
        requestId,
        route: "/api/clinical/normalize-codes",
        feature: "clinical_ontologies",
        provider: "aws-comprehend-medical",
        model: validatedNorm.data.systems.join(","),
        status: 200,
        startMs: normStartMs,
        uid: userUid,
        modelArmor: "off",
        outputGuard: "off",
      });

      return new Response(
        JSON.stringify({
          ...normRes.data,
          request_id: requestId,
        }),
        {
          status: 200,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
            "X-Request-Id": requestId,
            "X-AI-Provider": "aws-comprehend-medical",
          },
        },
      );
    }

    // 2b-iv. Google HAI-DEF MedGemma 2 Scale-to-Zero Cloud Run L4 GPU Route (Feature-Flagged)
    if (url.pathname === "/api/ai/medgemma" && request.method === "POST") {
      const verifiedClientIp = getVerifiedClientIp(request);
      const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `medgemma:ip:${verifiedClientIp}`, 30);
      if (!ipLimit.allowed) {
        return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
      }
      const authHeader = request.headers.get("Authorization") || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      if (!bearerToken) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: "Missing Authorization Bearer token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
      const verified = await verifyFirebaseIdToken(bearerToken, projectId);
      if (!verified.valid || !verified.uid) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: verified.error || "Invalid Firebase ID token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const userUid = verified.uid;
      const uidLimit = await enforceRateLimit(env.USER_RATE_LIMITER, `medgemma:uid:${userUid}`, 20);
      if (!uidLimit.allowed) {
        return rateLimitExceededResponse(uidLimit.retryAfterSec, corsHeaders, requestId);
      }

      const serviceUrl = validatePrivateCloudRunUrl(env.MEDGEMMA_CLOUDRUN_URL);
      if (env.MEDGEMMA_ENABLED !== "true" || !serviceUrl || !env.GCP_VERTEX_SA_JSON) {
        return new Response(
          JSON.stringify({
            error: "Service Unavailable",
            code: "MEDGEMMA_NOT_ENABLED",
            message: "MedGemma 2 scale-to-zero Cloud Run GPU service is not enabled on edge.",
            request_id: requestId,
          }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const parsed = await parseSafeJsonBody(request, 10 * 1024 * 1024, false);
      if (!parsed.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: parsed.error, request_id: requestId }),
          { status: parsed.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const validated = validateMedGemmaPayload(parsed.data);
      if (!validated.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: validated.error, request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const clientSignal: AbortSignal | undefined = request.signal ?? undefined;
      const mgStartMs = Date.now();
      const armorText = extractOpenAiMessagesTextForScreening(validated.data.messages);
      const mgArmor = await screenTextWithEdgeModelArmor({
        text: armorText,
        env,
        projectId,
        requestId,
        corsHeaders,
        signal: clientSignal,
      });
      if (mgArmor.blocked) {
        await emitZeroPhiAiTelemetry({
          requestId,
          route: "/api/ai/medgemma",
          feature: validated.data.mode,
          provider: "model-armor",
          model: "medgemma-2",
          status: 400,
          startMs: mgStartMs,
          uid: userUid,
          modelArmor: "blocked",
          outputGuard: "off",
        });
        return mgArmor.response;
      }

      const oidcToken = await getGcpIdentityToken(env.GCP_VERTEX_SA_JSON, serviceUrl);
      const mgFeature = resolveFeature(request.headers.get("X-Aegis-Feature"), parsed.data);
      const applyGuard = mgFeature === LOUNGE_FEATURE || validated.data.mode === "chat";

      const result = await invokeCloudRunMedGemma({
        serviceUrl,
        oidcToken,
        payload: validated.data,
        applyDosingGuard: applyGuard,
        signal: clientSignal,
      });
      if (!result.ok) {
        await emitZeroPhiAiTelemetry({
          requestId,
          route: "/api/ai/medgemma",
          feature: validated.data.mode,
          provider: "cloudrun-medgemma",
          model: "medgemma-2",
          status: result.status,
          startMs: mgStartMs,
          uid: userUid,
          modelArmor: mgArmor.status,
          outputGuard: "off",
        });
        return new Response(
          JSON.stringify({ error: "MedGemma Inference Error", message: result.error, request_id: requestId }),
          { status: result.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      await emitZeroPhiAiTelemetry({
        requestId,
        route: "/api/ai/medgemma",
        feature: validated.data.mode,
        provider: "cloudrun-medgemma",
        model: String(result.data.model || "medgemma-2"),
        status: 200,
        startMs: mgStartMs,
        responsePayload: result.data,
        uid: userUid,
        modelArmor: mgArmor.status,
        outputGuard: result.outputGuard,
      });

      return new Response(
        JSON.stringify({ ...result.data, request_id: requestId }),
        {
          status: 200,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
            "X-Request-Id": requestId,
            "X-AI-Provider": "cloudrun-medgemma",
            "X-Model-Armor": mgArmor.status,
            "X-Aegis-Output-Guard": result.outputGuard,
          },
        },
      );
    }

    // 2b-iv-b. Google HAI-DEF TxGemma 9B Scale-to-Zero Cloud Run L4 GPU Route (Pharmacology & ADME)
    if (url.pathname === "/api/ai/txgemma" && request.method === "POST") {
      const verifiedClientIp = getVerifiedClientIp(request);
      const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `txgemma:ip:${verifiedClientIp}`, 30);
      if (!ipLimit.allowed) {
        return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
      }
      const authHeader = request.headers.get("Authorization") || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      if (!bearerToken) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: "Missing Authorization Bearer token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
      const verified = await verifyFirebaseIdToken(bearerToken, projectId);
      if (!verified.valid || !verified.uid) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: verified.error || "Invalid Firebase ID token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const userUid = verified.uid;
      const uidLimit = await enforceRateLimit(env.USER_RATE_LIMITER, `txgemma:uid:${userUid}`, 20);
      if (!uidLimit.allowed) {
        return rateLimitExceededResponse(uidLimit.retryAfterSec, corsHeaders, requestId);
      }

      const serviceUrl = validatePrivateCloudRunUrl(env.TXGEMMA_CLOUDRUN_URL);
      if (env.TXGEMMA_ENABLED !== "true" || !serviceUrl || !env.GCP_VERTEX_SA_JSON) {
        return new Response(
          JSON.stringify({
            error: "Service Unavailable",
            code: "TXGEMMA_NOT_ENABLED",
            message: "TxGemma 9B scale-to-zero Cloud Run GPU service is not enabled on edge.",
            request_id: requestId,
          }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const parsed = await parseSafeJsonBody(request, 256 * 1024, false);
      if (!parsed.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: parsed.error, request_id: requestId }),
          { status: parsed.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const validated = validateTxGemmaPayload(parsed.data);
      if (!validated.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: validated.error, request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const clientSignal: AbortSignal | undefined = request.signal ?? undefined;
      const txStartMs = Date.now();
      const armorText = [
        ...validated.data.medications.map((m) => `${m.name} ${m.dose || ""} ${m.frequency || ""}`.trim()),
        validated.data.question || "",
      ]
        .filter(Boolean)
        .join("\n");

      const txArmor = await screenTextWithEdgeModelArmor({
        text: armorText,
        env,
        projectId,
        requestId,
        corsHeaders,
        signal: clientSignal,
      });
      if (txArmor.blocked) {
        await emitZeroPhiAiTelemetry({
          requestId,
          route: "/api/ai/txgemma",
          feature: validated.data.mode,
          provider: "model-armor",
          model: "txgemma-9b-chat",
          status: 400,
          startMs: txStartMs,
          uid: userUid,
          modelArmor: "blocked",
          outputGuard: "off",
        });
        return txArmor.response;
      }

      const oidcToken = await getGcpIdentityToken(env.GCP_VERTEX_SA_JSON, serviceUrl);
      const result = await invokeCloudRunTxGemma({
        serviceUrl,
        oidcToken,
        payload: validated.data,
        applyDosingGuard: true,
        signal: clientSignal,
      });

      if (!result.ok) {
        await emitZeroPhiAiTelemetry({
          requestId,
          route: "/api/ai/txgemma",
          feature: validated.data.mode,
          provider: "cloudrun-txgemma",
          model: "txgemma-9b-chat",
          status: result.status,
          startMs: txStartMs,
          uid: userUid,
          modelArmor: txArmor.status,
          outputGuard: "off",
        });
        return new Response(
          JSON.stringify({ error: "TxGemma Inference Error", message: result.error, request_id: requestId }),
          { status: result.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      await emitZeroPhiAiTelemetry({
        requestId,
        route: "/api/ai/txgemma",
        feature: validated.data.mode,
        provider: "cloudrun-txgemma",
        model: String(result.data.model || "google/txgemma-9b-chat"),
        status: 200,
        startMs: txStartMs,
        responsePayload: result.data,
        uid: userUid,
        modelArmor: txArmor.status,
        outputGuard: result.outputGuard,
      });

      return new Response(
        JSON.stringify({ ...result.data, request_id: requestId }),
        {
          status: 200,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
            "X-Request-Id": requestId,
            "X-AI-Provider": "cloudrun-txgemma",
            "X-Model-Armor": txArmor.status,
            "X-Aegis-Output-Guard": result.outputGuard,
          },
        },
      );
    }

    // 2b-v. Google HAI-DEF MedSigLIP-448 & HeAR Scale-to-Zero L4 GPU Routes (Feature-Flagged)
    if (
      (url.pathname === "/api/ai/med-image-triage" || url.pathname === "/api/ai/respiratory-screen") &&
      request.method === "POST"
    ) {
      const isImageRoute = url.pathname === "/api/ai/med-image-triage";
      const verifiedClientIp = getVerifiedClientIp(request);
      const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `medenc:ip:${verifiedClientIp}`, 30);
      if (!ipLimit.allowed) {
        return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
      }
      const authHeader = request.headers.get("Authorization") || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      if (!bearerToken) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: "Missing Authorization Bearer token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
      const verified = await verifyFirebaseIdToken(bearerToken, projectId);
      if (!verified.valid || !verified.uid) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: verified.error || "Invalid Firebase ID token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const userUid = verified.uid;
      const uidLimit = await enforceRateLimit(env.USER_RATE_LIMITER, `medenc:uid:${userUid}`, 20);
      if (!uidLimit.allowed) {
        return rateLimitExceededResponse(uidLimit.retryAfterSec, corsHeaders, requestId);
      }

      const serviceUrl = validatePrivateCloudRunUrl(env.MED_ENCODERS_CLOUDRUN_URL);
      if (env.MED_ENCODERS_ENABLED !== "true" || !serviceUrl || !env.GCP_VERTEX_SA_JSON) {
        return new Response(
          JSON.stringify({
            error: "Service Unavailable",
            code: "MED_ENCODERS_NOT_ENABLED",
            message: "MedSigLIP / HeAR scale-to-zero Cloud Run GPU service is not enabled on edge.",
            request_id: requestId,
          }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const parsed = await parseSafeJsonBody(request, 10 * 1024 * 1024, false);
      if (!parsed.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: parsed.error, request_id: requestId }),
          { status: parsed.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      let upstreamPath = "";
      let upstreamBody: Record<string, unknown>;
      if (isImageRoute) {
        const val = validateMedSigLipPayload(parsed.data);
        if (!val.ok) {
          return new Response(
            JSON.stringify({ error: "Bad Request", message: val.error, request_id: requestId }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
        upstreamPath = "/v1/medsiglip/triage";
        upstreamBody = {
          image_base64: val.data.imageBase64,
          ...(val.data.baselineImageBase64 ? { baseline_image_base64: val.data.baselineImageBase64 } : {}),
          modality: val.data.modality,
          ...(val.data.candidateLabels ? { candidate_labels: val.data.candidateLabels } : {}),
        };
      } else {
        const val = validateHearPayload(parsed.data);
        if (!val.ok) {
          return new Response(
            JSON.stringify({ error: "Bad Request", message: val.error, request_id: requestId }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
        upstreamPath = "/v1/hear/screen";
        upstreamBody = {
          audio_base64: val.data.audioBase64,
          mime_type: val.data.mimeType,
          ...(val.data.aqiIndex !== undefined ? { aqi_index: val.data.aqiIndex } : {}),
        };
      }

      const startMs = Date.now();
      const oidcToken = await getGcpIdentityToken(env.GCP_VERTEX_SA_JSON, serviceUrl);
      const upstreamRes = await fetch(`${serviceUrl}${upstreamPath}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${oidcToken}`,
        },
        body: JSON.stringify(upstreamBody),
        signal: request.signal ?? undefined,
      });

      const modelLabel = isImageRoute ? "google/medsiglip-448" : "google/hear";
      if (!upstreamRes.ok) {
        const errText = await upstreamRes.text().catch(() => "");
        await emitZeroPhiAiTelemetry({
          requestId,
          route: url.pathname,
          feature: isImageRoute ? "med_image_triage" : "respiratory_screen",
          provider: "cloudrun-med-encoders",
          model: modelLabel,
          status: upstreamRes.status,
          startMs,
          uid: userUid,
          modelArmor: "off",
          outputGuard: "off",
        });
        return new Response(
          JSON.stringify({
            error: "HAI-DEF Encoder Error",
            message: errText.slice(0, 240) || `Upstream returned HTTP ${upstreamRes.status}`,
            request_id: requestId,
          }),
          { status: upstreamRes.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const upstreamJson = (await upstreamRes.json()) as Record<string, unknown>;
      await emitZeroPhiAiTelemetry({
        requestId,
        route: url.pathname,
        feature: isImageRoute ? "med_image_triage" : "respiratory_screen",
        provider: "cloudrun-med-encoders",
        model: modelLabel,
        status: 200,
        startMs,
        uid: userUid,
        modelArmor: "off",
        outputGuard: "off",
      });

      return new Response(JSON.stringify({ ...upstreamJson, request_id: requestId }), {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          "X-Request-Id": requestId,
          "X-AI-Provider": "cloudrun-med-encoders",
        },
      });
    }

    // 2c. Standalone Turnstile Token Verification
    if (url.pathname === "/api/turnstile/verify" && request.method === "POST") {
      const clientIp = getVerifiedClientIp(request);
      const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `turnstile:ip:${clientIp}`, 30);
      if (!ipLimit.allowed) {
        return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
      }

      if (!env.TURNSTILE_SECRET) {
        return new Response(
          JSON.stringify({ error: "Configuration Error", message: "TURNSTILE_SECRET is not configured on edge", request_id: requestId }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const parsedTurnstile = await parseSafeJsonBody(request, 8 * 1024, true);
      if (!parsedTurnstile.ok) {
        return new Response(
          JSON.stringify({ success: false, error: parsedTurnstile.error, request_id: requestId }),
          { status: parsedTurnstile.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const payload = parsedTurnstile.data;
      if (payload.token !== undefined && (typeof payload.token !== "string" || payload.token.length > 2048)) {
        return new Response(
          JSON.stringify({ success: false, error: "Invalid Turnstile token field", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const token = (typeof payload.token === "string" ? payload.token : "") || request.headers.get("X-Turnstile-Token") || "";
      const remoteIp = clientIp !== "unknown" ? clientIp : undefined;

      const verifyResult = await verifyTurnstileToken(token, env.TURNSTILE_SECRET, remoteIp);
      if (!verifyResult.valid) {
        return new Response(
          JSON.stringify({ success: false, error: verifyResult.error, request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({ success: true, details: verifyResult.result, request_id: requestId }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 3. AI Generation & SSE Streaming Route
    if ((url.pathname === "/api/ai/generate" || url.pathname === "/api/ai/stream") && request.method === "POST") {
      const verifiedClientIp = getVerifiedClientIp(request);
      const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `ai:ip:${verifiedClientIp}`, 60);
      if (!ipLimit.allowed) {
        return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
      }

      const authHeader = request.headers.get("Authorization") || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

      if (!bearerToken) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: "Missing Authorization Bearer token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
      let authenticated = false;
      let authMethod = "none";
      let userUid: string | undefined;

      // Firebase ID Token (JWT RS256) is the ONLY accepted credential.
      if (bearerToken.includes(".")) {
        const verifyResult = await verifyFirebaseIdToken(bearerToken, projectId);
        if (verifyResult.valid) {
          authenticated = true;
          authMethod = "firebase_jwt";
          userUid = verifyResult.uid;
        } else {
          console.warn(`[Auth] JWT verification failed for request ${requestId}:`, verifyResult.error);
        }
      }

      if (!authenticated) {
        return new Response(
          JSON.stringify({
            error: "Unauthorized",
            message: "Invalid or expired credentials. Please provide a verified Firebase ID token.",
            request_id: requestId,
          }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      if (userUid) {
        const userLimit = await enforceRateLimit(env.USER_RATE_LIMITER, `ai:uid:${userUid}`, 40);
        if (!userLimit.allowed) {
          return rateLimitExceededResponse(userLimit.retryAfterSec, corsHeaders, requestId);
        }
      }

      // 3a. Turnstile Bot Verification (Additive Bot Defense)
      const turnstileToken =
        request.headers.get("X-Turnstile-Token") ||
        request.headers.get("cf-turnstile-response") ||
        "";
      const clientIp = verifiedClientIp !== "unknown" ? verifiedClientIp : undefined;
      let turnstileVerified = false;

      if (env.TURNSTILE_SECRET) {
        if (turnstileToken) {
          const turnstileResult = await verifyTurnstileToken(
            turnstileToken,
            env.TURNSTILE_SECRET,
            clientIp,
          );
          if (!turnstileResult.valid) {
            return new Response(
              JSON.stringify({
                error: "Forbidden",
                message: `Turnstile bot verification failed: ${turnstileResult.error}`,
                request_id: requestId,
              }),
              { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
            );
          }
          turnstileVerified = true;
        } else if (env.TURNSTILE_ENFORCE === "true") {
          return new Response(
            JSON.stringify({
              error: "Forbidden",
              message: "Missing Turnstile verification token",
              request_id: requestId,
            }),
            { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
      }

      // Read & validate client payload (prototype-pollution guard + field schema)
      const parsedGenerate = await parseSafeJsonBody(request, 6 * 1024 * 1024);
      if (!parsedGenerate.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: parsedGenerate.error, request_id: requestId }),
          { status: parsedGenerate.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const body = parsedGenerate.data;

      if (body.model !== undefined && (typeof body.model !== "string" || !/^[a-zA-Z0-9._-]{1,100}$/.test(body.model))) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Invalid model identifier", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (body.contents !== undefined && !Array.isArray(body.contents) && typeof body.contents !== "string") {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Invalid contents payload", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (body.generationConfig !== undefined && !isPlainObject(body.generationConfig)) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Invalid generationConfig object", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (body.systemInstruction !== undefined && !isPlainObject(body.systemInstruction) && typeof body.systemInstruction !== "string") {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Invalid systemInstruction", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (body.safetySettings !== undefined && !Array.isArray(body.safetySettings)) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Invalid safetySettings array", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (body.stream !== undefined && typeof body.stream !== "boolean") {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Invalid stream boolean flag", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const isStreamRequest = url.pathname === "/api/ai/stream" || body.stream === true;

      const toolsCheck = validateGeminiTools(body.tools);
      if (!toolsCheck.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: toolsCheck.error, request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const feature = resolveFeature(request.headers.get("X-Aegis-Feature"), body);
      const isLounge = feature === LOUNGE_FEATURE;

      const model = typeof body.model === "string" && body.model ? body.model : "gemini-4-hydrogen";
      const apiKey = env.GEMINI_API_KEY;
      const hasVertexCreds = Boolean(env.GCP_VERTEX_SA_JSON);

      if (!hasVertexCreds && !apiKey) {
        return new Response(
          JSON.stringify({ error: "Server Configuration Error", message: "No Gemini or Vertex AI credentials configured on edge", request_id: requestId }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const accountId = env.CLOUDFLARE_ACCOUNT_ID || "ca163e8753d019d7dfa1937535d7ea57";
      const gatewayId = env.CF_AI_GATEWAY_ID || "aegishealthai";
      const resolvedVertexModel = resolveVertexModel(model);
      const vertexModelSpec = getAllowedVertexModel(resolvedVertexModel);
      if (!vertexModelSpec) {
        return new Response(
          JSON.stringify({
            error: "Bad Request",
            code: "MODEL_NOT_ALLOWED",
            message: `Vertex model '${model}' is not in the approved Aegis clinical allowlist.`,
            request_id: requestId,
          }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const effectiveGenerationConfig = normalizeGeminiGenerationConfig(
        body.generationConfig,
        resolvedVertexModel,
        isLounge,
        vertexModelSpec.maxTokens,
      );

      // Propagate client disconnect / Stop to the upstream call so we
      // stop spending tokens on a reply nobody will read.
      const clientSignal: AbortSignal | undefined = request.signal ?? undefined;
      const clientClosedResponse = () =>
        new Response(
          JSON.stringify({ error: "Client Closed Request", code: "CLIENT_ABORTED", request_id: requestId }),
          { status: 499, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );

      const aiStartMs = Date.now();
      let modelArmorStatus: "pass" | "blocked" | "skipped" | "off" = "off";
      let upstreamResponse: Response | undefined;
      let usedGateway = true;
      let providerUsed: "vertex-ai" | "google-ai-studio" = "google-ai-studio";

      let gcpTokenInfo: { token: string; projectId?: string } | undefined;
      if (env.GCP_VERTEX_SA_JSON) {
        try {
          gcpTokenInfo = await getGcpAccessToken(env.GCP_VERTEX_SA_JSON);
        } catch (tokenErr) {
          if (clientSignal?.aborted) return clientClosedResponse();
          console.warn("[GCPAuth] Failed to mint access token:", tokenErr);
          if (!apiKey) {
            return new Response(
              JSON.stringify({ error: "Bad Gateway", message: "Vertex AI credentials failed and GEMINI_API_KEY fallback is unset", request_id: requestId }),
              { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
            );
          }
        }
      }

      // Optional Google Cloud Model Armor firewall (PI/jailbreak screening; fail-open on 5xx/timeout)
      if (gcpTokenInfo && env.MODEL_ARMOR_TEMPLATE_ID) {
        const promptTextForArmor = extractPromptTextForScreening(body.contents);
        if (promptTextForArmor) {
          const armorProjectId = gcpTokenInfo.projectId || projectId;
          const armorLocation = env.MODEL_ARMOR_LOCATION || "asia-south1";
          const armorRes = await screenPromptWithModelArmor({
            text: promptTextForArmor,
            projectId: armorProjectId,
            location: armorLocation,
            templateId: env.MODEL_ARMOR_TEMPLATE_ID,
            accessToken: gcpTokenInfo.token,
            signal: clientSignal,
          });
          if (clientSignal?.aborted) return clientClosedResponse();
          if (armorRes.blocked) {
            modelArmorStatus = "blocked";
            await emitZeroPhiAiTelemetry({
              requestId,
              route: "/api/ai/generate",
              feature,
              provider: "model-armor",
              model: resolvedVertexModel,
              status: 400,
              startMs: aiStartMs,
              uid: userUid,
              modelArmor: "blocked",
              outputGuard: "off",
            });
            console.warn(`[ModelArmor] Blocked request ${requestId} (${armorRes.reason || "policy"})`);
            return new Response(
              JSON.stringify({
                error: "Prompt Rejected by Security Policy",
                message: "Your request triggered prompt-injection or unsafe-link screening.",
                code: "MODEL_ARMOR_BLOCKED",
                request_id: requestId,
              }),
              {
                status: 400,
                headers: {
                  ...corsHeaders,
                  "Content-Type": "application/json",
                  "X-Request-Id": requestId,
                  "X-Model-Armor": "blocked",
                },
              },
            );
          }
          modelArmorStatus = armorRes.skipped ? "skipped" : "pass";
        } else {
          modelArmorStatus = "skipped";
        }
      }

      // Primary: Vertex AI via Cloudflare AI Gateway (draws from GCP Startup credits & enterprise privacy)
      if (gcpTokenInfo) {
        try {
          const tokenInfo = gcpTokenInfo;
          const vertexProjectId = tokenInfo.projectId || projectId;
          const vertexLocation = env.GCP_VERTEX_LOCATION || "global";
          const vertexModel = resolvedVertexModel;

          const cachedCheck = validateCachedContentResource(body.cachedContent, vertexProjectId);
          if (!cachedCheck.ok) {
            return new Response(
              JSON.stringify({ error: "Bad Request", message: cachedCheck.error, request_id: requestId }),
              { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
            );
          }

          const vertexPayload = JSON.stringify({
            contents: normalizeVertexContents(body.contents),
            generationConfig: effectiveGenerationConfig,
            systemInstruction: normalizeVertexSystemInstruction(body.systemInstruction),
            safetySettings: body.safetySettings,
            ...(toolsCheck.tools ? { tools: toolsCheck.tools } : {}),
            ...(cachedCheck.cachedContent ? { cachedContent: cachedCheck.cachedContent } : {}),
          });

          const vertexGatewayHeaders: Record<string, string> = {
            "Content-Type": "application/json",
            "User-Agent": "AegisHealthAI-Edge/2.0",
            "Authorization": `Bearer ${tokenInfo.token}`,
            // Privacy: never cache clinical requests/responses (PHI) or store bodies in AI Gateway logs.
            "cf-aig-collect-log-payload": "false",
            "cf-aig-skip-cache": "true",
          };
          if (env.CF_AIG_TOKEN) {
            vertexGatewayHeaders["cf-aig-authorization"] = `Bearer ${env.CF_AIG_TOKEN}`;
          }
          const directVertexHeaders: Record<string, string> = {
            "Content-Type": "application/json",
            "User-Agent": "AegisHealthAI-Edge/2.0",
            "Authorization": `Bearer ${tokenInfo.token}`,
          };

          const vertexMethodSuffix = isStreamRequest ? ":streamGenerateContent?alt=sse" : ":generateContent";
          const callVertexModel = (targetVertexModel: string) => {
            const gwUrl =
              `https://gateway.ai.cloudflare.com/v1/${accountId}/${gatewayId}/google-vertex-ai/v1/projects/${encodeURIComponent(vertexProjectId)}/locations/${encodeURIComponent(vertexLocation)}/publishers/google/models/${encodeURIComponent(targetVertexModel)}${vertexMethodSuffix}`;
            const directUrl =
              `https://aiplatform.googleapis.com/v1/projects/${encodeURIComponent(vertexProjectId)}/locations/${encodeURIComponent(vertexLocation)}/publishers/google/models/${encodeURIComponent(targetVertexModel)}${vertexMethodSuffix}`;
            return fetchWithGatewayFailover(
              gwUrl,
              vertexGatewayHeaders,
              directUrl,
              directVertexHeaders,
              vertexPayload,
              clientSignal,
              `VertexAI(${targetVertexModel})`,
            );
          };

          let vertexAttempt = await callVertexModel(vertexModel);

          // If gemini-4-carbon / gemini-4-neon returns 403 on this billing account, degrade cleanly to verified gemini-4-argon on Vertex AI.
          if (
            vertexAttempt.response.status === 403 &&
            (vertexModel === "gemini-4-carbon" || vertexModel === "gemini-4-neon") &&
            !clientSignal?.aborted
          ) {
            console.warn(`[VertexAI] ${vertexModel} returned 403 (tier eligibility), degrading cleanly to gemini-4-argon`);
            vertexAttempt = await callVertexModel("gemini-4-argon");
          }

          const shouldFallbackToAiStudio =
            Boolean(apiKey) &&
            !clientSignal?.aborted &&
            (vertexAttempt.response.status === 404 ||
              vertexAttempt.response.status === 403 ||
              vertexAttempt.response.status >= 500);

          if (shouldFallbackToAiStudio) {
            console.warn(`[VertexAI] Returned HTTP ${vertexAttempt.response.status}, falling back to Google AI Studio`);
          } else {
            upstreamResponse = vertexAttempt.response;
            usedGateway = vertexAttempt.usedGateway;
            providerUsed = "vertex-ai";
          }
        } catch (vertexErr) {
          if (clientSignal?.aborted) return clientClosedResponse();
          console.warn("[VertexAI] Exception invoking Vertex AI, checking Google AI Studio fallback:", vertexErr);
          if (!apiKey) {
            return new Response(
              JSON.stringify({ error: "Bad Gateway", message: "Vertex AI request failed and GEMINI_API_KEY fallback is unset", request_id: requestId }),
              { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
            );
          }
        }
      }

      // Secondary / Fallback: Google AI Studio via Cloudflare AI Gateway -> Direct Google AI Studio
      if (!upstreamResponse) {
        if (!apiKey) {
          return new Response(
            JSON.stringify({ error: "Server Configuration Error", message: "GEMINI_API_KEY is unset on edge", request_id: requestId }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }

        const studioMethodSuffix = isStreamRequest ? ":streamGenerateContent?alt=sse" : ":generateContent";
        const gatewayUrl = `https://gateway.ai.cloudflare.com/v1/${accountId}/${gatewayId}/google-ai-studio/v1beta/models/${encodeURIComponent(model)}${studioMethodSuffix}`;
        const directGoogleUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}${studioMethodSuffix}`;

        const payload = JSON.stringify({
          contents: body.contents,
          generationConfig: effectiveGenerationConfig,
          systemInstruction: body.systemInstruction,
          safetySettings: body.safetySettings,
          ...(toolsCheck.tools ? { tools: toolsCheck.tools } : {}),
        });

        const gatewayHeaders: Record<string, string> = {
          "Content-Type": "application/json",
          "User-Agent": "AegisHealthAI-Edge/2.0",
          "x-goog-api-key": apiKey,
          // Privacy: never cache clinical requests/responses (PHI) or store bodies in AI Gateway logs.
          "cf-aig-collect-log-payload": "false",
          "cf-aig-skip-cache": "true",
        };
        if (env.CF_AIG_TOKEN) {
          gatewayHeaders["cf-aig-authorization"] = `Bearer ${env.CF_AIG_TOKEN}`;
        }
        const directHeaders: Record<string, string> = {
          "Content-Type": "application/json",
          "User-Agent": "AegisHealthAI-Edge/2.0",
          "x-goog-api-key": apiKey,
        };

        try {
          const studioAttempt = await fetchWithGatewayFailover(
            gatewayUrl,
            gatewayHeaders,
            directGoogleUrl,
            directHeaders,
            payload,
            clientSignal,
            "GoogleAIStudio",
          );
          upstreamResponse = studioAttempt.response;
          usedGateway = studioAttempt.usedGateway;
          providerUsed = "google-ai-studio";
        } catch (directErr) {
          if (clientSignal?.aborted) return clientClosedResponse();
          throw directErr;
        }
      }

      // True Token-by-Token SSE Streaming with sentence-buffered Specialist Lounge dosing guard
      const upstreamContentType = (upstreamResponse.headers.get("content-type") || "").toLowerCase();
      if (isStreamRequest && upstreamResponse.ok && upstreamResponse.body && upstreamContentType.includes("text/event-stream")) {
        const aigCacheStatus = upstreamResponse.headers.get("cf-aig-cache-status") || "BYPASS";
        const guardedStream = createGuardedVertexSseStream(upstreamResponse.body, {
          applyLoungeGuard: isLounge,
          requestContents: body.contents,
          onComplete: async (summary) => {
            await emitZeroPhiAiTelemetry({
              requestId,
              route: url.pathname,
              feature,
              provider: providerUsed,
              model: resolvedVertexModel,
              status: 200,
              startMs: aiStartMs,
              responsePayload: {
                usageMetadata: {
                  promptTokenCount: summary.promptTokens,
                  candidatesTokenCount: summary.outputTokens,
                  cachedContentTokenCount: summary.cachedTokens,
                },
              },
              uid: userUid,
              modelArmor: modelArmorStatus,
              outputGuard: summary.outputGuard,
            });
          },
        });

        return new Response(guardedStream, {
          status: 200,
          headers: {
            ...corsHeaders,
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Auth-Method": authMethod,
            "X-Request-Id": requestId,
            "X-AI-Provider": providerUsed,
            "X-AI-Gateway": usedGateway ? gatewayId : "direct-fallback",
            "X-AI-Cache-Status": aigCacheStatus,
            "X-Turnstile-Status": turnstileVerified ? "verified" : (env.TURNSTILE_SECRET ? "unverified" : "disabled"),
            "X-Aegis-Stream": "sse",
            "X-Aegis-Output-Guard": isLounge ? "stream-sentence-guarded" : "off",
            "X-Model-Armor": modelArmorStatus,
          },
        });
      }

      let upstreamData = await upstreamResponse.json() as any;

      // Catch Google geographical location restrictions (e.g. India Anycast routing to unsupported region)
      const errorMsg = String(upstreamData?.error?.message || "");
      if (errorMsg.includes("User location is not supported") || upstreamResponse.status === 403 && errorMsg.includes("location")) {
        return new Response(
          JSON.stringify({
            error: "Location restriction encountered",
            message: "Google AI endpoint reported geographical restriction. Retry in progress.",
            code: "LOCATION_UNSUPPORTED",
            request_id: requestId,
          }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": "1" } },
        );
      }

      const aigCacheStatus = upstreamResponse.headers.get("cf-aig-cache-status") || "BYPASS";

      // Lounge-only output guard: replace patient-directed dosing with a fixed safe reply.
      let outputGuard: "pass" | "replaced" | "off" = "off";
      if (isLounge && upstreamResponse.ok) {
        const guarded = applyLoungeOutputGuard(upstreamData, body.contents);
        upstreamData = guarded.payload;
        outputGuard = guarded.replaced ? "replaced" : "pass";
        if (guarded.replaced) {
          // Category only — never log model or user text (PHI).
          console.warn(`[OutputGuard] Lounge reply replaced (${guarded.reason}) for request ${requestId}`);
        }
      }

      await emitZeroPhiAiTelemetry({
        requestId,
        route: "/api/ai/generate",
        feature,
        provider: providerUsed,
        model: resolvedVertexModel,
        status: upstreamResponse.status,
        startMs: aiStartMs,
        responsePayload: upstreamData,
        uid: userUid,
        modelArmor: modelArmorStatus,
        outputGuard,
      });

      return new Response(JSON.stringify(upstreamData), {
        status: upstreamResponse.status,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
          "X-Auth-Method": authMethod,
          "X-Request-Id": requestId,
          "X-AI-Provider": providerUsed,
          "X-AI-Gateway": usedGateway ? gatewayId : "direct-fallback",
          "X-AI-Cache-Status": aigCacheStatus,
          "X-Turnstile-Status": turnstileVerified ? "verified" : (env.TURNSTILE_SECRET ? "unverified" : "disabled"),
          "X-Aegis-Output-Guard": outputGuard,
          "X-Model-Armor": modelArmorStatus,
        },
      });
    }

    // 3b. Vertex AI Search / Discovery Engine Clinical Protocol Search Route
    if (url.pathname === "/api/ai/clinical-search" && request.method === "POST") {
      const verifiedClientIp = getVerifiedClientIp(request);
      const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `clinical-search:ip:${verifiedClientIp}`, 60);
      if (!ipLimit.allowed) {
        return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
      }

      const authHeader = request.headers.get("Authorization") || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      if (!bearerToken) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: "Missing Authorization Bearer token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
      let authenticated = false;
      let userUid: string | undefined;

      if (bearerToken.includes(".")) {
        const verifyResult = await verifyFirebaseIdToken(bearerToken, projectId);
        if (verifyResult.valid) {
          authenticated = true;
          userUid = verifyResult.uid;
        } else {
          console.warn(`[Auth] JWT verification failed for clinical search ${requestId}:`, verifyResult.error);
        }
      }

      if (!authenticated) {
        return new Response(
          JSON.stringify({
            error: "Unauthorized",
            message: "Invalid or expired credentials. Please provide a verified Firebase ID token.",
            request_id: requestId,
          }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      if (userUid) {
        const userLimit = await enforceRateLimit(env.USER_RATE_LIMITER, `clinical-search:uid:${userUid}`, 40);
        if (!userLimit.allowed) {
          return rateLimitExceededResponse(userLimit.retryAfterSec, corsHeaders, requestId);
        }
      }

      const parsedSearch = await parseSafeJsonBody(request, 16 * 1024);
      if (!parsedSearch.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: parsedSearch.error, request_id: requestId }),
          { status: parsedSearch.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const body = parsedSearch.data;

      if (typeof body.query !== "string") {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "query must be a non-empty string", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const trimmedQuery = body.query.trim();
      if (trimmedQuery.length === 0 || trimmedQuery.length > 300) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "query length must be between 1 and 300 characters", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      let pageSize = 5;
      if (body.pageSize !== undefined) {
        if (typeof body.pageSize !== "number" || !Number.isFinite(body.pageSize)) {
          return new Response(
            JSON.stringify({ error: "Bad Request", message: "Invalid pageSize parameter", request_id: requestId }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
        pageSize = Math.max(1, Math.min(10, Math.floor(body.pageSize)));
      }

      let includeSummary = true;
      if (body.includeSummary !== undefined) {
        if (typeof body.includeSummary !== "boolean") {
          return new Response(
            JSON.stringify({ error: "Bad Request", message: "Invalid includeSummary flag", request_id: requestId }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
        includeSummary = body.includeSummary;
      }

      if (!env.GCP_VERTEX_SA_JSON) {
        return new Response(
          JSON.stringify({ error: "Service Unavailable", message: "Clinical search credentials are not configured on edge", request_id: requestId }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const clientSignal: AbortSignal | undefined = request.signal ?? undefined;
      try {
        const tokenInfo = await getGcpAccessToken(env.GCP_VERTEX_SA_JSON);
        const searchProjectId = tokenInfo.projectId || projectId;
        const engineLocation = env.DISCOVERY_ENGINE_LOCATION || "global";
        const engineId = env.DISCOVERY_ENGINE_ID || "aegis-clinical-search";

        const searchUrl =
          `https://discoveryengine.googleapis.com/v1/projects/${encodeURIComponent(searchProjectId)}/locations/${encodeURIComponent(engineLocation)}/collections/default_collection/engines/${encodeURIComponent(engineId)}/servingConfigs/default_search:search`;

        const searchPayload: Record<string, unknown> = {
          query: trimmedQuery,
          pageSize,
          contentSearchSpec: {
            snippetSpec: { returnSnippet: true },
            ...(includeSummary
              ? {
                  summarySpec: {
                    summaryResultCount: Math.min(pageSize, 5),
                    includeCitations: true,
                    ignoreAdversarialQuery: true,
                  },
                }
              : {}),
          },
        };

        const searchRes = await fetch(searchUrl, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${tokenInfo.token}`,
            "x-goog-user-project": searchProjectId,
            "Content-Type": "application/json",
            "User-Agent": "AegisHealthAI-Edge/2.0",
          },
          body: JSON.stringify(searchPayload),
          signal: clientSignal,
        });

        if (!searchRes.ok) {
          const errStatus = searchRes.status >= 500 ? 502 : searchRes.status;
          return new Response(
            JSON.stringify({ error: "Clinical Search Error", message: `Discovery Engine returned HTTP ${searchRes.status}`, request_id: requestId }),
            { status: errStatus, headers: { ...corsHeaders, "Content-Type": "application/json", "X-AI-Provider": "discovery-engine" } },
          );
        }

        const rawData = (await searchRes.json()) as {
          totalSize?: unknown;
          summary?: {
            summaryText?: unknown;
            summaryWithMetadata?: {
              summary?: unknown;
              references?: Array<{ title?: unknown; document?: unknown }>;
            };
          };
          results?: Array<{
            id?: unknown;
            document?: {
              id?: unknown;
              derivedStructData?: {
                title?: unknown;
                link?: unknown;
                snippets?: Array<{ snippet?: unknown }>;
              };
            };
            retrievalSignals?: {
              semanticRelevanceScore?: unknown;
            };
          }>;
        };

        const mappedResults = Array.isArray(rawData.results)
          ? rawData.results.map((item) => {
              const doc = item.document;
              const derived = doc?.derivedStructData;
              const rawTitle = typeof derived?.title === "string" ? derived.title : (typeof doc?.id === "string" ? doc.id : "Clinical Protocol");
              const rawSnippet = typeof derived?.snippets?.[0]?.snippet === "string" ? derived.snippets[0].snippet : "";
              const uri = typeof derived?.link === "string" ? derived.link : "";
              const relevanceScore = typeof item.retrievalSignals?.semanticRelevanceScore === "number"
                ? item.retrievalSignals.semanticRelevanceScore
                : undefined;

              return {
                id: String(item.id || doc?.id || ""),
                title: sanitizeDiscoverySnippet(rawTitle),
                uri,
                snippet: sanitizeDiscoverySnippet(rawSnippet),
                ...(relevanceScore !== undefined ? { relevanceScore } : {}),
              };
            })
          : [];

        const rawSummaryText =
          typeof rawData.summary?.summaryWithMetadata?.summary === "string"
            ? rawData.summary.summaryWithMetadata.summary
            : (typeof rawData.summary?.summaryText === "string" ? rawData.summary.summaryText : "");
        const summary = sanitizeDiscoverySnippet(rawSummaryText);

        const references = Array.isArray(rawData.summary?.summaryWithMetadata?.references)
          ? rawData.summary.summaryWithMetadata.references.map((ref) => ({
              title: sanitizeDiscoverySnippet(typeof ref.title === "string" ? ref.title : ""),
              document: typeof ref.document === "string" ? ref.document : "",
            }))
          : [];

        const totalSize = typeof rawData.totalSize === "number" ? rawData.totalSize : mappedResults.length;

        return new Response(
          JSON.stringify({
            query: trimmedQuery,
            engine: engineId,
            source: "discovery-engine",
            totalSize,
            summary,
            references,
            results: mappedResults,
            request_id: requestId,
          }),
          {
            status: 200,
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json",
              "X-Request-Id": requestId,
              "X-AI-Provider": "discovery-engine",
            },
          },
        );
      } catch (err) {
        if (clientSignal?.aborted) {
          return new Response(
            JSON.stringify({ error: "Client Closed Request", code: "CLIENT_ABORTED", request_id: requestId }),
            { status: 499, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
        console.error(`[ClinicalSearch] Error on request ${requestId}:`, err);
        return new Response(
          JSON.stringify({ error: "Clinical Search Error", message: "Failed to query clinical search index", request_id: requestId }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json", "X-AI-Provider": "discovery-engine" } },
        );
      }
    }

        // 4. NVIDIA NIM Proxy Route
    if (url.pathname === "/api/ai/nim" && request.method === "POST") {
      const clientIp = getVerifiedClientIp(request);
      const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `ai:ip:${clientIp}`, 60);
      if (!ipLimit.allowed) {
        return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
      }

      const authHeader = request.headers.get("Authorization") || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

      if (!bearerToken) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: "Missing Authorization Bearer token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
      let authenticated = false;
      let userUid: string | undefined;

      if (bearerToken.includes(".")) {
        const verifyResult = await verifyFirebaseIdToken(bearerToken, projectId);
        if (verifyResult.valid) {
          authenticated = true;
          userUid = verifyResult.uid;
        } else {
          console.warn(`[Auth] JWT verification failed for NIM request ${requestId}:`, verifyResult.error);
        }
      }

      if (!authenticated) {
        return new Response(
          JSON.stringify({
            error: "Unauthorized",
            message: "Invalid or expired credentials. Please provide a verified Firebase ID token.",
            request_id: requestId,
          }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      if (userUid) {
        const userLimit = await enforceRateLimit(env.USER_RATE_LIMITER, `ai:uid:${userUid}`, 40);
        if (!userLimit.allowed) {
          return rateLimitExceededResponse(userLimit.retryAfterSec, corsHeaders, requestId);
        }
      }

      const nimKey = env.NVIDIA_NIM_API_KEY;
      if (!nimKey) {
        return new Response(
          JSON.stringify({
            error: "Service Misconfiguration",
            message: "NVIDIA NIM API key is not configured on edge server.",
            request_id: requestId,
          }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const clientSignal: AbortSignal | undefined = request.signal ?? undefined;
      const parsedNim = await parseSafeJsonBody(request, 4 * 1024 * 1024);
      if (!parsedNim.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: parsedNim.error, request_id: requestId }),
          { status: parsedNim.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const nimRaw = parsedNim.data;
      if (typeof nimRaw.model !== "string" || !/^[a-zA-Z0-9./:_-]{1,120}$/.test(nimRaw.model)) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Invalid NIM model identifier", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const nimSpec = getAllowedNimModel(nimRaw.model);
      if (!nimSpec) {
        return new Response(
          JSON.stringify({
            error: "Bad Request",
            code: "MODEL_NOT_ALLOWED",
            message: `NIM model '${nimRaw.model}' is not in the approved Aegis clinical allowlist.`,
            request_id: requestId,
          }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (!Array.isArray(nimRaw.messages) || nimRaw.messages.length === 0 || nimRaw.messages.length > 100) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "NIM request requires non-empty messages array (max 100)", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const nimStartMs = Date.now();
      const nimFeature = resolveFeature(request.headers.get("X-Aegis-Feature"), nimRaw);
      const isNimLounge = nimFeature === LOUNGE_FEATURE;

      // Safety Parity: Google Cloud Model Armor prompt-injection screening on NIM route
      const nimArmorText = extractOpenAiMessagesTextForScreening(nimRaw.messages);
      const nimArmor = await screenTextWithEdgeModelArmor({
        text: nimArmorText,
        env,
        projectId,
        requestId,
        corsHeaders,
        signal: clientSignal,
      });
      if (nimArmor.blocked) {
        await emitZeroPhiAiTelemetry({
          requestId,
          route: "/api/ai/nim",
          feature: nimFeature,
          provider: "model-armor",
          model: nimSpec.id,
          status: 400,
          startMs: nimStartMs,
          uid: userUid,
          modelArmor: "blocked",
          outputGuard: "off",
        });
        return nimArmor.response;
      }

      const nimPayload: Record<string, unknown> = {
        model: nimSpec.id,
        messages: nimRaw.messages,
      };
      if (typeof nimRaw.temperature === "number" && Number.isFinite(nimRaw.temperature)) {
        nimPayload.temperature = Math.max(0, Math.min(2, nimRaw.temperature));
      }
      if (typeof nimRaw.top_p === "number" && Number.isFinite(nimRaw.top_p)) {
        nimPayload.top_p = Math.max(0, Math.min(1, nimRaw.top_p));
      }
      if (typeof nimRaw.max_tokens === "number" && Number.isFinite(nimRaw.max_tokens)) {
        nimPayload.max_tokens = Math.max(1, Math.min(nimSpec.maxTokens, Math.floor(nimRaw.max_tokens)));
      } else {
        nimPayload.max_tokens = Math.min(2048, nimSpec.maxTokens);
      }
      if (typeof nimRaw.stream === "boolean") {
        nimPayload.stream = nimRaw.stream;
      }
      if (isPlainObject(nimRaw.response_format)) {
        nimPayload.response_format = nimRaw.response_format;
      }

      const upstreamResponse = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "Authorization": `Bearer ${nimKey}`,
        },
        body: JSON.stringify(nimPayload),
        signal: clientSignal,
      });

      const rawText = await upstreamResponse.text();
      let responseBodyText = rawText;
      let parsedForTelemetry: unknown = undefined;
      let nimOutputGuard: "pass" | "replaced" | "off" = "off";

      if (upstreamResponse.ok) {
        const parsedRes = parseJsonSafely(rawText);
        if (parsedRes.ok) {
          parsedForTelemetry = parsedRes.data;
          if (isNimLounge) {
            const guarded = applyOpenAiOutputGuard(parsedRes.data, nimRaw.messages);
            nimOutputGuard = guarded.replaced ? "replaced" : "pass";
            if (guarded.replaced) {
              console.warn(`[OutputGuard] NIM specialist reply replaced (${guarded.reason}) for request ${requestId}`);
              responseBodyText = JSON.stringify(guarded.payload);
            }
          }
        }
      }

      await emitZeroPhiAiTelemetry({
        requestId,
        route: "/api/ai/nim",
        feature: nimFeature,
        provider: "nvidia-nim",
        model: nimSpec.id,
        status: upstreamResponse.status,
        startMs: nimStartMs,
        responsePayload: parsedForTelemetry,
        uid: userUid,
        modelArmor: nimArmor.status,
        outputGuard: nimOutputGuard,
      });

      return new Response(responseBodyText, {
        status: upstreamResponse.status,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
          "X-Request-Id": requestId,
          "X-Provider": "nvidia-nim",
          "X-Model-Used": nimSpec.id,
          "X-Model-Armor": nimArmor.status,
          "X-Aegis-Output-Guard": nimOutputGuard,
        },
      });
    }

    // 5. Amazon Bedrock Verified Model Catalog Route
    if (url.pathname === "/api/ai/bedrock/models" && request.method === "GET") {
      const activeModels = listBedrockCatalogModels();
      return new Response(
        JSON.stringify({ models: activeModels, count: activeModels.length, status: "available" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 6. Amazon Bedrock Multi-Model Proxy Route (Primary: Native ap-south-1 Converse; Fallback: Mantle)
    if ((url.pathname === "/api/ai/bedrock" || url.pathname === "/api/bedrock/converse") && request.method === "POST") {
      const clientIp = getVerifiedClientIp(request);
      const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `ai:ip:${clientIp}`, 60);
      if (!ipLimit.allowed) {
        return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
      }

      const authHeader = request.headers.get("Authorization") || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

      if (!bearerToken) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: "Missing Authorization Bearer token", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
      let authenticated = false;
      let userUid: string | undefined;

      if (bearerToken.includes(".")) {
        const verifyResult = await verifyFirebaseIdToken(bearerToken, projectId);
        if (verifyResult.valid) {
          authenticated = true;
          userUid = verifyResult.uid;
        } else {
          console.warn(`[Auth] JWT verification failed for Bedrock request ${requestId}:`, verifyResult.error);
        }
      }

      if (!authenticated) {
        return new Response(
          JSON.stringify({
            error: "Unauthorized",
            message: "Invalid or expired credentials. Please provide a verified Firebase ID token.",
            request_id: requestId,
          }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      if (userUid) {
        const userLimit = await enforceRateLimit(env.USER_RATE_LIMITER, `ai:uid:${userUid}`, 40);
        if (!userLimit.allowed) {
          return rateLimitExceededResponse(userLimit.retryAfterSec, corsHeaders, requestId);
        }
      }

      const bedrockConverseKey = env.BEDROCK_API_KEY;
      const bedrockMantleKey = env.BEDROCK_MANTLE_API_KEY;
      if (!bedrockConverseKey && !bedrockMantleKey) {
        return new Response(
          JSON.stringify({
            error: "Service Misconfiguration",
            message: "Neither BEDROCK_API_KEY nor BEDROCK_MANTLE_API_KEY is configured on edge server.",
            request_id: requestId,
          }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const clientSignal: AbortSignal | undefined = request.signal ?? undefined;
      const parsedBedrock = await parseSafeJsonBody(request, 4 * 1024 * 1024);
      if (!parsedBedrock.ok) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: parsedBedrock.error, request_id: requestId }),
          { status: parsedBedrock.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const rawBody = parsedBedrock.data;

      const requestedModel = rawBody.model ?? "global.amazon.ergo-1.0";
      if (typeof requestedModel !== "string" || !/^[a-zA-Z0-9._:-]{1,120}$/.test(requestedModel)) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Invalid Bedrock model identifier", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const bedrockSpec = resolveAllowedBedrockModel(requestedModel);
      if (!bedrockSpec) {
        return new Response(
          JSON.stringify({
            error: "Bad Request",
            code: "MODEL_NOT_ALLOWED",
            message: `Bedrock model '${requestedModel}' is not in the approved Aegis clinical allowlist.`,
            request_id: requestId,
          }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (rawBody.messages !== undefined && (!Array.isArray(rawBody.messages) || rawBody.messages.length > 100)) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Invalid messages array", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (rawBody.prompt !== undefined && typeof rawBody.prompt !== "string") {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Invalid prompt field", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (rawBody.systemPrompt !== undefined && typeof rawBody.systemPrompt !== "string") {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Invalid systemPrompt field", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (rawBody.stream !== undefined && typeof rawBody.stream !== "boolean") {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Invalid stream flag", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const messages = Array.isArray(rawBody.messages)
        ? rawBody.messages
        : [
            ...(typeof rawBody.systemPrompt === "string" && rawBody.systemPrompt
              ? [{ role: "system", content: rawBody.systemPrompt }]
              : []),
            ...(typeof rawBody.prompt === "string" && rawBody.prompt
              ? [{ role: "user", content: rawBody.prompt }]
              : []),
          ];

      if (messages.length === 0) {
        return new Response(
          JSON.stringify({ error: "Bad Request", message: "Bedrock request requires messages or prompt", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const bedrockStartMs = Date.now();
      const bedrockFeature = resolveFeature(request.headers.get("X-Aegis-Feature"), rawBody);
      const isBedrockLounge = bedrockFeature === LOUNGE_FEATURE;

      // Safety Parity: Google Cloud Model Armor prompt-injection screening on Bedrock route
      const bedrockArmorText = extractOpenAiMessagesTextForScreening(messages);
      const bedrockArmor = await screenTextWithEdgeModelArmor({
        text: bedrockArmorText,
        env,
        projectId,
        requestId,
        corsHeaders,
        signal: clientSignal,
      });
      if (bedrockArmor.blocked) {
        await emitZeroPhiAiTelemetry({
          requestId,
          route: url.pathname,
          feature: bedrockFeature,
          provider: "model-armor",
          model: bedrockSpec.id,
          status: 400,
          startMs: bedrockStartMs,
          uid: userUid,
          modelArmor: "blocked",
          outputGuard: "off",
        });
        return bedrockArmor.response;
      }

      const rawTemp = typeof rawBody.temperature === "number" && Number.isFinite(rawBody.temperature)
        ? Math.max(0, Math.min(2, rawBody.temperature))
        : 0.2;
      const rawMaxTokens = rawBody.max_tokens ?? rawBody.maxTokens;
      const clampedMaxTokens = typeof rawMaxTokens === "number" && Number.isFinite(rawMaxTokens)
        ? Math.max(1, Math.min(bedrockSpec.maxTokens, Math.floor(rawMaxTokens)))
        : Math.min(2048, bedrockSpec.maxTokens);

      // Primary Path: Native AWS Bedrock Converse API in ap-south-1 Mumbai (zero SigV4 overhead)
      if (bedrockConverseKey) {
        const bedrockRegion = env.BEDROCK_REGION || bedrockSpec.region || DEFAULT_BEDROCK_CONVERSE_REGION;
        const converseBuilt = buildConverseRequestBody({
          rawMessages: messages,
          systemPrompt: typeof rawBody.systemPrompt === "string" ? rawBody.systemPrompt : undefined,
          temperature: rawTemp,
          maxTokens: clampedMaxTokens,
          modelSpec: bedrockSpec,
        });
        if (!converseBuilt.ok) {
          return new Response(
            JSON.stringify({ error: "Bad Request", message: converseBuilt.error, request_id: requestId }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }

        const converseResult = await invokeBedrockConverse({
          modelSpec: bedrockSpec,
          body: converseBuilt.body,
          apiKey: bedrockConverseKey,
          region: bedrockRegion,
          signal: clientSignal,
        });
        if (!converseResult.ok) {
          await emitZeroPhiAiTelemetry({
            requestId,
            route: url.pathname,
            feature: bedrockFeature,
            provider: "aws-bedrock-converse",
            model: bedrockSpec.id,
            status: converseResult.status,
            startMs: bedrockStartMs,
            uid: userUid,
            modelArmor: bedrockArmor.status,
            outputGuard: "off",
          });
          return new Response(converseResult.errorBody || JSON.stringify({ error: "Bedrock Converse Error", request_id: requestId }), {
            status: converseResult.status,
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json",
              "X-Request-Id": requestId,
              "X-Provider": "aws-bedrock-converse",
              "X-Bedrock-Region": bedrockRegion,
              "X-Model-Used": bedrockSpec.id,
              "X-Model-Armor": bedrockArmor.status,
              "X-Aegis-Output-Guard": "off",
            },
          });
        }

        let conversePayload: unknown = converseResult.data;
        let bedrockOutputGuard: "pass" | "replaced" | "off" = "off";
        if (isBedrockLounge) {
          const guarded = applyOpenAiOutputGuard(converseResult.data, messages);
          conversePayload = guarded.payload;
          bedrockOutputGuard = guarded.replaced ? "replaced" : "pass";
          if (guarded.replaced) {
            console.warn(`[OutputGuard] Bedrock specialist reply replaced (${guarded.reason}) for request ${requestId}`);
          }
        }

        await emitZeroPhiAiTelemetry({
          requestId,
          route: url.pathname,
          feature: bedrockFeature,
          provider: "aws-bedrock-converse",
          model: bedrockSpec.id,
          status: 200,
          startMs: bedrockStartMs,
          responsePayload: conversePayload,
          uid: userUid,
          modelArmor: bedrockArmor.status,
          outputGuard: bedrockOutputGuard,
        });

        return new Response(JSON.stringify(conversePayload), {
          status: 200,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
            "X-Request-Id": requestId,
            "X-Provider": "aws-bedrock-converse",
            "X-Bedrock-Region": bedrockRegion,
            "X-Model-Used": bedrockSpec.id,
            "X-Model-Armor": bedrockArmor.status,
            "X-Aegis-Output-Guard": bedrockOutputGuard,
          },
        });
      }

      // Secondary Fallback Path: OpenAI-compatible Bedrock Mantle endpoint
      const endpoint = env.BEDROCK_MANTLE_ENDPOINT || "https://bedrock-mantle.us-east-1.api.aws/v1";
      const upstreamPayload: Record<string, unknown> = {
        model: bedrockSpec.id,
        messages,
        max_tokens: clampedMaxTokens,
      };
      if (bedrockSpec.supportsTemperature) {
        upstreamPayload.temperature = rawTemp;
      }
      if (typeof rawBody.stream === "boolean") {
        upstreamPayload.stream = rawBody.stream;
      }

      const upstreamResponse = await fetch(`${endpoint}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "Authorization": `Bearer ${bedrockMantleKey}`,
          "User-Agent": "AegisHealthAI-Edge/2.1",
        },
        body: JSON.stringify(upstreamPayload),
        signal: clientSignal,
      });

      const responseText = await upstreamResponse.text();
      let mantleOutText = responseText;
      let mantleParsedTelemetry: unknown = undefined;
      let mantleGuard: "pass" | "replaced" | "off" = "off";

      if (upstreamResponse.ok) {
        const parsedMantle = parseJsonSafely(responseText);
        if (parsedMantle.ok) {
          mantleParsedTelemetry = parsedMantle.data;
          if (isBedrockLounge) {
            const guarded = applyOpenAiOutputGuard(parsedMantle.data, messages);
            mantleGuard = guarded.replaced ? "replaced" : "pass";
            if (guarded.replaced) {
              console.warn(`[OutputGuard] Bedrock Mantle specialist reply replaced (${guarded.reason}) for request ${requestId}`);
              mantleOutText = JSON.stringify(guarded.payload);
            }
          }
        }
      }

      await emitZeroPhiAiTelemetry({
        requestId,
        route: url.pathname,
        feature: bedrockFeature,
        provider: "aws-bedrock-mantle",
        model: bedrockSpec.id,
        status: upstreamResponse.status,
        startMs: bedrockStartMs,
        responsePayload: mantleParsedTelemetry,
        uid: userUid,
        modelArmor: bedrockArmor.status,
        outputGuard: mantleGuard,
      });

      return new Response(mantleOutText, {
        status: upstreamResponse.status,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
          "X-Request-Id": requestId,
          "X-Provider": "aws-bedrock-mantle",
          "X-Model-Used": bedrockSpec.id,
          "X-Model-Armor": bedrockArmor.status,
          "X-Aegis-Output-Guard": mantleGuard,
        },
      });
    }

    // 7. Diagnostic Partner Webhook Ingestion Route (Thyrocare / Tata 1mg / Redcliffe / Healthians)
    if (url.pathname === "/api/integrations/lab/webhook" && request.method === "POST") {
      const clientIp = getVerifiedClientIp(request);
      const ipLimit = await enforceRateLimit(env.IP_RATE_LIMITER, `webhook:ip:${clientIp}`, 60);
      if (!ipLimit.allowed) {
        return rateLimitExceededResponse(ipLimit.retryAfterSec, corsHeaders, requestId);
      }

      if (!env.LAB_WEBHOOK_SECRET) {
        return new Response(
          JSON.stringify({ error: "Service Unavailable", message: "Webhook secret is not configured on edge", request_id: requestId }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const payloadText = await request.text();
      if (payloadText.length > 256 * 1024) {
        return new Response(
          JSON.stringify({ error: "Payload Too Large", message: "Webhook payload exceeds 256KB limit", request_id: requestId }),
          { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const sigHeader =
        request.headers.get("X-Lab-Signature-256") ||
        request.headers.get("X-Webhook-Signature");
      const validSig = await verifyWebhookHmacSha256(
        payloadText,
        sigHeader,
        env.LAB_WEBHOOK_SECRET,
      );
      if (!validSig) {
        return new Response(
          JSON.stringify({ error: "Unauthorized", message: "Invalid webhook signature", request_id: requestId }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const parsedWebhook = parseJsonSafely(payloadText);
      if (!parsedWebhook.ok) {
        return new Response(
          JSON.stringify({ error: parsedWebhook.error, request_id: requestId }),
          { status: parsedWebhook.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const payload = parsedWebhook.data;

      const rawPartner = typeof payload.partner === "string" ? payload.partner.slice(0, 128) : undefined;
      const rawBookingId = typeof payload.bookingId === "string"
        ? payload.bookingId.slice(0, 128)
        : (typeof payload.orderId === "string" ? payload.orderId.slice(0, 128) : undefined);
      const rawStatus = typeof payload.status === "string" ? payload.status.slice(0, 128) : undefined;
      if (payload.biomarkers !== undefined && !Array.isArray(payload.biomarkers)) {
        return new Response(
          JSON.stringify({ error: "Invalid webhook payload", request_id: requestId }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const headerPartner = request.headers.get("X-Partner-Id")?.slice(0, 128);
      const partnerName = headerPartner || rawPartner || "diagnostic-partner";
      const targetUserId =
        typeof payload.userId === "string" && payload.userId.trim()
          ? payload.userId.trim().slice(0, 128)
          : typeof payload.patientUid === "string" && payload.patientUid.trim()
            ? payload.patientUid.trim().slice(0, 128)
            : undefined;
      const biomarkersList = Array.isArray(payload.biomarkers) ? payload.biomarkers.slice(0, 100) : [];

      let telemetrySyncStatus = "QUEUED_FOR_FHIR_INGESTION";
      let persistedFhirCount = 0;

      // Phase 4: Persist verified diagnostic partner biomarkers directly to Mumbai Cloud Healthcare FHIR R4
      // when a target patient UID and biomarker array are included in the signed webhook payload.
      if (
        targetUserId &&
        biomarkersList.length > 0 &&
        env.GCP_VERTEX_SA_JSON &&
        env.HEALTHCARE_DATASET_ID &&
        env.HEALTHCARE_FHIR_STORE_ID
      ) {
        try {
          const obsEntries: Array<{ resource: Record<string, unknown> }> = [];
          const obsRefs: Array<{ reference: string }> = [];
          const reportDate =
            typeof payload.reportDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(payload.reportDate)
              ? payload.reportDate.slice(0, 10)
              : new Date().toISOString().slice(0, 10);
          const safeOrderSlug = (rawBookingId || requestId).replace(/[^A-Za-z0-9-]/g, "-").slice(0, 24);

          for (let i = 0; i < biomarkersList.length; i++) {
            const bm = biomarkersList[i];
            if (!isPlainObject(bm)) continue;
            const bmName = typeof bm.name === "string" ? bm.name.trim().slice(0, 120) : "";
            const numVal = typeof bm.value === "number" ? bm.value : Number(bm.value);
            if (!bmName || !Number.isFinite(numVal)) continue;
            const obsId = `lab-${safeOrderSlug}-${i}`;
            const unit = typeof bm.unit === "string" ? bm.unit.trim().slice(0, 40) : "";
            obsRefs.push({ reference: `Observation/${obsId}` });
            obsEntries.push({
              resource: {
                resourceType: "Observation",
                id: obsId,
                status: "final",
                code: { text: bmName },
                effectiveDateTime: reportDate,
                valueQuantity: {
                  value: numVal,
                  ...(unit ? { unit } : {}),
                },
              },
            });
          }

          if (obsEntries.length > 0) {
            const reportTitle =
              typeof payload.reportTitle === "string" && payload.reportTitle.trim()
                ? payload.reportTitle.trim().slice(0, 140)
                : `${partnerName} Diagnostic Report`;
            const rawBundle = {
              resourceType: "Bundle",
              type: "collection",
              entry: [
                ...obsEntries,
                {
                  resource: {
                    resourceType: "DiagnosticReport",
                    id: `dr-${safeOrderSlug}`,
                    status: "final",
                    code: { text: reportTitle },
                    effectiveDateTime: reportDate,
                    issued: new Date().toISOString(),
                    result: obsRefs,
                  },
                },
              ],
            };
            const prepared = await prepareTenantTransactionBundle(rawBundle, targetUserId);
            if (prepared.ok) {
              const tokenInfo = await getGcpAccessToken(env.GCP_VERTEX_SA_JSON);
              const gcpProjectId = tokenInfo.projectId || (env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID);
              const fhirBaseUrl = buildHealthcareFhirBaseUrl(
                gcpProjectId,
                (env.HEALTHCARE_LOCATION || "asia-south1").trim(),
                env.HEALTHCARE_DATASET_ID.trim(),
                env.HEALTHCARE_FHIR_STORE_ID.trim(),
              );
              const fhirRes = await fetch(fhirBaseUrl, {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${tokenInfo.token}`,
                  "x-goog-user-project": gcpProjectId,
                  Accept: "application/fhir+json",
                  "Content-Type": "application/fhir+json; charset=utf-8",
                },
                body: JSON.stringify(prepared.data.transactionBundle),
              });
              if (fhirRes.ok) {
                telemetrySyncStatus = "PERSISTED_TO_FHIR_R4";
                persistedFhirCount = prepared.data.resourceCount;
              }
            }
          }
        } catch (persistErr) {
          console.error(`[Lab Webhook] FHIR persistence fallback on request ${requestId}:`, persistErr);
        }
      }

      console.log(`[Lab Webhook] Received report update from ${partnerName}:`, {
        bookingId: rawBookingId,
        status: rawStatus,
        biomarkersReported: biomarkersList.length,
        telemetrySyncStatus,
      });

      return new Response(
        JSON.stringify({
          status: "received",
          partner: partnerName,
          bookingId: rawBookingId || "unknown",
          processedAt: new Date().toISOString(),
          telemetrySyncStatus,
          ...(persistedFhirCount > 0 ? { persistedFhirCount } : {}),
        }),
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json", "X-Request-Id": requestId },
        },
      );
    }

    return new Response(
      JSON.stringify({ error: "Not Found", request_id: requestId }),
      { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
}

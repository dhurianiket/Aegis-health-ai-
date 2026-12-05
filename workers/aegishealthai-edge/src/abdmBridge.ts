import { isPlainObject } from "./payloadSecurity";

export const DEFAULT_ABDM_SANDBOX_BASE_URL = "https://dev.abdm.gov.in";

const ALLOWED_ABDM_HOSTS = new Set([
  "dev.abdm.gov.in",
  "abhasbx.abdm.gov.in",
  "live.abdm.gov.in",
  "abha.abdm.gov.in",
]);

export interface AbdmBridgeEnv {
  ABDM_BASE_URL?: string;
  ABDM_CLIENT_ID?: string;
  ABDM_CLIENT_SECRET?: string;
  ABDM_CM_ID?: string;
  ABDM_HIP_ID?: string;
}

export interface AbdmGatewayStatus {
  configured: boolean;
  mode: "production" | "sandbox" | "simulation";
  cmId: string;
  hipId: string;
  baseUrl: string;
  milestonesSupported: readonly ["M1", "M2", "M3"];
}

export interface ValidatedAbdmOtpRequest {
  authMode: "mobile" | "aadhaar";
  cleanIdentifier: string;
  maskedTarget: string;
}

export interface ValidatedAbdmOtpVerify {
  txnId: string;
  otp: string;
  preferredAddress?: string;
  authMode: "mobile" | "aadhaar";
}

export interface ValidatedAbdmCareContext {
  referenceNumber: string;
  display: string;
  hiType: string;
  date?: string;
}

export interface ValidatedAbdmLinkRequest {
  abhaAddress: string;
  patientReferenceNumber: string;
  careContexts: ValidatedAbdmCareContext[];
}

export interface ValidatedAbdmConsentNotify {
  consentRequestId: string;
  action: "GRANTED" | "DENIED" | "REVOKED";
  abhaAddress: string;
  hiuId: string;
  hiTypes: string[];
  dataEraseAt?: string;
}

let cachedSession: { token: string; expiresAtMs: number; cacheKey: string } | null = null;

/**
 * Validates that an ABDM base URL strictly points to an official NHA ABDM host (prevents SSRF).
 */
export function resolveAllowedAbdmBaseUrl(rawUrl?: string): string | null {
  const candidate = (rawUrl || DEFAULT_ABDM_SANDBOX_BASE_URL).trim();
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:") return null;
    if (!ALLOWED_ABDM_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return null;
  }
}

export function getAbdmGatewayStatus(env: AbdmBridgeEnv): AbdmGatewayStatus {
  const baseUrl = resolveAllowedAbdmBaseUrl(env.ABDM_BASE_URL) || DEFAULT_ABDM_SANDBOX_BASE_URL;
  const hasCredentials = Boolean(env.ABDM_CLIENT_ID?.trim() && env.ABDM_CLIENT_SECRET?.trim());
  const isProdHost = baseUrl.includes("live.abdm.gov.in") || baseUrl.includes("abha.abdm.gov.in");
  const mode: AbdmGatewayStatus["mode"] = !hasCredentials
    ? "simulation"
    : isProdHost
      ? "production"
      : "sandbox";

  return {
    configured: hasCredentials,
    mode,
    cmId: (env.ABDM_CM_ID || (isProdHost ? "abdm" : "sbx")).trim(),
    hipId: (env.ABDM_HIP_ID || "IN2710001824").trim(),
    baseUrl,
    milestonesSupported: ["M1", "M2", "M3"],
  };
}

export function validateAbdmOtpRequestPayload(
  raw: unknown,
): { ok: true; data: ValidatedAbdmOtpRequest } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: "Payload must be a JSON object." };
  }
  const authMode = raw.authMode === "aadhaar" ? "aadhaar" : "mobile";
  const rawIdentifier = typeof raw.identifier === "string" ? raw.identifier : "";
  const cleanIdentifier = rawIdentifier.replace(/[\s-]/g, "");

  if (authMode === "mobile" && !/^[6-9]\d{9}$/.test(cleanIdentifier)) {
    return { ok: false, error: "Mobile number must be a valid 10-digit Indian mobile number." };
  }
  if (authMode === "aadhaar" && !/^\d{12}$/.test(cleanIdentifier)) {
    return { ok: false, error: "Aadhaar number must be exactly 12 digits." };
  }

  const maskedTarget =
    authMode === "aadhaar"
      ? `XXXX-XXXX-${cleanIdentifier.slice(-4)}`
      : `+91 ******${cleanIdentifier.slice(-4)}`;

  return {
    ok: true,
    data: { authMode, cleanIdentifier, maskedTarget },
  };
}

export function validateAbdmOtpVerifyPayload(
  raw: unknown,
): { ok: true; data: ValidatedAbdmOtpVerify } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: "Payload must be a JSON object." };
  }
  const txnId = typeof raw.txnId === "string" ? raw.txnId.trim() : "";
  const otp = typeof raw.otp === "string" ? raw.otp.trim() : "";
  const authMode = raw.authMode === "aadhaar" ? "aadhaar" : "mobile";

  if (!txnId || txnId.length > 128) {
    return { ok: false, error: "Valid ABDM txnId is required." };
  }
  if (!/^\d{6}$/.test(otp)) {
    return { ok: false, error: "OTP must be a 6-digit numeric verification code." };
  }

  let preferredAddress: string | undefined;
  if (typeof raw.preferredAddress === "string" && raw.preferredAddress.trim()) {
    const handle = raw.preferredAddress.trim().replace(/@(abdm|sbx)$/i, "");
    if (!/^[a-zA-Z0-9._]{3,32}$/.test(handle)) {
      return { ok: false, error: "ABHA address handle must be 3–32 alphanumeric, dot, or underscore characters." };
    }
    preferredAddress = handle.toLowerCase();
  }

  return {
    ok: true,
    data: { txnId, otp, preferredAddress, authMode },
  };
}

const ALLOWED_ABDM_HI_TYPES = new Set([
  "DiagnosticReport",
  "Prescription",
  "OPConsultation",
  "DischargeSummary",
  "ImmunizationRecord",
  "HealthDocumentRecord",
  "WellnessRecord",
  "ImagingStudy",
  "LabReport",
  "SBARSummary",
]);

export function validateAbdmLinkContextPayload(
  raw: unknown,
): { ok: true; data: ValidatedAbdmLinkRequest } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: "Payload must be a JSON object." };
  }
  const abhaAddress = typeof raw.abhaAddress === "string" ? raw.abhaAddress.trim().toLowerCase() : "";
  if (!/^[a-z0-9._]{3,32}@(abdm|sbx)$/.test(abhaAddress)) {
    return { ok: false, error: "Valid ABHA address (e.g. name@abdm or name@sbx) is required." };
  }
  if (!Array.isArray(raw.careContexts) || raw.careContexts.length === 0 || raw.careContexts.length > 25) {
    return { ok: false, error: "careContexts must be an array of 1 to 25 items." };
  }

  const careContexts: ValidatedAbdmCareContext[] = [];
  for (const item of raw.careContexts) {
    if (!isPlainObject(item)) {
      return { ok: false, error: "Each careContext must be an object." };
    }
    const referenceNumber = typeof item.referenceNumber === "string" ? item.referenceNumber.trim().slice(0, 64) : "";
    const display = typeof item.display === "string" ? item.display.trim().slice(0, 160) : "";
    const hiType = typeof item.hiType === "string" ? item.hiType.trim() : "DiagnosticReport";
    if (!referenceNumber || !display) {
      return { ok: false, error: "Each careContext requires referenceNumber and display." };
    }
    if (!ALLOWED_ABDM_HI_TYPES.has(hiType)) {
      return { ok: false, error: `Unsupported ABDM HI type: ${hiType}` };
    }
    careContexts.push({
      referenceNumber,
      display,
      hiType,
      ...(typeof item.date === "string" ? { date: item.date.slice(0, 32) } : {}),
    });
  }

  const patientReferenceNumber =
    typeof raw.patientReferenceNumber === "string" && raw.patientReferenceNumber.trim()
      ? raw.patientReferenceNumber.trim().slice(0, 64)
      : `AEGIS-${abhaAddress.split("@")[0]}`;

  return {
    ok: true,
    data: { abhaAddress, patientReferenceNumber, careContexts },
  };
}

export function validateAbdmConsentNotifyPayload(
  raw: unknown,
): { ok: true; data: ValidatedAbdmConsentNotify } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: "Payload must be a JSON object." };
  }
  const consentRequestId =
    typeof raw.consentRequestId === "string" ? raw.consentRequestId.trim().slice(0, 64) : "";
  const action =
    raw.action === "GRANTED" || raw.action === "DENIED" || raw.action === "REVOKED"
      ? raw.action
      : null;
  const abhaAddress =
    typeof raw.abhaAddress === "string" ? raw.abhaAddress.trim().toLowerCase() : "";
  const hiuId = typeof raw.hiuId === "string" ? raw.hiuId.trim().slice(0, 64) : "";

  if (!consentRequestId) {
    return { ok: false, error: "consentRequestId is required." };
  }
  if (!action) {
    return { ok: false, error: "action must be GRANTED, DENIED, or REVOKED." };
  }
  if (!/^[a-z0-9._]{3,32}@(abdm|sbx)$/.test(abhaAddress)) {
    return { ok: false, error: "Valid abhaAddress is required." };
  }
  if (!hiuId) {
    return { ok: false, error: "hiuId is required." };
  }

  const rawHiTypes = Array.isArray(raw.hiTypes) ? raw.hiTypes : ["DiagnosticReport"];
  const hiTypes: string[] = [];
  for (const t of rawHiTypes) {
    if (typeof t === "string" && ALLOWED_ABDM_HI_TYPES.has(t.trim())) {
      hiTypes.push(t.trim());
    }
  }
  if (hiTypes.length === 0) {
    return { ok: false, error: "At least one valid ABDM hiType is required." };
  }

  const dataEraseAt =
    typeof raw.dataEraseAt === "string" && !Number.isNaN(Date.parse(raw.dataEraseAt))
      ? raw.dataEraseAt
      : undefined;

  return {
    ok: true,
    data: { consentRequestId, action, abhaAddress, hiuId, hiTypes, dataEraseAt },
  };
}

/**
 * Generates an immutable SHA-256 provenance digest for M2/M3 ABDM audit receipts.
 */
export async function computeAbdmReceiptSha256(parts: string[]): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(parts.join("|")),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Exchanges NHA ABDM v3 Client ID & Secret for a short-lived Gateway Bearer session token.
 */
export async function getAbdmGatewaySessionToken(
  env: AbdmBridgeEnv,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; token: string; baseUrl: string; cmId: string } | { ok: false; status: number; error: string }> {
  const status = getAbdmGatewayStatus(env);
  if (!status.configured || !env.ABDM_CLIENT_ID || !env.ABDM_CLIENT_SECRET) {
    return {
      ok: false,
      status: 503,
      error: "ABDM NHA Sandbox credentials are not yet provisioned on Edge.",
    };
  }

  const cacheKey = `${status.baseUrl}:${status.cmId}:${env.ABDM_CLIENT_ID.slice(0, 8)}`;
  if (cachedSession && cachedSession.cacheKey === cacheKey && cachedSession.expiresAtMs > Date.now() + 30_000) {
    return { ok: true, token: cachedSession.token, baseUrl: status.baseUrl, cmId: status.cmId };
  }

  const res = await fetchImpl(`${status.baseUrl}/api/hiecm/gateway/v3/sessions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "REQUEST-ID": crypto.randomUUID(),
      TIMESTAMP: new Date().toISOString(),
      "X-CM-ID": status.cmId,
    },
    body: JSON.stringify({
      clientId: env.ABDM_CLIENT_ID.trim(),
      clientSecret: env.ABDM_CLIENT_SECRET.trim(),
      grantType: "client_credentials",
    }),
    signal,
  });

  if (!res.ok) {
    return {
      ok: false,
      status: 502,
      error: `NHA ABDM Gateway session handshake failed (HTTP ${res.status}).`,
    };
  }

  const json = (await res.json()) as { accessToken?: unknown; expiresIn?: unknown };
  const token = typeof json.accessToken === "string" ? json.accessToken.trim() : "";
  if (!token) {
    return { ok: false, status: 502, error: "NHA ABDM Gateway returned empty accessToken." };
  }

  const ttlSec = typeof json.expiresIn === "number" && json.expiresIn > 60 ? json.expiresIn : 900;
  cachedSession = {
    token,
    expiresAtMs: Date.now() + ttlSec * 1000,
    cacheKey,
  };

  return { ok: true, token, baseUrl: status.baseUrl, cmId: status.cmId };
}

export function clearAbdmSessionCacheForTests(): void {
  cachedSession = null;
}

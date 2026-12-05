import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { hasForbiddenKeys, isPlainObject } from "./validation";

export type InboundBiomarkerFlag = "low" | "normal" | "high" | "critical";

export interface InboundLabBiomarker {
  name: string;
  value: number;
  unit: string;
  referenceRange?: string;
  loincCode?: string;
  flag?: InboundBiomarkerFlag;
}

export interface ValidatedInboundLabDelivery {
  deliveryId: string;
  partnerId: string;
  externalOrderId: string;
  userId: string;
  profileId: string;
  labName: string;
  nablAccreditationId?: string;
  reportTitle: string;
  reportDate: string;
  biomarkers: InboundLabBiomarker[];
  payloadSha256: string;
}

const VALID_FLAGS = new Set<InboundBiomarkerFlag>(["low", "normal", "high", "critical"]);
const FIREBASE_UID_PATTERN = /^[a-zA-Z0-9_-]{6,128}$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function constantTimeHexEqual(expectedHex: string, providedHex: string): boolean {
  const clean = providedHex.trim().toLowerCase().replace(/^sha256=/, "");
  if (!/^[0-9a-f]{64}$/.test(clean)) return false;
  const a = Buffer.from(expectedHex, "hex");
  const b = Buffer.from(clean, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Verifies inbound diagnostic-partner HMAC-SHA256 signature with optional replay-window enforcement.
 * - If `timestampHeader` (Unix seconds) is present, verifies `HMAC-SHA256("${timestamp}.${rawBody}", secret)`
 *   and enforces `|now - timestamp| <= maxSkewSeconds` (default 300s).
 * - Otherwise verifies `HMAC-SHA256(rawBody, secret)` for legacy `X-Lab-Signature-256` webhooks.
 */
export function verifyLabWebhookHmac(params: {
  rawBody: Buffer | string;
  signatureHeader: string | undefined | null;
  timestampHeader?: string | undefined | null;
  secret: string | undefined | null;
  nowMs?: number;
  maxSkewSeconds?: number;
}): { valid: boolean; reason?: string } {
  const { rawBody, signatureHeader, timestampHeader, secret } = params;
  if (!secret || !secret.trim()) {
    return { valid: false, reason: "missing_secret" };
  }
  if (!signatureHeader || !signatureHeader.trim()) {
    return { valid: false, reason: "missing_signature" };
  }

  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : rawBody;
  if (!bodyStr) {
    return { valid: false, reason: "empty_body" };
  }

  if (timestampHeader && timestampHeader.trim()) {
    const tsSec = Number(timestampHeader.trim());
    if (!Number.isFinite(tsSec) || tsSec <= 0) {
      return { valid: false, reason: "invalid_timestamp" };
    }
    const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);
    const maxSkew = params.maxSkewSeconds ?? 300;
    if (Math.abs(nowSec - tsSec) > maxSkew) {
      return { valid: false, reason: "timestamp_expired" };
    }
    const expected = createHmac("sha256", secret.trim())
      .update(`${timestampHeader.trim()}.${bodyStr}`)
      .digest("hex");
    return constantTimeHexEqual(expected, signatureHeader)
      ? { valid: true }
      : { valid: false, reason: "signature_mismatch" };
  }

  const expected = createHmac("sha256", secret.trim()).update(bodyStr).digest("hex");
  return constantTimeHexEqual(expected, signatureHeader)
    ? { valid: true }
    : { valid: false, reason: "signature_mismatch" };
}

/**
 * Derives a deterministic, Firestore-safe idempotency key for a diagnostic partner order delivery.
 */
export function deriveInboundLabDeliveryId(partnerId: string, externalOrderId: string): string {
  return `lab_${createHash("sha256")
    .update(`${partnerId.trim().toLowerCase()}:${externalOrderId.trim()}`)
    .digest("hex")
    .slice(0, 28)}`;
}

/**
 * Validates and normalizes an inbound diagnostic partner lab delivery payload.
 */
export function validateInboundLabPayload(
  raw: unknown,
  rawBodyText?: string,
): { ok: true; data: ValidatedInboundLabDelivery } | { ok: false; error: string } {
  if (!isPlainObject(raw) || hasForbiddenKeys(raw)) {
    return { ok: false, error: "Invalid or unsafe lab webhook JSON payload." };
  }

  const partnerId =
    typeof raw.partnerId === "string"
      ? raw.partnerId.trim().slice(0, 64)
      : typeof raw.partner === "string"
        ? raw.partner.trim().slice(0, 64)
        : "";
  if (!partnerId || !/^[a-zA-Z0-9._ -]{2,64}$/.test(partnerId)) {
    return { ok: false, error: "Valid partnerId (2–64 safe characters) is required." };
  }

  const externalOrderId =
    typeof raw.externalOrderId === "string"
      ? raw.externalOrderId.trim().slice(0, 100)
      : typeof raw.bookingId === "string"
        ? raw.bookingId.trim().slice(0, 100)
        : typeof raw.orderId === "string"
          ? raw.orderId.trim().slice(0, 100)
          : "";
  if (!externalOrderId || externalOrderId.length < 2) {
    return { ok: false, error: "Valid externalOrderId (or bookingId) is required for idempotency." };
  }

  const userId =
    typeof raw.userId === "string"
      ? raw.userId.trim()
      : typeof raw.patientUid === "string"
        ? raw.patientUid.trim()
        : "";
  if (!FIREBASE_UID_PATTERN.test(userId)) {
    return { ok: false, error: "Valid target userId is required." };
  }

  const profileId =
    typeof raw.profileId === "string" && /^[a-zA-Z0-9._ -]{1,80}$/.test(raw.profileId.trim())
      ? raw.profileId.trim()
      : "Myself";

  const labName =
    typeof raw.labName === "string" && raw.labName.trim()
      ? raw.labName.trim().slice(0, 120)
      : partnerId;

  const nablAccreditationId =
    typeof raw.nablAccreditationId === "string" && /^[A-Z0-9-]{4,32}$/i.test(raw.nablAccreditationId.trim())
      ? raw.nablAccreditationId.trim().toUpperCase()
      : undefined;

  const reportTitle =
    typeof raw.reportTitle === "string" && raw.reportTitle.trim()
      ? raw.reportTitle.trim().slice(0, 140)
      : `${labName} Diagnostic Panel`;

  const rawDate = typeof raw.reportDate === "string" ? raw.reportDate.trim().slice(0, 10) : "";
  const reportDate = ISO_DATE_PATTERN.test(rawDate)
    ? rawDate
    : new Date().toISOString().slice(0, 10);

  if (!Array.isArray(raw.biomarkers) || raw.biomarkers.length === 0 || raw.biomarkers.length > 150) {
    return { ok: false, error: "biomarkers must be a non-empty array of 1 to 150 entries." };
  }

  const biomarkers: InboundLabBiomarker[] = [];
  for (let i = 0; i < raw.biomarkers.length; i++) {
    const item = raw.biomarkers[i];
    if (!isPlainObject(item) || hasForbiddenKeys(item)) {
      return { ok: false, error: `Invalid biomarker object at index ${i}.` };
    }
    const name = typeof item.name === "string" ? item.name.trim().slice(0, 120) : "";
    const numValue = typeof item.value === "number" ? item.value : Number(item.value);
    const unit = typeof item.unit === "string" ? item.unit.trim().slice(0, 40) : "";

    if (!name || !Number.isFinite(numValue)) {
      return { ok: false, error: `Biomarker at index ${i} requires a valid name and numeric value.` };
    }

    const referenceRange =
      typeof item.referenceRange === "string" && item.referenceRange.trim()
        ? item.referenceRange.trim().slice(0, 64)
        : undefined;
    const loincCode =
      typeof item.loincCode === "string" && /^[0-9]{1,7}-[0-9]$/.test(item.loincCode.trim())
        ? item.loincCode.trim()
        : undefined;
    const rawFlag = typeof item.flag === "string" ? item.flag.trim().toLowerCase() : "";
    const flag = VALID_FLAGS.has(rawFlag as InboundBiomarkerFlag)
      ? (rawFlag as InboundBiomarkerFlag)
      : undefined;

    biomarkers.push({
      name,
      value: numValue,
      unit,
      ...(referenceRange ? { referenceRange } : {}),
      ...(loincCode ? { loincCode } : {}),
      ...(flag ? { flag } : {}),
    });
  }

  const deliveryId = deriveInboundLabDeliveryId(partnerId, externalOrderId);
  const payloadSha256 = createHash("sha256")
    .update(rawBodyText || JSON.stringify(raw))
    .digest("hex");

  return {
    ok: true,
    data: {
      deliveryId,
      partnerId,
      externalOrderId,
      userId,
      profileId,
      labName,
      ...(nablAccreditationId ? { nablAccreditationId } : {}),
      reportTitle,
      reportDate,
      biomarkers,
      payloadSha256,
    },
  };
}

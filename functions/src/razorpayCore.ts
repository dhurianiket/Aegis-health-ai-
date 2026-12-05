import { createHmac, timingSafeEqual } from "node:crypto";

export type BillingPlanId =
  | "b2c_monthly"
  | "b2c_quarterly"
  | "b2b_clinic_monthly"
  | "b2b_clinic_quarterly";

export interface AuthoritativePlan {
  planId: BillingPlanId;
  planName: string;
  amountInr: number;
  amountPaise: number;
  durationMonths: number;
}

/** Authoritative server-side pricing table — client-supplied amounts are NEVER trusted. */
export const PLAN_CATALOG: Readonly<Record<BillingPlanId, AuthoritativePlan>> = {
  b2c_monthly: {
    planId: "b2c_monthly",
    planName: "Aegis Pro Monthly",
    amountInr: 99,
    amountPaise: 9900,
    durationMonths: 1,
  },
  b2c_quarterly: {
    planId: "b2c_quarterly",
    planName: "Aegis Pro Quarterly",
    amountInr: 149,
    amountPaise: 14900,
    durationMonths: 3,
  },
  b2b_clinic_monthly: {
    planId: "b2b_clinic_monthly",
    planName: "Clinic Pro Monthly",
    amountInr: 999,
    amountPaise: 99900,
    durationMonths: 1,
  },
  b2b_clinic_quarterly: {
    planId: "b2b_clinic_quarterly",
    planName: "Clinic Pro Quarterly",
    amountInr: 2499,
    amountPaise: 249900,
    durationMonths: 3,
  },
};

function constantTimeHexEqual(expectedHex: string, providedHex: string): boolean {
  const cleanProvided = providedHex.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanProvided)) {
    return false;
  }
  const a = Buffer.from(expectedHex, "hex");
  const b = Buffer.from(cleanProvided, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Verifies Razorpay Checkout signature: HMAC-SHA256(`${orderId}|${paymentId}`, keySecret).
 */
export function verifyRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  providedSignature: string,
  keySecret: string,
): boolean {
  if (!orderId || !paymentId || !providedSignature || !keySecret) return false;
  const expected = createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  return constantTimeHexEqual(expected, providedSignature);
}

/**
 * Verifies Razorpay Webhook header `x-razorpay-signature` against raw request body.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: Buffer | string,
  providedSignature: string,
  webhookSecret: string,
): boolean {
  if (!rawBody || !providedSignature || !webhookSecret) return false;
  const expected = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  return constantTimeHexEqual(expected, providedSignature);
}

export function resolvePlan(rawPlanId: unknown): AuthoritativePlan | null {
  if (typeof rawPlanId !== "string") return null;
  const key = rawPlanId.trim() as BillingPlanId;
  return PLAN_CATALOG[key] ?? null;
}

import { createHmac, timingSafeEqual } from "node:crypto";
import { onCall, onRequest, HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { hasForbiddenKeys, isPlainObject } from "./validation";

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

const VALID_LAUNCH_COUPONS = new Set(["AEGIS100", "LAUNCH100", "FREE100"]);
const MAX_COUPON_REDEMPTIONS = 100;
const FOUNDER_EMAIL = "dhurianiket@gmail.com";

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

function resolvePlan(rawPlanId: unknown): AuthoritativePlan | null {
  if (typeof rawPlanId !== "string") return null;
  const key = rawPlanId.trim() as BillingPlanId;
  return PLAN_CATALOG[key] ?? null;
}

async function activateSubscriptionServerSide(params: {
  uid: string;
  plan: AuthoritativePlan;
  paymentId: string;
  orderId?: string;
  source: "razorpay_verify" | "razorpay_webhook" | "coupon" | "founder_admin";
  overridePlanName?: string;
  overrideDurationMonths?: number;
}): Promise<{ expiresAt: string }> {
  const firestore = getFirestore();
  const months = params.overrideDurationMonths ?? params.plan.durationMonths;
  const expDate = new Date();
  expDate.setMonth(expDate.getMonth() + months);
  const expiresAt = expDate.toISOString();

  await firestore.doc(`users/${params.uid}/subscription/main`).set(
    {
      planId: params.plan.planId,
      planName: params.overridePlanName || params.plan.planName,
      status: "active",
      scansUsedThisMonth: 0,
      monthlyScanLimit: -1, // -1 represents unlimited in Firestore (avoids non-JSON Infinity)
      expiresAt,
      paymentId: params.paymentId,
      ...(params.orderId ? { orderId: params.orderId } : {}),
      activatedBy: params.source,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  return { expiresAt };
}

/**
 * Authenticated callable: creates a server-signed Razorpay Order using authoritative
 * INR plan pricing and persists a pending order record under `users/{uid}/paymentOrders/{orderId}`.
 */
export const createRazorpayOrder = onCall(
  async (request: CallableRequest<{ planId?: string }>) => {
    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Authentication required to create a payment order.");
    }

    const raw = (request.data ?? {}) as unknown;
    if (!isPlainObject(raw) || hasForbiddenKeys(raw)) {
      throw new HttpsError("invalid-argument", "Invalid or unsafe order request payload.");
    }

    const plan = resolvePlan(raw.planId);
    if (!plan) {
      throw new HttpsError("invalid-argument", "Unsupported subscription planId.");
    }

    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret) {
      throw new HttpsError(
        "failed-precondition",
        "Online payment checkout is currently in Early Access free mode while Razorpay live keys are being provisioned.",
      );
    }

    const uid = request.auth.uid;
    const receipt = `aegis_${uid.slice(0, 12)}_${Date.now()}`.slice(0, 40);
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Basic ${basicAuth}`,
      },
      body: JSON.stringify({
        amount: plan.amountPaise,
        currency: "INR",
        receipt,
        notes: {
          uid,
          planId: plan.planId,
        },
      }),
    });

    if (!rzpRes.ok) {
      console.error(`[Razorpay] Order creation failed with HTTP ${rzpRes.status}`);
      throw new HttpsError("unavailable", "Unable to create payment order right now. Please try again.");
    }

    const rzpData = (await rzpRes.json()) as { id?: unknown; amount?: unknown; currency?: unknown };
    const orderId = typeof rzpData.id === "string" ? rzpData.id : "";
    if (!orderId) {
      throw new HttpsError("internal", "Razorpay response did not include an order ID.");
    }

    const firestore = getFirestore();
    await firestore.doc(`users/${uid}/paymentOrders/${orderId}`).set({
      orderId,
      uid,
      planId: plan.planId,
      planName: plan.planName,
      amountInr: plan.amountInr,
      amountPaise: plan.amountPaise,
      currency: "INR",
      status: "CREATED",
      createdAt: FieldValue.serverTimestamp(),
    });

    return {
      orderId,
      keyId,
      amount: plan.amountInr,
      amountPaise: plan.amountPaise,
      currency: "INR",
      planId: plan.planId,
      planName: plan.planName,
    };
  },
);

/**
 * Authenticated callable: verifies Razorpay Checkout HMAC-SHA256 signature server-side,
 * confirms ownership of `users/{uid}/paymentOrders/{orderId}`, and activates subscription.
 */
export const verifyRazorpayPayment = onCall(
  async (
    request: CallableRequest<{
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
      planId?: string;
    }>,
  ) => {
    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Authentication required to verify payment.");
    }

    const raw = (request.data ?? {}) as unknown;
    if (!isPlainObject(raw) || hasForbiddenKeys(raw)) {
      throw new HttpsError("invalid-argument", "Invalid verification payload.");
    }

    const orderId = typeof raw.razorpay_order_id === "string" ? raw.razorpay_order_id.trim() : "";
    const paymentId = typeof raw.razorpay_payment_id === "string" ? raw.razorpay_payment_id.trim() : "";
    const signature = typeof raw.razorpay_signature === "string" ? raw.razorpay_signature.trim() : "";

    if (!orderId || !paymentId || !signature || orderId.length > 80 || paymentId.length > 80) {
      throw new HttpsError("invalid-argument", "Missing Razorpay order_id, payment_id, or signature.");
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keySecret) {
      throw new HttpsError("failed-precondition", "Server Razorpay secret is not configured.");
    }

    if (!verifyRazorpayPaymentSignature(orderId, paymentId, signature, keySecret)) {
      throw new HttpsError("permission-denied", "Invalid Razorpay payment signature.");
    }

    const uid = request.auth.uid;
    const firestore = getFirestore();
    const orderRef = firestore.doc(`users/${uid}/paymentOrders/${orderId}`);
    const orderSnap = await orderRef.get();
    if (!orderSnap.exists) {
      throw new HttpsError("not-found", "Matching server payment order not found for this user.");
    }

    const orderData = orderSnap.data() as { planId?: string; uid?: string };
    if (orderData.uid !== uid) {
      throw new HttpsError("permission-denied", "Payment order does not belong to the authenticated user.");
    }

    const plan = resolvePlan(orderData.planId || raw.planId);
    if (!plan) {
      throw new HttpsError("failed-precondition", "Order references an unknown subscription plan.");
    }

    await orderRef.update({
      status: "PAID",
      paymentId,
      verifiedAt: FieldValue.serverTimestamp(),
    });

    const { expiresAt } = await activateSubscriptionServerSide({
      uid,
      plan,
      paymentId,
      orderId,
      source: "razorpay_verify",
    });

    return {
      verified: true,
      planId: plan.planId,
      planName: plan.planName,
      expiresAt,
      paymentId,
    };
  },
);

/**
 * Razorpay Server-to-Server Webhook Handler (`payment.captured` / `order.paid`).
 * Verifies `x-razorpay-signature` in constant time and idempotently activates subscription.
 */
export const razorpayWebhook = onRequest(async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method Not Allowed" });
    return;
  }

  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    res.status(503).json({ error: "Webhook secret is not configured" });
    return;
  }

  const signature = String(req.headers["x-razorpay-signature"] || "");
  const rawBody = req.rawBody;
  if (!rawBody || !verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret)) {
    res.status(401).json({ error: "Invalid Razorpay webhook signature" });
    return;
  }

  const eventBody = req.body as Record<string, unknown>;
  const eventName = typeof eventBody?.event === "string" ? eventBody.event : "";
  if (eventName !== "payment.captured" && eventName !== "order.paid") {
    res.status(200).json({ status: "ignored", event: eventName });
    return;
  }

  const payload = isPlainObject(eventBody?.payload) ? eventBody.payload : {};
  const paymentEntity =
    isPlainObject(payload.payment) && isPlainObject(payload.payment.entity)
      ? payload.payment.entity
      : {};
  const orderEntity =
    isPlainObject(payload.order) && isPlainObject(payload.order.entity)
      ? payload.order.entity
      : {};

  const notes = isPlainObject(paymentEntity.notes)
    ? paymentEntity.notes
    : isPlainObject(orderEntity.notes)
      ? orderEntity.notes
      : {};

  const uid = typeof notes.uid === "string" ? notes.uid.trim() : "";
  const plan = resolvePlan(notes.planId);
  const paymentId = typeof paymentEntity.id === "string" ? paymentEntity.id : "";
  const orderId =
    typeof paymentEntity.order_id === "string"
      ? paymentEntity.order_id
      : typeof orderEntity.id === "string"
        ? orderEntity.id
        : "";

  if (!uid || !plan || !paymentId) {
    res.status(400).json({ error: "Webhook missing required uid, planId, or paymentId metadata" });
    return;
  }

  const firestore = getFirestore();
  if (orderId) {
    await firestore.doc(`users/${uid}/paymentOrders/${orderId}`).set(
      {
        orderId,
        uid,
        planId: plan.planId,
        status: "PAID",
        paymentId,
        webhookEvent: eventName,
        verifiedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  }

  await activateSubscriptionServerSide({
    uid,
    plan,
    paymentId,
    orderId: orderId || undefined,
    source: "razorpay_webhook",
  });

  res.status(200).json({ status: "activated", event: eventName });
});

/**
 * Authenticated callable: server-side transactional launch coupon redemption
 * (compatible with locked `users/{uid}/subscription/*` and `coupons/*` Firestore rules).
 */
export const redeemLaunchCoupon = onCall(
  async (request: CallableRequest<{ code?: string }>) => {
    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Authentication required to redeem a coupon.");
    }

    const raw = (request.data ?? {}) as unknown;
    if (!isPlainObject(raw) || hasForbiddenKeys(raw)) {
      throw new HttpsError("invalid-argument", "Invalid coupon payload.");
    }

    const uid = request.auth.uid;
    const email = (request.auth.token.email || "").trim().toLowerCase();
    const normalizedCode = (typeof raw.code === "string" ? raw.code : "")
      .normalize("NFKC")
      .trim()
      .toUpperCase();

    if (email === FOUNDER_EMAIL && request.auth.token.email_verified === true) {
      const { expiresAt } = await activateSubscriptionServerSide({
        uid,
        plan: PLAN_CATALOG.b2b_clinic_quarterly,
        paymentId: `founder_${Date.now()}`,
        source: "founder_admin",
        overridePlanName: "Master Admin Access",
        overrideDurationMonths: 60,
      });
      return {
        success: true,
        message: "Master Admin Access activated for dhurianiket@gmail.com!",
        planName: "Master Admin Access",
        expiresAt,
      };
    }

    if (!normalizedCode) {
      return { success: false, message: "Please enter a valid coupon code." };
    }
    if (!VALID_LAUNCH_COUPONS.has(normalizedCode)) {
      return { success: false, message: 'Invalid coupon code. Please try code "AEGIS100".' };
    }

    const firestore = getFirestore();
    const couponRef = firestore.doc(`coupons/${normalizedCode}`);
    const claimRef = firestore.doc(`coupons/${normalizedCode}/claims/${uid}`);

    const txResult = await firestore.runTransaction(async (tx) => {
      const [couponSnap, claimSnap] = await Promise.all([tx.get(couponRef), tx.get(claimRef)]);
      if (claimSnap.exists) {
        return { ok: false as const, message: "You have already redeemed this launch coupon code." };
      }

      const currentClaims = couponSnap.exists ? Number(couponSnap.data()?.currentRedemptions || 0) : 0;
      if (currentClaims >= MAX_COUPON_REDEMPTIONS) {
        return {
          ok: false as const,
          message: `Coupon code ${normalizedCode} has reached its maximum limit of ${MAX_COUPON_REDEMPTIONS} users.`,
        };
      }

      tx.set(
        couponRef,
        {
          code: normalizedCode,
          discountType: "free_month",
          durationMonths: 1,
          maxRedemptions: MAX_COUPON_REDEMPTIONS,
          currentRedemptions: currentClaims + 1,
          active: true,
          lastRedeemedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      tx.set(claimRef, { uid, redeemedAt: FieldValue.serverTimestamp() });

      return { ok: true as const, nextCount: currentClaims + 1 };
    });

    if (!txResult.ok) {
      return { success: false, message: txResult.message };
    }

    const { expiresAt } = await activateSubscriptionServerSide({
      uid,
      plan: PLAN_CATALOG.b2c_monthly,
      paymentId: `coupon_${normalizedCode}_${Date.now()}`,
      source: "coupon",
      overridePlanName: "Launch Special 1-Month Pro Free",
      overrideDurationMonths: 1,
    });

    return {
      success: true,
      message: `Coupon ${normalizedCode} applied! 1 Month of Full Aegis Pro Access activated for free. (${txResult.nextCount}/${MAX_COUPON_REDEMPTIONS} slots claimed)`,
      planName: "Launch Special 1-Month Pro Free",
      expiresAt,
    };
  },
);

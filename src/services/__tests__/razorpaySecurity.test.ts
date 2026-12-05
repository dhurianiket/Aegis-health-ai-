// @vitest-environment node
import { createHmac } from "node:crypto";
import { describe, it, expect } from "vitest";
import {
  PLAN_CATALOG,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "../../../functions/src/razorpayCore";

describe("Razorpay Server-Side Security & Authoritative Plan Pricing", () => {
  it("enforces authoritative INR paise pricing for all 4 plans", () => {
    expect(PLAN_CATALOG.b2c_monthly.amountPaise).toBe(9900);
    expect(PLAN_CATALOG.b2c_quarterly.amountPaise).toBe(14900);
    expect(PLAN_CATALOG.b2b_clinic_monthly.amountPaise).toBe(99900);
    expect(PLAN_CATALOG.b2b_clinic_quarterly.amountPaise).toBe(249900);
  });

  it("verifies valid Razorpay Checkout HMAC-SHA256 signatures and rejects tampered ones", () => {
    const secret = "synthetic_rzp_key_secret_for_unit_test";
    const orderId = "order_SrvTest12345";
    const paymentId = "pay_SrvTest67890";
    const validSig = createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(verifyRazorpayPaymentSignature(orderId, paymentId, validSig, secret)).toBe(true);
    expect(verifyRazorpayPaymentSignature(orderId, "pay_tampered", validSig, secret)).toBe(false);
    expect(verifyRazorpayPaymentSignature(orderId, paymentId, "0".repeat(64), secret)).toBe(false);
    expect(verifyRazorpayPaymentSignature(orderId, paymentId, "short-sig", secret)).toBe(false);
    expect(verifyRazorpayPaymentSignature(orderId, paymentId, validSig, "")).toBe(false);
  });

  it("verifies valid Razorpay Webhook signatures and rejects forged payloads", () => {
    const webhookSecret = "synthetic_rzp_webhook_secret_test";
    const rawBody = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_1", notes: { uid: "u1", planId: "b2c_monthly" } } } },
    });
    const validSig = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");

    expect(verifyRazorpayWebhookSignature(rawBody, validSig, webhookSecret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(`${rawBody} `, validSig, webhookSecret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(rawBody, "not-hex", webhookSecret)).toBe(false);
  });
});

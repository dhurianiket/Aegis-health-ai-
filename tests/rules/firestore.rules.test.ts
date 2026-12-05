// @vitest-environment node
/**
 * Firestore security-rules tests (Specialist Lounge storage + consent).
 * Runs only against the Firestore emulator:
 *   npm run test:rules
 * (which wraps `firebase emulators:exec`). Skipped in a plain `vitest run`.
 * Synthetic ids/data only.
 */
import { describe, it, beforeAll, afterAll, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp } from "firebase/firestore";

const hasEmulator = !!process.env.FIRESTORE_EMULATOR_HOST;
const DAY = 24 * 60 * 60 * 1000;
const MSG_PATH = "users/alice/profiles/p1/specialistChats/cardiologist/messages/m1";
const CONSENT_PATH = "users/alice/profiles/p1/consents/specialist_lounge_ai";
const SUBSCRIPTION_PATH = "users/alice/subscription/main";
const PAYMENT_ORDER_PATH = "users/alice/paymentOrders/order_1";
const COUPON_PATH = "coupons/AEGIS100";

function validMessage(overrides: Record<string, unknown> = {}) {
  const created = new Date("2026-09-27T08:00:00Z");
  return {
    role: "user",
    content: "Synthetic question about HbA1c 7.9 %",
    createdAt: Timestamp.fromDate(created),
    expireAt: Timestamp.fromDate(new Date(created.getTime() + 180 * DAY)),
    seq: 0,
    schemaVersion: 2,
    ...overrides,
  };
}

function validConsent(overrides: Record<string, unknown> = {}) {
  return {
    purpose: "specialist_lounge_ai",
    version: "2026-09-27.v1",
    accepted: true,
    isMinorProfile: false,
    guardianConfirmed: false,
    acceptedAt: serverTimestamp(),
    ...overrides,
  };
}

describe.skipIf(!hasEmulator)("firestore.rules — Lounge messages & consent", () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: "demo-aegis-rules",
      firestore: { rules: readFileSync(resolve(process.cwd(), "firestore.rules"), "utf8") },
    });
  });
  afterAll(async () => {
    await env?.cleanup();
  });
  beforeEach(async () => {
    await env.clearFirestore();
  });

  const alice = () => env.authenticatedContext("alice").firestore();
  const bob = () => env.authenticatedContext("bob").firestore();
  const admin = () => env.authenticatedContext("admin-user", { admin: true }).firestore();
  const unauth = () => env.unauthenticatedContext().firestore();

  it("owner can create a valid message and read it", async () => {
    await assertSucceeds(setDoc(doc(alice(), MSG_PATH), validMessage()));
    await assertSucceeds(getDoc(doc(alice(), MSG_PATH)));
  });

  it("other users and anonymous users cannot read or write messages", async () => {
    await assertSucceeds(setDoc(doc(alice(), MSG_PATH), validMessage()));
    await assertFails(getDoc(doc(bob(), MSG_PATH)));
    await assertFails(setDoc(doc(bob(), "users/alice/profiles/p1/specialistChats/cardiologist/messages/m2"), validMessage()));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), MSG_PATH)));
  });

  it("rejects invalid message shapes", async () => {
    const db = alice();
    await assertFails(setDoc(doc(db, MSG_PATH), validMessage({ role: "system" })));
    await assertFails(setDoc(doc(db, MSG_PATH), validMessage({ content: "x".repeat(20001) })));
    await assertFails(setDoc(doc(db, MSG_PATH), validMessage({ extra: "field" })));
    await assertFails(setDoc(doc(db, MSG_PATH), validMessage({ kind: "other" })));
    await assertFails(setDoc(doc(db, MSG_PATH), validMessage({ schemaVersion: 1 })));
    const { expireAt: _omit, ...noExpire } = validMessage();
    await assertFails(setDoc(doc(db, MSG_PATH), noExpire));
    // expireAt beyond the retention ceiling
    await assertFails(
      setDoc(doc(db, MSG_PATH), validMessage({ expireAt: Timestamp.fromDate(new Date("2028-01-01T00:00:00Z")) })),
    );
    await assertSucceeds(setDoc(doc(db, MSG_PATH), validMessage({ kind: "triage", role: "assistant" })));
  });

  it("messages are immutable (no update) but the owner can delete them", async () => {
    await assertSucceeds(setDoc(doc(alice(), MSG_PATH), validMessage()));
    await assertFails(updateDoc(doc(alice(), MSG_PATH), { content: "edited" }));
    await assertSucceeds(deleteDoc(doc(alice(), MSG_PATH)));
  });

  it("other paths under the user keep the owner wildcard (chat meta, legacy docs, referrals)", async () => {
    const db = alice();
    await assertSucceeds(setDoc(doc(db, "users/alice/profiles/p1/specialistChats/cardiologist"), { messages: [], anything: 1 }));
    await assertSucceeds(setDoc(doc(db, "users/alice/profiles/p1/activeReferrals/r1"), { reason: "synthetic" }));
    await assertSucceeds(setDoc(doc(db, "users/alice/medications/m1"), { genericName: "Syntheticmed" }));
    await assertFails(setDoc(doc(bob(), "users/alice/medications/m2"), { genericName: "Syntheticmed" }));
  });

  it("consent: owner can write a valid adult consent", async () => {
    await assertSucceeds(setDoc(doc(alice(), CONSENT_PATH), validConsent()));
    await assertSucceeds(getDoc(doc(alice(), CONSENT_PATH)));
    await assertFails(getDoc(doc(bob(), CONSENT_PATH)));
  });

  it("consent: minor profile requires guardian confirmation", async () => {
    await assertFails(setDoc(doc(alice(), CONSENT_PATH), validConsent({ isMinorProfile: true, guardianConfirmed: false })));
    await assertSucceeds(setDoc(doc(alice(), CONSENT_PATH), validConsent({ isMinorProfile: true, guardianConfirmed: true })));
  });

  it("consent: rejects wrong purpose, client-chosen timestamps and extra fields", async () => {
    await assertFails(setDoc(doc(alice(), "users/alice/profiles/p1/consents/marketing"), validConsent({ purpose: "marketing" })));
    await assertFails(setDoc(doc(alice(), CONSENT_PATH), validConsent({ acceptedAt: Timestamp.fromDate(new Date("2020-01-01")) })));
    await assertFails(setDoc(doc(alice(), CONSENT_PATH), validConsent({ accepted: false })));
    await assertFails(setDoc(doc(alice(), CONSENT_PATH), validConsent({ note: "x" })));
    await assertFails(setDoc(doc(bob(), CONSENT_PATH), validConsent()));
  });

  it("auditLogs: owner can append valid server-timestamped entries, but nobody can update or delete them", async () => {
    const auditPath = "users/alice/auditLogs/log1";
    const adminDb = env.authenticatedContext("admin-user", { admin: true }).firestore();

    await assertSucceeds(
      setDoc(doc(alice(), auditPath), {
        action: "VAULT_UNLOCKED",
        resourceId: "AUDIT-1",
        timestamp: serverTimestamp(),
        actor: "alice",
        sha256Checksum: "a".repeat(64),
        previousHash: "0".repeat(64),
        source: "auditLogService",
      }),
    );
    await assertSucceeds(getDoc(doc(alice(), auditPath)));
    await assertFails(getDoc(doc(bob(), auditPath)));
    // Tamper-proof immutability: neither owner nor admin can update/delete
    await assertFails(updateDoc(doc(alice(), auditPath), { action: "TAMPERED" }));
    await assertFails(deleteDoc(doc(alice(), auditPath)));
    await assertFails(updateDoc(doc(adminDb, auditPath), { action: "TAMPERED" }));
    await assertFails(deleteDoc(doc(adminDb, auditPath)));
    // Reject spoofed actor or client-chosen backdated timestamp
    await assertFails(
      setDoc(doc(alice(), "users/alice/auditLogs/log2"), {
        action: "VAULT_UNLOCKED",
        resourceId: "AUDIT-2",
        timestamp: Timestamp.fromDate(new Date("2020-01-01")),
        actor: "alice",
      }),
    );
    await assertFails(
      setDoc(doc(alice(), "users/alice/auditLogs/log3"), {
        action: "VAULT_UNLOCKED",
        resourceId: "AUDIT-3",
        timestamp: serverTimestamp(),
        actor: "bob",
      }),
    );
  });

  it("erasureRequests: owner can file valid DPDP 72h request, cannot tamper/delete; admin can update status", async () => {
    const reqPath = "users/alice/erasureRequests/ERASE-DPDP-001";
    const adminDb = env.authenticatedContext("admin-user", { admin: true }).firestore();
    const in72h = Timestamp.fromDate(new Date(Date.now() + 72 * 60 * 60 * 1000));

    await assertSucceeds(
      setDoc(doc(alice(), reqPath), {
        receiptId: "ERASE-DPDP-001",
        profileId: "p1",
        requestedAt: serverTimestamp(),
        scheduledEraseAt: in72h,
        status: "PENDING_SCHEDULED_PURGE",
        mode: "scheduled_72h",
      }),
    );
    await assertSucceeds(getDoc(doc(alice(), reqPath)));
    await assertFails(getDoc(doc(bob(), reqPath)));
    // Owner cannot modify or delete erasure request
    await assertFails(updateDoc(doc(alice(), reqPath), { status: "COMPLETED" }));
    await assertFails(deleteDoc(doc(alice(), reqPath)));
    // Admin can update completion status
    await assertSucceeds(updateDoc(doc(adminDb, reqPath), { status: "COMPLETED" }));
    // Reject invalid status on create
    await assertFails(
      setDoc(doc(alice(), "users/alice/erasureRequests/ERASE-DPDP-002"), {
        receiptId: "ERASE-DPDP-002",
        profileId: "p1",
        requestedAt: serverTimestamp(),
        scheduledEraseAt: in72h,
        status: "COMPLETED",
      }),
    );
  });

  it("subscription: owner and admin can read; bob and unauthenticated users cannot", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), SUBSCRIPTION_PATH), {
        planId: "b2c_monthly",
        planName: "Aegis Pro Monthly",
        status: "active",
        scansUsedThisMonth: 0,
        monthlyScanLimit: 1000,
        expiresAt: "2027-01-01T00:00:00Z",
        updatedAt: "2026-12-05T12:00:00Z",
      });
    });

    await assertSucceeds(getDoc(doc(alice(), SUBSCRIPTION_PATH)));
    await assertSucceeds(getDoc(doc(admin(), SUBSCRIPTION_PATH)));
    await assertFails(getDoc(doc(bob(), SUBSCRIPTION_PATH)));
    await assertFails(getDoc(doc(unauth(), SUBSCRIPTION_PATH)));
  });

  it("subscription: server-only writes (neither owner, bob, client admin, nor unauth can create, update, or delete)", async () => {
    const forgedSub = {
      planId: "b2b_clinic_quarterly",
      planName: "Forged Unlimited Plan",
      status: "active",
      scansUsedThisMonth: 0,
      monthlyScanLimit: 999999,
      expiresAt: "2099-12-31T23:59:59Z",
      updatedAt: "2026-12-05T12:00:00Z",
    };

    // Create must fail for all client contexts (including owner and client admin)
    await assertFails(setDoc(doc(alice(), SUBSCRIPTION_PATH), forgedSub));
    await assertFails(setDoc(doc(bob(), SUBSCRIPTION_PATH), forgedSub));
    await assertFails(setDoc(doc(admin(), SUBSCRIPTION_PATH), forgedSub));
    await assertFails(setDoc(doc(unauth(), SUBSCRIPTION_PATH), forgedSub));

    // Recursive wildcard must also reject nested writes beneath subscription
    await assertFails(setDoc(doc(alice(), `${SUBSCRIPTION_PATH}/overrides/bypass`), { planId: "b2b_clinic_quarterly" }));
    await assertFails(setDoc(doc(admin(), `${SUBSCRIPTION_PATH}/overrides/bypass`), { planId: "b2b_clinic_quarterly" }));

    // Seed authoritative subscription document as Admin SDK would
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), SUBSCRIPTION_PATH), {
        planId: "free",
        planName: "Early Access Beta",
        status: "active",
        scansUsedThisMonth: 2,
        monthlyScanLimit: 100,
        expiresAt: null,
        updatedAt: "2026-12-05T12:00:00Z",
      });
    });

    // Update must fail for all client contexts
    await assertFails(updateDoc(doc(alice(), SUBSCRIPTION_PATH), { planId: "b2c_quarterly" }));
    await assertFails(updateDoc(doc(bob(), SUBSCRIPTION_PATH), { planId: "b2c_quarterly" }));
    await assertFails(updateDoc(doc(admin(), SUBSCRIPTION_PATH), { planId: "b2c_quarterly" }));
    await assertFails(updateDoc(doc(unauth(), SUBSCRIPTION_PATH), { planId: "b2c_quarterly" }));

    // Delete must fail for all client contexts
    await assertFails(deleteDoc(doc(alice(), SUBSCRIPTION_PATH)));
    await assertFails(deleteDoc(doc(bob(), SUBSCRIPTION_PATH)));
    await assertFails(deleteDoc(doc(admin(), SUBSCRIPTION_PATH)));
    await assertFails(deleteDoc(doc(unauth(), SUBSCRIPTION_PATH)));
  });

  it("paymentOrders: owner and admin can read; bob and unauthenticated users cannot", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), PAYMENT_ORDER_PATH), {
        orderId: "order_1",
        userId: "alice",
        planId: "b2c_monthly",
        planName: "Aegis Pro Monthly",
        amount: 29900,
        currency: "INR",
        status: "paid",
        createdAt: Timestamp.fromDate(new Date("2026-12-05T12:00:00Z")),
      });
    });

    await assertSucceeds(getDoc(doc(alice(), PAYMENT_ORDER_PATH)));
    await assertSucceeds(getDoc(doc(admin(), PAYMENT_ORDER_PATH)));
    await assertFails(getDoc(doc(bob(), PAYMENT_ORDER_PATH)));
    await assertFails(getDoc(doc(unauth(), PAYMENT_ORDER_PATH)));
  });

  it("paymentOrders: server-only writes (neither owner, bob, client admin, nor unauth can create, update, or delete)", async () => {
    const forgedOrder = {
      orderId: "order_1",
      userId: "alice",
      planId: "b2c_quarterly",
      planName: "Aegis Pro Quarterly",
      amount: 0,
      currency: "INR",
      status: "paid",
      createdAt: Timestamp.fromDate(new Date("2026-12-05T12:00:00Z")),
    };

    // Create must fail for all client contexts
    await assertFails(setDoc(doc(alice(), PAYMENT_ORDER_PATH), forgedOrder));
    await assertFails(setDoc(doc(bob(), PAYMENT_ORDER_PATH), forgedOrder));
    await assertFails(setDoc(doc(admin(), PAYMENT_ORDER_PATH), forgedOrder));
    await assertFails(setDoc(doc(unauth(), PAYMENT_ORDER_PATH), forgedOrder));

    // Recursive wildcard must also reject nested writes beneath paymentOrders
    await assertFails(setDoc(doc(alice(), `${PAYMENT_ORDER_PATH}/receipts/fake`), { status: "paid" }));
    await assertFails(setDoc(doc(admin(), `${PAYMENT_ORDER_PATH}/receipts/fake`), { status: "paid" }));

    // Seed authoritative payment order document as Admin SDK would
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), PAYMENT_ORDER_PATH), {
        orderId: "order_1",
        userId: "alice",
        planId: "b2c_monthly",
        planName: "Aegis Pro Monthly",
        amount: 29900,
        currency: "INR",
        status: "created",
        createdAt: Timestamp.fromDate(new Date("2026-12-05T12:00:00Z")),
      });
    });

    // Update must fail for all client contexts
    await assertFails(updateDoc(doc(alice(), PAYMENT_ORDER_PATH), { status: "paid" }));
    await assertFails(updateDoc(doc(bob(), PAYMENT_ORDER_PATH), { status: "paid" }));
    await assertFails(updateDoc(doc(admin(), PAYMENT_ORDER_PATH), { status: "paid" }));
    await assertFails(updateDoc(doc(unauth(), PAYMENT_ORDER_PATH), { status: "paid" }));

    // Delete must fail for all client contexts
    await assertFails(deleteDoc(doc(alice(), PAYMENT_ORDER_PATH)));
    await assertFails(deleteDoc(doc(bob(), PAYMENT_ORDER_PATH)));
    await assertFails(deleteDoc(doc(admin(), PAYMENT_ORDER_PATH)));
    await assertFails(deleteDoc(doc(unauth(), PAYMENT_ORDER_PATH)));
  });

  it("coupons: neither authenticated nor unauthenticated clients can read or write", async () => {
    const forgedCoupon = {
      code: "AEGIS100",
      discountType: "free_month",
      durationMonths: 1,
      maxRedemptions: 100,
      currentRedemptions: 0,
      expiresAt: "2026-12-31T23:59:59Z",
      active: true,
    };

    // Create must fail for all client contexts
    await assertFails(setDoc(doc(alice(), COUPON_PATH), forgedCoupon));
    await assertFails(setDoc(doc(bob(), COUPON_PATH), forgedCoupon));
    await assertFails(setDoc(doc(admin(), COUPON_PATH), forgedCoupon));
    await assertFails(setDoc(doc(unauth(), COUPON_PATH), forgedCoupon));

    // Seed coupon document via Admin SDK bypass
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), COUPON_PATH), forgedCoupon);
    });

    // Read must fail for all client contexts (including owner, other user, client admin, unauth)
    await assertFails(getDoc(doc(alice(), COUPON_PATH)));
    await assertFails(getDoc(doc(bob(), COUPON_PATH)));
    await assertFails(getDoc(doc(admin(), COUPON_PATH)));
    await assertFails(getDoc(doc(unauth(), COUPON_PATH)));

    // Update must fail for all client contexts (prevents coupon-counter tampering)
    await assertFails(updateDoc(doc(alice(), COUPON_PATH), { currentRedemptions: 0 }));
    await assertFails(updateDoc(doc(bob(), COUPON_PATH), { maxRedemptions: 999999 }));
    await assertFails(updateDoc(doc(admin(), COUPON_PATH), { currentRedemptions: 0 }));
    await assertFails(updateDoc(doc(unauth(), COUPON_PATH), { active: false }));

    // Delete must fail for all client contexts
    await assertFails(deleteDoc(doc(alice(), COUPON_PATH)));
    await assertFails(deleteDoc(doc(bob(), COUPON_PATH)));
    await assertFails(deleteDoc(doc(admin(), COUPON_PATH)));
    await assertFails(deleteDoc(doc(unauth(), COUPON_PATH)));
  });
});

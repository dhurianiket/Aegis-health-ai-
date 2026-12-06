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
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type DocumentData,
  type UpdateData,
} from "firebase/firestore";

const hasEmulator = !!process.env.FIRESTORE_EMULATOR_HOST;
const DAY = 24 * 60 * 60 * 1000;
const MSG_PATH = "users/alice/profiles/p1/specialistChats/cardiologist/messages/m1";
const CONSENT_PATH = "users/alice/profiles/p1/consents/specialist_lounge_ai";
const HOME_VITALS_PATH = "users/alice/profiles/p1/homeVitals/entry_1";
const SUBSCRIPTION_PATH = "users/alice/subscription/main";
const PAYMENT_ORDER_PATH = "users/alice/paymentOrders/order_1";
const INBOUND_LAB_PATH = "users/alice/inboundLabReports/lab_1234567890abcdef1234567890ab";
const COUPON_PATH = "coupons/AEGIS100";

function validInboundLabDelivery(overrides: Record<string, unknown> = {}) {
  return {
    deliveryId: "lab_1234567890abcdef1234567890ab",
    partnerId: "metropolis_nabl",
    externalOrderId: "ORD-2026-9981",
    profileId: "Myself",
    labName: "Metropolis Healthcare",
    nablAccreditationId: "MC-2139",
    reportTitle: "Comprehensive Metabolic Panel",
    reportDate: "2026-12-05",
    biomarkers: [
      {
        name: "HbA1c",
        value: 5.8,
        unit: "%",
        referenceRange: "4.0-5.6",
        loincCode: "4548-4",
        flag: "high",
      },
    ],
    biomarkerCount: 1,
    payloadSha256: "b".repeat(64),
    signatureVerified: true,
    status: "pending_review",
    receivedAt: Timestamp.fromDate(new Date("2026-12-05T12:00:00Z")),
    ...overrides,
  };
}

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

function validHomeVitalsEntry(overrides: Record<string, unknown> = {}) {
  return {
    recordedAt: serverTimestamp(),
    medsTaken: true,
    urgentAlertTriggered: false,
    systolicMmHg: 122,
    diastolicMmHg: 78,
    bloodGlucoseMgDl: 104,
    glucoseContext: "fasting",
    spo2Percent: 98,
    weightKg: 72.4,
    symptomTag: "Feeling well",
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

  it("inboundLabReports: owner and admin can read/query; bob and unauthenticated users cannot", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), INBOUND_LAB_PATH), validInboundLabDelivery());
    });

    await assertSucceeds(getDoc(doc(alice(), INBOUND_LAB_PATH)));
    await assertSucceeds(getDoc(doc(admin(), INBOUND_LAB_PATH)));
    await assertFails(getDoc(doc(bob(), INBOUND_LAB_PATH)));
    await assertFails(getDoc(doc(unauth(), INBOUND_LAB_PATH)));

    // Collection list / filtered queries align with owner/admin read rules
    const aliceQuery = query(
      collection(alice(), "users/alice/inboundLabReports"),
      where("status", "==", "pending_review"),
    );
    const adminQuery = query(
      collection(admin(), "users/alice/inboundLabReports"),
      where("status", "==", "pending_review"),
    );
    const bobQuery = query(
      collection(bob(), "users/alice/inboundLabReports"),
      where("status", "==", "pending_review"),
    );
    const unauthQuery = query(
      collection(unauth(), "users/alice/inboundLabReports"),
      where("status", "==", "pending_review"),
    );

    await assertSucceeds(getDocs(aliceQuery));
    await assertSucceeds(getDocs(adminQuery));
    await assertFails(getDocs(bobQuery));
    await assertFails(getDocs(unauthQuery));
  });

  it("inboundLabReports: create is denied for all client contexts (including owner & client admin) and wildcard cannot bypass", async () => {
    const forgedDelivery = validInboundLabDelivery();

    await assertFails(setDoc(doc(alice(), INBOUND_LAB_PATH), forgedDelivery));
    await assertFails(setDoc(doc(bob(), INBOUND_LAB_PATH), forgedDelivery));
    await assertFails(setDoc(doc(admin(), INBOUND_LAB_PATH), forgedDelivery));
    await assertFails(setDoc(doc(unauth(), INBOUND_LAB_PATH), forgedDelivery));

    // Recursive user wildcard must also block nested writes beneath inboundLabReports
    await assertFails(
      setDoc(doc(alice(), `${INBOUND_LAB_PATH}/overrides/bypass`), { signatureVerified: true }),
    );
    await assertFails(
      setDoc(doc(admin(), `${INBOUND_LAB_PATH}/overrides/bypass`), { signatureVerified: true }),
    );
  });

  it("inboundLabReports: owner may perform a single valid one-way status transition (pending_review -> imported | dismissed)", async () => {
    const pathImported = "users/alice/inboundLabReports/lab_imported_full";
    const pathImportedMinimal = "users/alice/inboundLabReports/lab_imported_min";
    const pathDismissed = "users/alice/inboundLabReports/lab_dismissed";
    const pathMaxDocId = "users/alice/inboundLabReports/lab_max_doc_id";

    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), pathImported), validInboundLabDelivery({ deliveryId: "lab_imported_full" }));
      await setDoc(
        doc(ctx.firestore(), pathImportedMinimal),
        validInboundLabDelivery({ deliveryId: "lab_imported_min" }),
      );
      await setDoc(doc(ctx.firestore(), pathDismissed), validInboundLabDelivery({ deliveryId: "lab_dismissed" }));
      await setDoc(doc(ctx.firestore(), pathMaxDocId), validInboundLabDelivery({ deliveryId: "lab_max_doc_id" }));
    });

    // Valid transition to imported with server timestamp + linkedDocumentId
    await assertSucceeds(
      updateDoc(doc(alice(), pathImported), {
        status: "imported",
        importedAt: serverTimestamp(),
        linkedDocumentId: "doc_hba1c_2026_01",
      }),
    );

    // Valid transition to imported without optional fields
    await assertSucceeds(updateDoc(doc(alice(), pathImportedMinimal), { status: "imported" }));

    // Valid transition to dismissed
    await assertSucceeds(updateDoc(doc(alice(), pathDismissed), { status: "dismissed" }));

    // Boundary check: linkedDocumentId of exactly 128 chars succeeds
    await assertSucceeds(
      updateDoc(doc(alice(), pathMaxDocId), {
        status: "imported",
        importedAt: serverTimestamp(),
        linkedDocumentId: "d".repeat(128),
      }),
    );

    // Re-mutating already-processed deliveries MUST fail
    await assertFails(updateDoc(doc(alice(), pathImported), { status: "dismissed" }));
    await assertFails(updateDoc(doc(alice(), pathImported), { status: "pending_review" }));
    await assertFails(updateDoc(doc(alice(), pathImported), { linkedDocumentId: "doc_repointed" }));
    await assertFails(updateDoc(doc(alice(), pathImported), { importedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(alice(), pathDismissed), { status: "imported" }));
    await assertFails(updateDoc(doc(alice(), pathDismissed), { status: "pending_review" }));
  });

  it("inboundLabReports: rejects unauthorized updates, invalid field values, schema pollution, and clinical/provenance tampering", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), INBOUND_LAB_PATH), validInboundLabDelivery());
    });

    // Non-owner, client admin, and unauthenticated users cannot update status
    await assertFails(updateDoc(doc(bob(), INBOUND_LAB_PATH), { status: "imported" }));
    await assertFails(updateDoc(doc(admin(), INBOUND_LAB_PATH), { status: "imported" }));
    await assertFails(updateDoc(doc(unauth(), INBOUND_LAB_PATH), { status: "imported" }));

    // Invalid status values / type juggling / deletion
    await assertFails(updateDoc(doc(alice(), INBOUND_LAB_PATH), { status: "pending_review", importedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(alice(), INBOUND_LAB_PATH), { status: "archived" }));
    await assertFails(updateDoc(doc(alice(), INBOUND_LAB_PATH), { status: 123 }));
    await assertFails(updateDoc(doc(alice(), INBOUND_LAB_PATH), { status: deleteField() }));

    // Invalid importedAt (client-chosen timestamp, string, null)
    await assertFails(
      updateDoc(doc(alice(), INBOUND_LAB_PATH), {
        status: "imported",
        importedAt: Timestamp.fromDate(new Date("2020-01-01T00:00:00Z")),
      }),
    );
    await assertFails(
      updateDoc(doc(alice(), INBOUND_LAB_PATH), {
        status: "imported",
        importedAt: "2026-12-05T12:00:00Z",
      }),
    );
    await assertFails(
      updateDoc(doc(alice(), INBOUND_LAB_PATH), {
        status: "imported",
        importedAt: null,
      }),
    );

    // Invalid linkedDocumentId (empty, >128 chars DoS, wrong type, null)
    await assertFails(
      updateDoc(doc(alice(), INBOUND_LAB_PATH), { status: "imported", linkedDocumentId: "" }),
    );
    await assertFails(
      updateDoc(doc(alice(), INBOUND_LAB_PATH), { status: "imported", linkedDocumentId: "x".repeat(129) }),
    );
    await assertFails(
      updateDoc(doc(alice(), INBOUND_LAB_PATH), { status: "imported", linkedDocumentId: 42 }),
    );
    await assertFails(
      updateDoc(doc(alice(), INBOUND_LAB_PATH), { status: "imported", linkedDocumentId: null }),
    );

    // Schema pollution (arbitrary extra field)
    await assertFails(
      updateDoc(doc(alice(), INBOUND_LAB_PATH), { status: "imported", extraField: "injected" }),
    );

    // Full document overwrite stripping immutable fields via setDoc MUST fail
    await assertFails(setDoc(doc(alice(), INBOUND_LAB_PATH), { status: "imported" }));

    // Every single immutable clinical & provenance field must be unmodifiable
    const immutableTamperAttempts: Array<UpdateData<DocumentData>> = [
      { status: "imported", deliveryId: "lab_spoofed" },
      { status: "imported", partnerId: "spoofed_partner" },
      { status: "imported", externalOrderId: "ORD-FAKE" },
      { status: "imported", profileId: "other_profile" },
      { status: "imported", labName: "Tampered Lab" },
      { status: "imported", nablAccreditationId: "MC-0000" },
      { status: "imported", reportTitle: "Tampered Title" },
      { status: "imported", reportDate: "2020-01-01" },
      {
        status: "imported",
        biomarkers: [{ name: "HbA1c", value: 4.5, unit: "%", flag: "normal" }],
      },
      { status: "imported", biomarkerCount: 99 },
      { status: "imported", payloadSha256: "f".repeat(64) },
      { status: "imported", signatureVerified: false },
      { status: "imported", receivedAt: serverTimestamp() },
    ];

    for (const attempt of immutableTamperAttempts) {
      await assertFails(updateDoc(doc(alice(), INBOUND_LAB_PATH), attempt));
    }
  });

  it("inboundLabReports: owner and admin can delete (DPDP Act 2023 Right to Erasure); bob and unauth cannot", async () => {
    const pathOwnerDelete = "users/alice/inboundLabReports/lab_del_owner";
    const pathAdminDelete = "users/alice/inboundLabReports/lab_del_admin";

    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), pathOwnerDelete), validInboundLabDelivery({ deliveryId: "lab_del_owner" }));
      await setDoc(doc(ctx.firestore(), pathAdminDelete), validInboundLabDelivery({ deliveryId: "lab_del_admin" }));
    });

    await assertFails(deleteDoc(doc(bob(), pathOwnerDelete)));
    await assertFails(deleteDoc(doc(unauth(), pathOwnerDelete)));

    await assertSucceeds(deleteDoc(doc(alice(), pathOwnerDelete)));
    await assertSucceeds(deleteDoc(doc(admin(), pathAdminDelete)));
  });

  it("homeVitals: owner can create valid full, minimal, float, and boundary entries; owner/admin can read & query", async () => {
    const baseCol = "users/alice/profiles/p1/homeVitals";

    // Full valid entry
    await assertSucceeds(setDoc(doc(alice(), HOME_VITALS_PATH), validHomeVitalsEntry()));
    await assertSucceeds(getDoc(doc(alice(), HOME_VITALS_PATH)));
    await assertSucceeds(getDoc(doc(admin(), HOME_VITALS_PATH)));

    // Minimal required-only entry (meds check-in only)
    await assertSucceeds(
      setDoc(doc(alice(), `${baseCol}/entry_minimal`), {
        recordedAt: serverTimestamp(),
        medsTaken: true,
        urgentAlertTriggered: false,
      }),
    );

    // All allowed glucoseContext enum values + floats
    await assertSucceeds(
      setDoc(
        doc(alice(), `${baseCol}/entry_post_meal`),
        validHomeVitalsEntry({
          bloodGlucoseMgDl: 142.5,
          glucoseContext: "post_meal",
          spo2Percent: 98.5,
          weightKg: 68.75,
        }),
      ),
    );
    await assertSucceeds(
      setDoc(
        doc(alice(), `${baseCol}/entry_random`),
        validHomeVitalsEntry({
          glucoseContext: "random",
          urgentAlertTriggered: true,
        }),
      ),
    );

    // Exact physiological lower boundaries
    await assertSucceeds(
      setDoc(doc(alice(), `${baseCol}/entry_min_bounds`), {
        recordedAt: serverTimestamp(),
        medsTaken: false,
        urgentAlertTriggered: true,
        systolicMmHg: 60,
        diastolicMmHg: 35,
        bloodGlucoseMgDl: 30,
        glucoseContext: "fasting",
        spo2Percent: 70,
        weightKg: 20,
        symptomTag: "",
      }),
    );

    // Exact physiological upper boundaries + 80-char symptomTag ceiling
    await assertSucceeds(
      setDoc(doc(alice(), `${baseCol}/entry_max_bounds`), {
        recordedAt: serverTimestamp(),
        medsTaken: true,
        urgentAlertTriggered: true,
        systolicMmHg: 260,
        diastolicMmHg: 160,
        bloodGlucoseMgDl: 600,
        glucoseContext: "post_meal",
        spo2Percent: 100,
        weightKg: 250,
        symptomTag: "s".repeat(80),
      }),
    );

    // Collection queries align with owner/admin read rules
    const aliceQuery = query(
      collection(alice(), baseCol),
      orderBy("recordedAt", "desc"),
      limit(30),
    );
    const adminQuery = query(
      collection(admin(), baseCol),
      where("urgentAlertTriggered", "==", true),
    );
    const bobQuery = query(collection(bob(), baseCol), orderBy("recordedAt", "desc"), limit(30));
    const unauthQuery = query(collection(unauth(), baseCol), orderBy("recordedAt", "desc"), limit(30));

    await assertSucceeds(getDocs(aliceQuery));
    await assertSucceeds(getDocs(adminQuery));
    await assertFails(getDocs(bobQuery));
    await assertFails(getDocs(unauthQuery));
  });

  it("homeVitals: rejects physiological out-of-range values, invalid enums, and oversized symptomTag", async () => {
    const db = alice();
    const outOfRangePayloads: Array<Record<string, unknown>> = [
      // systolicMmHg bounds: 60..260
      validHomeVitalsEntry({ systolicMmHg: 59 }),
      validHomeVitalsEntry({ systolicMmHg: 0 }),
      validHomeVitalsEntry({ systolicMmHg: -10 }),
      validHomeVitalsEntry({ systolicMmHg: 261 }),
      validHomeVitalsEntry({ systolicMmHg: 999 }),
      // diastolicMmHg bounds: 35..160
      validHomeVitalsEntry({ diastolicMmHg: 34 }),
      validHomeVitalsEntry({ diastolicMmHg: 0 }),
      validHomeVitalsEntry({ diastolicMmHg: -5 }),
      validHomeVitalsEntry({ diastolicMmHg: 161 }),
      validHomeVitalsEntry({ diastolicMmHg: 500 }),
      // bloodGlucoseMgDl bounds: 30..600
      validHomeVitalsEntry({ bloodGlucoseMgDl: 5 }),
      validHomeVitalsEntry({ bloodGlucoseMgDl: 29 }),
      validHomeVitalsEntry({ bloodGlucoseMgDl: 0 }),
      validHomeVitalsEntry({ bloodGlucoseMgDl: -1 }),
      validHomeVitalsEntry({ bloodGlucoseMgDl: 601 }),
      validHomeVitalsEntry({ bloodGlucoseMgDl: 1500 }),
      // spo2Percent bounds: 70..100
      validHomeVitalsEntry({ spo2Percent: 69 }),
      validHomeVitalsEntry({ spo2Percent: 0 }),
      validHomeVitalsEntry({ spo2Percent: -1 }),
      validHomeVitalsEntry({ spo2Percent: 100.1 }),
      validHomeVitalsEntry({ spo2Percent: 105 }),
      // weightKg bounds: 20..250
      validHomeVitalsEntry({ weightKg: 19.9 }),
      validHomeVitalsEntry({ weightKg: 0 }),
      validHomeVitalsEntry({ weightKg: -5 }),
      validHomeVitalsEntry({ weightKg: 250.1 }),
      validHomeVitalsEntry({ weightKg: 999 }),
      // glucoseContext allowlist
      validHomeVitalsEntry({ glucoseContext: "bedtime" }),
      validHomeVitalsEntry({ glucoseContext: "" }),
      validHomeVitalsEntry({ glucoseContext: 123 }),
      validHomeVitalsEntry({ glucoseContext: null }),
      // symptomTag DoS ceiling (>80 chars) & wrong types
      validHomeVitalsEntry({ symptomTag: "x".repeat(81) }),
      validHomeVitalsEntry({ symptomTag: 42 }),
      validHomeVitalsEntry({ symptomTag: null }),
    ];

    for (let i = 0; i < outOfRangePayloads.length; i += 1) {
      await assertFails(
        setDoc(doc(db, `users/alice/profiles/p1/homeVitals/bad_range_${i}`), outOfRangePayloads[i]),
      );
    }
  });

  it("homeVitals: rejects client-forged recordedAt, missing required fields, type juggling, and schema pollution", async () => {
    const db = alice();

    // Client-forged recordedAt (past, future, string, null)
    await assertFails(
      setDoc(
        doc(db, "users/alice/profiles/p1/homeVitals/forged_past"),
        validHomeVitalsEntry({ recordedAt: Timestamp.fromDate(new Date("2020-01-01T00:00:00Z")) }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "users/alice/profiles/p1/homeVitals/forged_future"),
        validHomeVitalsEntry({ recordedAt: Timestamp.fromDate(new Date("2030-01-01T00:00:00Z")) }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "users/alice/profiles/p1/homeVitals/forged_str"),
        validHomeVitalsEntry({ recordedAt: "2026-12-06T00:00:00Z" }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "users/alice/profiles/p1/homeVitals/forged_null"),
        validHomeVitalsEntry({ recordedAt: null }),
      ),
    );

    // Missing required fields
    const { recordedAt: _noTs, ...missingRecordedAt } = validHomeVitalsEntry();
    const { medsTaken: _noMeds, ...missingMedsTaken } = validHomeVitalsEntry();
    const { urgentAlertTriggered: _noAlert, ...missingUrgentAlert } = validHomeVitalsEntry();
    await assertFails(setDoc(doc(db, "users/alice/profiles/p1/homeVitals/no_ts"), missingRecordedAt));
    await assertFails(setDoc(doc(db, "users/alice/profiles/p1/homeVitals/no_meds"), missingMedsTaken));
    await assertFails(setDoc(doc(db, "users/alice/profiles/p1/homeVitals/no_alert"), missingUrgentAlert));

    // Type juggling on required booleans & optional numbers
    await assertFails(
      setDoc(doc(db, "users/alice/profiles/p1/homeVitals/bad_bool_1"), validHomeVitalsEntry({ medsTaken: "true" })),
    );
    await assertFails(
      setDoc(doc(db, "users/alice/profiles/p1/homeVitals/bad_bool_2"), validHomeVitalsEntry({ medsTaken: 1 })),
    );
    await assertFails(
      setDoc(
        doc(db, "users/alice/profiles/p1/homeVitals/bad_bool_3"),
        validHomeVitalsEntry({ urgentAlertTriggered: "false" }),
      ),
    );
    await assertFails(
      setDoc(doc(db, "users/alice/profiles/p1/homeVitals/bad_num_1"), validHomeVitalsEntry({ systolicMmHg: "120" })),
    );
    await assertFails(
      setDoc(doc(db, "users/alice/profiles/p1/homeVitals/bad_num_2"), validHomeVitalsEntry({ systolicMmHg: null })),
    );
    await assertFails(
      setDoc(doc(db, "users/alice/profiles/p1/homeVitals/bad_num_3"), validHomeVitalsEntry({ diastolicMmHg: "80" })),
    );
    await assertFails(
      setDoc(doc(db, "users/alice/profiles/p1/homeVitals/bad_num_4"), validHomeVitalsEntry({ bloodGlucoseMgDl: null })),
    );
    await assertFails(
      setDoc(doc(db, "users/alice/profiles/p1/homeVitals/bad_num_5"), validHomeVitalsEntry({ spo2Percent: "98" })),
    );
    await assertFails(
      setDoc(doc(db, "users/alice/profiles/p1/homeVitals/bad_num_6"), validHomeVitalsEntry({ weightKg: "72" })),
    );

    // Schema pollution (arbitrary extra fields)
    await assertFails(
      setDoc(
        doc(db, "users/alice/profiles/p1/homeVitals/polluted_1"),
        validHomeVitalsEntry({ extraField: "injected" }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "users/alice/profiles/p1/homeVitals/polluted_2"),
        validHomeVitalsEntry({ notes: "unvalidated blob" }),
      ),
    );
  });

  it("homeVitals: entries are append-only immutable (no update/overwrite) and recursive wildcard cannot bypass", async () => {
    await assertSucceeds(setDoc(doc(alice(), HOME_VITALS_PATH), validHomeVitalsEntry()));

    // Partial updates denied for all client contexts (including owner and client admin)
    await assertFails(updateDoc(doc(alice(), HOME_VITALS_PATH), { systolicMmHg: 118 }));
    await assertFails(updateDoc(doc(alice(), HOME_VITALS_PATH), { symptomTag: "edited" }));
    await assertFails(updateDoc(doc(alice(), HOME_VITALS_PATH), { urgentAlertTriggered: true }));
    await assertFails(updateDoc(doc(admin(), HOME_VITALS_PATH), { systolicMmHg: 118 }));
    await assertFails(updateDoc(doc(bob(), HOME_VITALS_PATH), { systolicMmHg: 118 }));
    await assertFails(updateDoc(doc(unauth(), HOME_VITALS_PATH), { systolicMmHg: 118 }));

    // Full document overwrite via setDoc on an existing document evaluates `update` and MUST fail
    await assertFails(setDoc(doc(alice(), HOME_VITALS_PATH), validHomeVitalsEntry({ systolicMmHg: 115 })));
    await assertFails(setDoc(doc(admin(), HOME_VITALS_PATH), validHomeVitalsEntry({ systolicMmHg: 115 })));

    // Client admin cannot create patient home vitals (wildcard must not re-allow)
    await assertFails(
      setDoc(doc(admin(), "users/alice/profiles/p1/homeVitals/admin_forged"), validHomeVitalsEntry()),
    );

    // Recursive user wildcard must block nested subcollection writes beneath homeVitals
    await assertFails(
      setDoc(doc(alice(), `${HOME_VITALS_PATH}/overrides/bypass`), { systolicMmHg: 999 }),
    );
    await assertFails(
      setDoc(doc(admin(), `${HOME_VITALS_PATH}/overrides/bypass`), { systolicMmHg: 999 }),
    );
  });

  it("homeVitals: blocks cross-tenant read/write/delete and allows owner & admin DPDP deletion", async () => {
    const pathOwnerDel = "users/alice/profiles/p1/homeVitals/entry_del_owner";
    const pathAdminDel = "users/alice/profiles/p1/homeVitals/entry_del_admin";

    await assertSucceeds(setDoc(doc(alice(), pathOwnerDel), validHomeVitalsEntry()));
    await assertSucceeds(setDoc(doc(alice(), pathAdminDel), validHomeVitalsEntry()));

    // Cross-tenant & unauthenticated reads, creates, and deletes MUST fail
    await assertFails(getDoc(doc(bob(), pathOwnerDel)));
    await assertFails(getDoc(doc(unauth(), pathOwnerDel)));
    await assertFails(
      setDoc(doc(bob(), "users/alice/profiles/p1/homeVitals/entry_bob_forged"), validHomeVitalsEntry()),
    );
    await assertFails(
      setDoc(doc(unauth(), "users/alice/profiles/p1/homeVitals/entry_unauth_forged"), validHomeVitalsEntry()),
    );
    await assertFails(deleteDoc(doc(bob(), pathOwnerDel)));
    await assertFails(deleteDoc(doc(unauth(), pathOwnerDel)));

    // Owner and admin DPDP Act 2023 Right to Erasure deletion MUST succeed
    await assertSucceeds(deleteDoc(doc(alice(), pathOwnerDel)));
    await assertSucceeds(deleteDoc(doc(admin(), pathAdminDel)));
  });
});

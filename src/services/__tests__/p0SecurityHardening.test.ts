import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockDeleteDoc, mockGetDoc, mockAddDoc, mockDeleteObject, mockRef, mockDoc, mockCollection } = vi.hoisted(() => ({
  mockDeleteDoc: vi.fn(),
  mockGetDoc: vi.fn(),
  mockAddDoc: vi.fn(),
  mockDeleteObject: vi.fn(),
  mockRef: vi.fn((_storage: unknown, path: string) => ({ fullPath: path })),
  mockDoc: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join("/") })),
  mockCollection: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join("/") })),
}));

vi.mock("firebase/firestore", async () => {
  const actual = await vi.importActual<typeof import("firebase/firestore")>("firebase/firestore");
  return {
    ...actual,
    doc: mockDoc,
    collection: mockCollection,
    getDoc: mockGetDoc,
    deleteDoc: mockDeleteDoc,
    addDoc: mockAddDoc,
  };
});

vi.mock("firebase/storage", () => ({
  ref: mockRef,
  deleteObject: mockDeleteObject,
}));

vi.mock("../../lib/firebase/config", () => ({
  auth: { currentUser: null },
  db: {},
  storage: {},
  functions: {},
}));

import { deleteDocumentRecord } from "../../lib/firebase/firestore";
import { generateShareLink } from "../export/qrCodeService";
import { runSafetyCheck } from "../ai/safetyGuardrail";
import {
  logSecurityEvent,
  getAuditLogs,
  clearAuditLogs,
  verifyAuditChain,
} from "../privacy/auditLogService";
import { converseBedrock, __setBedrockFetchForTests } from "../ai/bedrockService";

describe("P0 Security Hardening Regression Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    __setBedrockFetchForTests(null);
  });

  describe("1. Orphaned Firebase Storage cleanup on deleteDocumentRecord", () => {
    it("deletes owned Firebase Storage blob before removing Firestore metadata", async () => {
      mockGetDoc.mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ storagePath: "users/user-1/uploads/lab-report.pdf" }),
      });
      mockDeleteObject.mockResolvedValueOnce(undefined);
      mockDeleteDoc.mockResolvedValueOnce(undefined);

      await deleteDocumentRecord("user-1", "doc-1");

      expect(mockRef).toHaveBeenCalledWith({}, "users/user-1/uploads/lab-report.pdf");
      expect(mockDeleteObject).toHaveBeenCalledTimes(1);
      expect(mockDeleteDoc).toHaveBeenCalledTimes(1);
    });

    it("ignores local:// URLs and cross-user paths while still deleting Firestore metadata", async () => {
      mockGetDoc.mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ fileUrl: "local://cached-blob", storagePath: "users/other-user/uploads/secret.pdf" }),
      });
      mockDeleteDoc.mockResolvedValueOnce(undefined);

      await deleteDocumentRecord("user-1", "doc-2");

      expect(mockDeleteObject).not.toHaveBeenCalled();
      expect(mockDeleteDoc).toHaveBeenCalledTimes(1);
    });

    it("completes Firestore deletion gracefully when Storage object is already missing", async () => {
      mockGetDoc.mockResolvedValueOnce({
        exists: () => true,
        data: () => ({
          fileUrl: "https://firebasestorage.googleapis.com/v0/b/aegis/o/users%2Fuser-1%2Fuploads%2Fgone.pdf?alt=media",
        }),
      });
      mockDeleteObject.mockRejectedValueOnce({ code: "storage/object-not-found" });
      mockDeleteDoc.mockResolvedValueOnce(undefined);

      await deleteDocumentRecord("user-1", "doc-3");

      expect(mockDeleteObject).toHaveBeenCalledTimes(1);
      expect(mockDeleteDoc).toHaveBeenCalledTimes(1);
    });
  });

  describe("2. QR Share Link routes to /dashboard", () => {
    it("emits /dashboard?share=...&uid=... so unauthenticated clinicians reach SharedProfile", async () => {
      mockAddDoc.mockResolvedValueOnce({ id: "share-xyz" });
      const url = await generateShareLink({
        profileId: "p1",
        userId: "user-1",
        expiryHours: 24,
        dataToExpose: { meds: true, labs: true, vitals: false, notes: false },
      });
      expect(url).toBe(`${window.location.origin}/dashboard?share=share-xyz&uid=user-1`);
    });
  });

  describe("3. India Emergency Numbers & Paediatric Safety Guardrail", () => {
    it("accepts India 112/108 emergency disclaimer and appends 112/108 when missing", () => {
      const ok = runSafetyCheck("Monitor blood pressure closely. In case of emergency, call 112 immediately.");
      expect(ok.passed).toBe(true);

      const fallback = runSafetyCheck("Your HbA1c is 7.2%.");
      expect(fallback.passed).toBe(false);
      expect(fallback.modifiedContent).toContain("112 or 108");
    });

    it("appends DPDP paediatric safety notice when isMinor is true", () => {
      const res = runSafetyCheck("Fever has persisted for 2 days. Not a medical diagnosis.", { isMinor: true });
      expect(res.modifiedContent).toContain("PAEDIATRIC SAFETY NOTICE");
    });
  });

  describe("4. Cryptographic Hash-Chained Audit Logs (No Fake 127.0.0.1)", () => {
    it("chains consecutive audit entries via previousHash and detects tampering", async () => {
      clearAuditLogs();
      const first = await logSecurityEvent("VAULT_UNLOCKED", "Initial unlock", "user-1");
      const second = await logSecurityEvent("FHIR_EXPORT", "Exported FHIR R4 bundle", "user-1");

      expect(first.ipAddressHash).not.toContain("127.0.0.1");
      expect(second.previousHash).toBe(first.sha256Checksum);

      const logs = getAuditLogs();
      expect(await verifyAuditChain(logs)).toBe(true);

      // Tamper with details in the latest entry and confirm chain fails verification
      const tampered = [{ ...logs[0], details: "Tampered payload" }, ...logs.slice(1)];
      expect(await verifyAuditChain(tampered)).toBe(false);
    });
  });

  describe("5. Bedrock Mantle OpenAI Response Extraction", () => {
    it("extracts text cleanly from OpenAI-compatible choices[0].message.content responses", async () => {
      __setBedrockFetchForTests(
        vi.fn().mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            choices: [{ message: { content: '{"biomarkers":[]}' } }],
            usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 },
          }),
        }) as unknown as typeof fetch,
      );

      const result = await converseBedrock({
        messages: [{ role: "user", content: [{ text: "Parse report" }] }],
      });
      expect(result.text).toBe('{"biomarkers":[]}');
    });
  });
});

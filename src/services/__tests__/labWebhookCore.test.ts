import { createHmac } from "node:crypto";
import { describe, it, expect } from "vitest";
import {
  deriveInboundLabDeliveryId,
  validateInboundLabPayload,
  verifyLabWebhookHmac,
} from "../../../functions/src/labWebhookCore";

describe("Inbound NABL Lab Webhook Core (labWebhookCore)", () => {
  const secret = "test-nabl-webhook-secret-2026";
  const validPayload = {
    partnerId: "metropolis-mumbai",
    externalOrderId: "MET-2026-99481",
    userId: "uid_patient_123456",
    profileId: "Myself",
    labName: "Metropolis Healthcare Mumbai",
    nablAccreditationId: "MC-2145",
    reportTitle: "Comprehensive Metabolic & Thyroid Panel",
    reportDate: "2026-12-05",
    biomarkers: [
      {
        name: "HbA1c",
        value: 6.4,
        unit: "%",
        referenceRange: "4.0 - 5.6",
        loincCode: "4548-4",
        flag: "high",
      },
      {
        name: "Serum Creatinine",
        value: 1.05,
        unit: "mg/dL",
        referenceRange: "0.7 - 1.3",
        loincCode: "2160-0",
        flag: "normal",
      },
    ],
  };

  it("verifies timestamped HMAC-SHA256 signatures and rejects replayed/expired timestamps", () => {
    const rawBody = JSON.stringify(validPayload);
    const nowMs = 1_765_000_000_000;
    const tsSec = String(Math.floor(nowMs / 1000));
    const sig = createHmac("sha256", secret).update(`${tsSec}.${rawBody}`).digest("hex");

    expect(
      verifyLabWebhookHmac({
        rawBody,
        signatureHeader: `sha256=${sig}`,
        timestampHeader: tsSec,
        secret,
        nowMs,
      }),
    ).toEqual({ valid: true });

    // Stale timestamp (> 5 minutes old) must fail replay protection
    const staleTs = String(Math.floor(nowMs / 1000) - 600);
    const staleSig = createHmac("sha256", secret).update(`${staleTs}.${rawBody}`).digest("hex");
    const staleResult = verifyLabWebhookHmac({
      rawBody,
      signatureHeader: staleSig,
      timestampHeader: staleTs,
      secret,
      nowMs,
    });
    expect(staleResult.valid).toBe(false);
    expect(staleResult.reason).toBe("timestamp_expired");
  });

  it("supports legacy raw-body X-Lab-Signature-256 HMAC verification and rejects tampering", () => {
    const rawBody = JSON.stringify(validPayload);
    const sig = createHmac("sha256", secret).update(rawBody).digest("hex");

    expect(
      verifyLabWebhookHmac({ rawBody, signatureHeader: sig, secret }).valid,
    ).toBe(true);
    expect(
      verifyLabWebhookHmac({ rawBody: rawBody + " ", signatureHeader: sig, secret }).valid,
    ).toBe(false);
  });

  it("validates partner payloads, produces deterministic deliveryId, and blocks prototype pollution", () => {
    const res = validateInboundLabPayload(validPayload);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.deliveryId).toBe(
        deriveInboundLabDeliveryId("metropolis-mumbai", "MET-2026-99481"),
      );
      expect(res.data.nablAccreditationId).toBe("MC-2145");
      expect(res.data.biomarkers).toHaveLength(2);
      expect(res.data.payloadSha256).toMatch(/^[a-f0-9]{64}$/);
    }

    // Prototype pollution guard
    const malicious = JSON.parse('{"__proto__":{"isAdmin":true},"partnerId":"evil","externalOrderId":"1","userId":"uid_123456","biomarkers":[{"name":"Hb","value":12,"unit":"g/dL"}]}');
    expect(validateInboundLabPayload(malicious).ok).toBe(false);

    // Non-numeric biomarker value must fail
    const badBio = {
      ...validPayload,
      biomarkers: [{ name: "HbA1c", value: "not-a-number", unit: "%" }],
    };
    expect(validateInboundLabPayload(badBio).ok).toBe(false);
  });
});

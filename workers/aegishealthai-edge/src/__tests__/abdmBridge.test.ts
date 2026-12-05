import { describe, it, expect, beforeEach } from "vitest";
import {
  clearAbdmSessionCacheForTests,
  computeAbdmReceiptSha256,
  getAbdmGatewayStatus,
  resolveAllowedAbdmBaseUrl,
  validateAbdmConsentNotifyPayload,
  validateAbdmLinkContextPayload,
  validateAbdmOtpRequestPayload,
  validateAbdmOtpVerifyPayload,
} from "../abdmBridge";

describe("NHA ABDM v3 Gateway Bridge (abdmBridge)", () => {
  beforeEach(() => {
    clearAbdmSessionCacheForTests();
  });

  it("strictly allowlists official NHA ABDM hosts and blocks SSRF URLs", () => {
    expect(resolveAllowedAbdmBaseUrl("https://dev.abdm.gov.in")).toBe("https://dev.abdm.gov.in");
    expect(resolveAllowedAbdmBaseUrl("https://live.abdm.gov.in/extra")).toBe("https://live.abdm.gov.in");
    expect(resolveAllowedAbdmBaseUrl("http://dev.abdm.gov.in")).toBeNull();
    expect(resolveAllowedAbdmBaseUrl("https://evil.example.com")).toBeNull();
    expect(resolveAllowedAbdmBaseUrl("https://169.254.169.254")).toBeNull();
  });

  it("reports simulation mode when NHA credentials are absent and sandbox/production when configured", () => {
    expect(getAbdmGatewayStatus({}).mode).toBe("simulation");
    expect(getAbdmGatewayStatus({}).configured).toBe(false);

    const sandboxStatus = getAbdmGatewayStatus({
      ABDM_BASE_URL: "https://dev.abdm.gov.in",
      ABDM_CLIENT_ID: "SBXID_TEST",
      ABDM_CLIENT_SECRET: "secret-val",
      ABDM_CM_ID: "sbx",
    });
    expect(sandboxStatus.configured).toBe(true);
    expect(sandboxStatus.mode).toBe("sandbox");

    const prodStatus = getAbdmGatewayStatus({
      ABDM_BASE_URL: "https://live.abdm.gov.in",
      ABDM_CLIENT_ID: "PRODID_TEST",
      ABDM_CLIENT_SECRET: "secret-val",
    });
    expect(prodStatus.mode).toBe("production");
    expect(prodStatus.cmId).toBe("abdm");
  });

  it("validates M1 OTP request and verify payloads with masked targets", () => {
    const mobileOk = validateAbdmOtpRequestPayload({ authMode: "mobile", identifier: "98765-43210" });
    expect(mobileOk.ok).toBe(true);
    if (mobileOk.ok) {
      expect(mobileOk.data.maskedTarget).toBe("+91 ******3210");
    }

    const badMobile = validateAbdmOtpRequestPayload({ authMode: "mobile", identifier: "12345" });
    expect(badMobile.ok).toBe(false);

    const aadhaarOk = validateAbdmOtpRequestPayload({ authMode: "aadhaar", identifier: "1234 5678 9012" });
    expect(aadhaarOk.ok).toBe(true);
    if (aadhaarOk.ok) {
      expect(aadhaarOk.data.maskedTarget).toBe("XXXX-XXXX-9012");
    }

    const otpOk = validateAbdmOtpVerifyPayload({
      txnId: "txn-123",
      otp: "123456",
      preferredAddress: "aniket.dhuri@abdm",
    });
    expect(otpOk.ok).toBe(true);
    if (otpOk.ok) {
      expect(otpOk.data.preferredAddress).toBe("aniket.dhuri");
    }

    expect(validateAbdmOtpVerifyPayload({ txnId: "txn-123", otp: "123" }).ok).toBe(false);
  });

  it("validates M2 care-context linking and M3 consent notify payloads", async () => {
    const linkOk = validateAbdmLinkContextPayload({
      abhaAddress: "aniket.dhuri@abdm",
      careContexts: [
        { referenceNumber: "HIP-001", display: "CBC Panel", hiType: "DiagnosticReport" },
      ],
    });
    expect(linkOk.ok).toBe(true);

    const linkBadType = validateAbdmLinkContextPayload({
      abhaAddress: "aniket.dhuri@abdm",
      careContexts: [
        { referenceNumber: "HIP-001", display: "Invalid", hiType: "ArbitraryExecutable" },
      ],
    });
    expect(linkBadType.ok).toBe(false);

    const consentOk = validateAbdmConsentNotifyPayload({
      consentRequestId: "CR-2026-9481",
      action: "GRANTED",
      abhaAddress: "aniket.dhuri@abdm",
      hiuId: "HIU-APOLLO-001",
      hiTypes: ["DiagnosticReport", "Prescription"],
      dataEraseAt: "2027-01-01T00:00:00.000Z",
    });
    expect(consentOk.ok).toBe(true);

    const digest = await computeAbdmReceiptSha256(["M3_CONSENT", "CR-2026-9481", "GRANTED"]);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
  });
});

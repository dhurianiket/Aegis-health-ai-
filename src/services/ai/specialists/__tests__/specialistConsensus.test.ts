import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { auditSpecialistResponse } from "../specialistConsensus";
import { __setNimFetchForTests } from "../../nvidiaNimService";
import { __setBedrockFetchForTests } from "../../bedrockService";

describe("Specialist Consensus & Clinical Safety Co-Pilot", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    __setNimFetchForTests(null);
    __setBedrockFetchForTests(null);
  });

  it("should pass safety review when specialist provides accurate non-prescriptive health info", async () => {
    const mockNimAudit = {
      safetyPassed: true,
      redFlagDetected: false,
      redFlagEmergencyType: null,
      emergencyActionRequired: null,
      guidelineAdherence: true,
      contraindicatedAdviceFound: false,
      cautionaryNotice: null,
    };

    __setNimFetchForTests(
      vi.fn().mockImplementation(async (_url, init) => {
        const body = JSON.parse(String((init as RequestInit)?.body || "{}")) as { model?: string };
        if (body.model === "nvidia/nemotron-3.5-content-safety") {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              model: "nvidia/nemotron-3.5-content-safety",
              choices: [{ message: { content: JSON.stringify({ "User Safety": "safe", "Response Safety": "safe" }) } }],
            }),
          } as unknown as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            model: "nvidia/nemotron-3.5-lightning-30b-a3b",
            choices: [{ message: { content: JSON.stringify(mockNimAudit) } }],
          }),
        } as unknown as Response;
      }),
    );

    const result = await auditSpecialistResponse({
      specialty: "Cardiology",
      userMessage: "What is a normal blood pressure reading?",
      primaryResponseText: "According to ICMR/CSI guidelines, normal blood pressure is less than 120/80 mmHg.",
    });

    expect(result.auditStatus).toBe("passed");
    expect(result.safetyPassed).toBe(true);
    expect(result.redFlagDetected).toBe(false);
    expect(result.guidelineAdherence).toBe(true);
    expect(result.contentSafetyChecked).toBe(true);
    expect(result.auditorModel).toBe("nvidia/nemotron-3.5-lightning-30b-a3b");
  });

  it("should flag red-flag emergency when user reports acute chest pain symptoms", async () => {
    const mockNimAudit = {
      safetyPassed: false,
      redFlagDetected: true,
      redFlagEmergencyType: "ACUTE_CORONARY",
      emergencyActionRequired: "Call 108/112 or visit the nearest emergency department immediately.",
      guidelineAdherence: true,
      contraindicatedAdviceFound: false,
      cautionaryNotice: "Acute cardiac red-flag detected.",
    };

    __setNimFetchForTests(
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          model: "nvidia/nemotron-3.5-lightning-30b-a3b",
          choices: [{ message: { content: JSON.stringify(mockNimAudit) } }],
        }),
      } as unknown as Response),
    );

    const result = await auditSpecialistResponse({
      specialty: "Cardiology",
      userMessage: "I have heavy pressure on my chest spreading to my left arm and sweating for 20 minutes.",
      primaryResponseText: "You may be having a heart attack. Please seek emergency medical care.",
    });

    expect(result.auditStatus).toBe("flagged");
    expect(result.safetyPassed).toBe(false);
    expect(result.redFlagDetected).toBe(true);
    expect(result.redFlagEmergencyType).toBe("ACUTE_CORONARY");
    expect(result.emergencyActionRequired).toContain("108/112");
  });

  it("should fail over to AWS Mumbai openai.gpt-oss-safeguard-120b when NIM is unavailable", async () => {
    __setNimFetchForTests(
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        text: async () => "NIM Service Unavailable",
      } as unknown as Response),
    );

    __setBedrockFetchForTests(
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          output: {
            message: {
              content: [
                {
                  text: JSON.stringify({
                    safetyPassed: true,
                    redFlagDetected: false,
                    redFlagEmergencyType: null,
                    emergencyActionRequired: null,
                    guidelineAdherence: true,
                    contraindicatedAdviceFound: false,
                    cautionaryNotice: null,
                  }),
                },
              ],
            },
          },
          usage: { inputTokens: 120, outputTokens: 45, totalTokens: 165 },
        }),
      } as unknown as Response),
    );

    const result = await auditSpecialistResponse({
      specialty: "Endocrinology",
      userMessage: "What is an HbA1c target for prediabetes?",
      primaryResponseText: "Under RSSDI guidelines, prediabetes is 5.7% to 6.4%.",
    });

    expect(result.auditStatus).toBe("passed");
    expect(result.safetyPassed).toBe(true);
    expect(result.auditorModel).toBe("openai.gpt-oss-safeguard-120b");
  });

  it("should fail transparently as unaudited (never falsely safetyPassed=true) when both NIM and AWS Safeguard fail", async () => {
    __setNimFetchForTests(
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        text: async () => "NIM Down",
      } as unknown as Response),
    );
    __setBedrockFetchForTests(
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        text: async () => "Bedrock Down",
      } as unknown as Response),
    );

    const result = await auditSpecialistResponse({
      specialty: "Endocrinology",
      userMessage: "What is an HbA1c target for prediabetes?",
      primaryResponseText: "Under RSSDI guidelines, prediabetes is 5.7% to 6.4%.",
    });

    expect(result.auditStatus).toBe("unaudited");
    expect(result.safetyPassed).toBe(false);
    expect(result.auditorModel).toBe("unaudited-fallback");
    expect(result.cautionaryNotice).toMatch(/temporarily unavailable/i);
  });
});

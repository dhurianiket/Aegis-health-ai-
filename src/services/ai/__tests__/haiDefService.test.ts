import { describe, it, expect, afterEach, vi } from "vitest";
import {
  getHaiDefReadiness,
  invokeMedGemmaAudit,
  invokeTxGemmaPharmacology,
  triageMedicalImageWithMedSigLip,
  screenRespiratoryAudioWithHeAR,
  __setHaiDefFetchForTests,
} from "../haiDefService";

describe("Google HAI-DEF Client SDK (MedGemma 2, TxGemma 9B, MedSigLIP-448, HeAR)", () => {
  afterEach(() => {
    __setHaiDefFetchForTests(null);
    vi.restoreAllMocks();
  });

  it("reads and caches medgemmaConfigured, txgemmaConfigured, and medEncodersConfigured from /api/health", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: "healthy",
        medgemmaConfigured: true,
        txgemmaConfigured: true,
        medEncodersConfigured: false,
      }),
    } as unknown as Response);
    __setHaiDefFetchForTests(mockFetch as unknown as typeof fetch);

    const first = await getHaiDefReadiness();
    const second = await getHaiDefReadiness();
    expect(first.medgemmaConfigured).toBe(true);
    expect(first.txgemmaConfigured).toBe(true);
    expect(first.medEncodersConfigured).toBe(false);
    expect(second).toEqual(first);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("invokes MedGemma 2, MedSigLIP-448, and HeAR endpoints cleanly", async () => {
    __setHaiDefFetchForTests(
      vi.fn().mockImplementation(async (url: string) => {
        if (url.endsWith("/api/ai/medgemma")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              model: "google/medgemma-2-26b-a4b-it",
              mode: "clinical_audit",
              text: "HbA1c trajectory improved; discuss maintenance with physician.",
              deterministic_calculators: { egfr_ckd_epi_2021: { value: 59.4, unit: "mL/min/1.73m2" } },
            }),
          } as unknown as Response;
        }
        if (url.endsWith("/api/ai/txgemma")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              model: "google/txgemma-9b-chat",
              quant: "Q6_K",
              mode: "drug_lab_safety",
              text: "Metformin relies on renal clearance; discuss periodic eGFR monitoring with your physician.",
              deterministic_flags: [
                {
                  id: "metformin_renal_review",
                  severity: "high",
                  title: "Metformin & Kidney Filtration Check",
                  mechanism: "Reduced eGFR increases Metformin accumulation risk.",
                  clinician_question: "Does my eGFR warrant Metformin review?",
                },
              ],
            }),
          } as unknown as Response;
        }
        if (url.endsWith("/api/ai/med-image-triage")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              model: "google/medsiglip-448",
              modality: "chest_xray",
              findings: [{ label: "normal chest radiograph", score: 0.93 }],
            }),
          } as unknown as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            model: "google/hear",
            windows_analyzed: 5,
            embedding_dim: 512,
            embedding_l2_norm: 1.0,
            signal_quality: "good",
          }),
        } as unknown as Response;
      }),
    );

    const mg = await invokeMedGemmaAudit({
      messages: [{ role: "user", content: "Audit HbA1c 6.8%" }],
      calculatorInputs: { serum_creatinine_mg_dl: 1.4, age_years: 55, sex: "male" },
    });
    expect(mg.deterministic_calculators?.egfr_ckd_epi_2021?.value).toBe(59.4);

    const sig = await triageMedicalImageWithMedSigLip({
      imageBase64: "AAAA",
      modality: "chest_xray",
    });
    expect(sig.findings[0]?.score).toBe(0.93);

    const hear = await screenRespiratoryAudioWithHeAR({
      audioBase64: "AAAA",
      aqiIndex: 185,
    });
    expect(hear.embedding_dim).toBe(512);

    const tx = await invokeTxGemmaPharmacology({
      mode: "drug_lab_safety",
      medications: [{ name: "Metformin", dose: "500 mg" }],
      labs: [{ name: "eGFR", value: 42, unit: "mL/min/1.73m2" }],
    });
    expect(tx.model).toBe("google/txgemma-9b-chat");
    expect(tx.deterministic_flags?.[0]?.id).toBe("metformin_renal_review");
  });
});

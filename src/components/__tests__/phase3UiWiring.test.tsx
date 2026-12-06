import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ClinicalCalculatorsPanel from "../Reports/ClinicalCalculatorsPanel";
import MedicalScanTriagePanel from "../Upload/MedicalScanTriagePanel";
import RespiratoryAcousticPanel from "../Specialists/RespiratoryAcousticPanel";
import * as haiDefService from "../../services/ai/haiDefService";

vi.mock("../../services/ai/haiDefService", () => ({
  getHaiDefReadiness: vi.fn(),
  triageMedicalImageWithMedSigLip: vi.fn(),
  invokeMedGemmaAudit: vi.fn(),
  screenRespiratoryAudioWithHeAR: vi.fn(),
}));

describe("Phase 3 Live AI & Deterministic Clinical Calculators UI Wiring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(haiDefService.getHaiDefReadiness).mockResolvedValue({
      medgemmaConfigured: true,
      txgemmaConfigured: true,
      medEncodersConfigured: true,
      checkedAt: Date.now(),
    });
  });

  it("ClinicalCalculatorsPanel auto-extracts Indian lab units and computes eGFR, FIB-4, HOMA-IR, and ICMR BMI", async () => {
    const sampleReports = [
      {
        extractedData: {
          observations: [
            { marker: "Serum Creatinine", value: "1.4", unit: "mg/dL" },
            { marker: "SGOT (AST)", value: "42", unit: "U/L" },
            { marker: "SGPT (ALT)", value: "49", unit: "U/L" },
            { marker: "Platelet Count", value: "1.85", unit: "lakhs/cumm" },
            { marker: "Fasting Glucose", value: "110", unit: "mg/dL" },
            { marker: "Fasting Insulin", value: "14.2", unit: "uIU/mL" },
          ],
        },
      },
    ];

    render(
      <ClinicalCalculatorsPanel
        reports={sampleReports}
        profile={{ age: 55, sex: "male", weightKg: 74, heightCm: 170 }}
      />,
    );

    expect(screen.getByTestId("calc-card-egfr").textContent).toContain("59.4");
    expect(screen.getByTestId("calc-card-fib4").textContent).toContain("1.78");
    expect(screen.getByTestId("calc-card-homair").textContent).toContain("3.86");
    expect(screen.getByTestId("calc-card-bmi").textContent).toContain("25.6");
    expect(screen.getByTestId("calc-card-bmi").textContent).toContain("Obesity Class I");

    // Interactive edit updates eGFR live (142 * 1 * 0.9938^55 = 100.9)
    const scrInput = screen.getByLabelText(/Serum Creatinine/i);
    fireEvent.change(scrInput, { target: { value: "0.9" } });
    expect(screen.getByTestId("calc-card-egfr").textContent).toContain("100.9");
  });

  it("MedicalScanTriagePanel invokes MedSigLIP-448 & MedGemma 2 and displays findings, longitudinal similarity, and disclaimer", async () => {
    vi.mocked(haiDefService.triageMedicalImageWithMedSigLip).mockResolvedValue({
      model: "/opt/models/medsiglip-448",
      modality: "chest_xray",
      findings: [
        { label: "normal chest radiograph without acute cardiopulmonary abnormality", score: 0.84 },
        { label: "cardiomegaly or enlarged cardiac silhouette", score: 0.16 },
      ],
      longitudinal_similarity: 0.985,
      latency_ms: 62,
      disclaimer: "Zero-shot visual triage indicator only — NOT a radiology diagnosis.",
    });

    vi.mocked(haiDefService.invokeMedGemmaAudit).mockResolvedValue({
      model: "google/medgemma-2-26B-A4B-it",
      mode: "imaging_triage",
      text: "Clear lung fields observed; discuss follow-up interval with your pulmonologist.",
      deterministic_calculators: { egfr_ckd_epi_2021: { value: 59.4, unit: "mL/min/1.73m2" } },
      phiRedactionsApplied: 1,
      latency_ms: 2100,
      disclaimer: "AI clinical decision support synthesis only — verify with a registered medical practitioner.",
    });

    render(<MedicalScanTriagePanel />);

    await waitFor(() => {
      expect(screen.getByText(/L4 GPU Ready/i)).toBeTruthy();
    });

    const primaryInput = screen.getByLabelText(/Upload primary medical scan image/i);
    const baselineInput = screen.getByLabelText(/Upload prior baseline medical scan image/i);
    const fakePng = new File(["fake-png-bytes"], "cxr-latest.png", { type: "image/png" });
    const fakeBase = new File(["fake-base-bytes"], "cxr-prior.png", { type: "image/png" });

    fireEvent.change(primaryInput, { target: { files: [fakePng] } });
    fireEvent.change(baselineInput, { target: { files: [fakeBase] } });

    await waitFor(() => {
      expect(screen.getByText("cxr-latest.png")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Run Full Scan Analysis/i }));

    await waitFor(() => {
      expect(screen.getByTestId("medsiglip-results")).toBeTruthy();
      expect(screen.getByTestId("medgemma-results")).toBeTruthy();
    });

    expect(screen.getByTestId("medsiglip-results").textContent).toContain("98.5%");
    expect(screen.getByTestId("medsiglip-results").textContent).toContain("84%");
    expect(screen.getByTestId("medgemma-results").textContent).toContain("Clear lung fields observed");
    expect(screen.getByTestId("medgemma-results").textContent).toContain("59.4 mL/min/1.73m2");
    expect(screen.getByTestId("medgemma-results").textContent).toContain("PHI Scrubbed (1)");
  });

  it("RespiratoryAcousticPanel uploads a WAV clip with AQI 180 and renders HeAR 512-dim result and 112/108 links", async () => {
    vi.mocked(haiDefService.screenRespiratoryAudioWithHeAR).mockResolvedValue({
      model: "/opt/models/hear",
      windows_analyzed: 1,
      embedding_dim: 512,
      embedding_l2_norm: 171.06,
      signal_quality: "good",
      aqi_advisory: "Elevated ambient AQI detected — minimize outdoor exertion and consider N95 protection if symptomatic.",
      latency_ms: 261,
      disclaimer: "Respiratory acoustic wellness indicator only — NOT a medical diagnosis.",
    });

    render(<RespiratoryAcousticPanel defaultOpen />);

    const aqiInput = screen.getByLabelText(/Local AQI Index/i);
    fireEvent.change(aqiInput, { target: { value: "180" } });

    const audioInput = screen.getByLabelText(/Upload respiratory audio clip/i);
    const wavFile = new File(["RIFFtestWAVE"], "cough-clip.wav", { type: "audio/wav" });
    fireEvent.change(audioInput, { target: { files: [wavFile] } });

    await waitFor(() => {
      expect(screen.getByTestId("hear-results")).toBeTruthy();
    });

    expect(haiDefService.screenRespiratoryAudioWithHeAR).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: "audio/wav", aqiIndex: 180 }),
    );
    expect(screen.getByTestId("hear-results").textContent).toContain("512-dim HeAR Embedding");
    expect(screen.getByTestId("hear-results").textContent).toContain("Signal Quality: good");
    expect(screen.getByTestId("hear-results").textContent).toContain("Elevated ambient AQI detected");
    expect(screen.getByRole("link", { name: /Call 112/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Call 108/i })).toBeTruthy();
  });
});

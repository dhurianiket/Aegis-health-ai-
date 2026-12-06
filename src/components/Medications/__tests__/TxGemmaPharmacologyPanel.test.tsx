import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../services/ai/haiDefService", () => ({
  getHaiDefReadiness: vi.fn(),
  invokeTxGemmaPharmacology: vi.fn(),
}));

import * as haiDefService from "../../../services/ai/haiDefService";
import TxGemmaPharmacologyPanel from "../TxGemmaPharmacologyPanel";
import type { Medication } from "../../../types/health";
import type { LabBiomarker } from "../../../services/clinical/drugLabEngine";

const SAMPLE_MEDS: Medication[] = [
  {
    id: "m1",
    userId: "u1",
    profileId: "p1",
    genericName: "Metformin",
    brandName: "Glycomet 500",
    rxcui: "6809",
    dosage: "500 mg",
    frequency: "Once daily",
    startDate: "2026-07-01",
    endDate: null,
    prescribedFor: "Glycemic control",
    addedAt: "2026-07-01T00:00:00.000Z",
  },
  {
    id: "m2",
    userId: "u1",
    profileId: "p1",
    genericName: "Levothyroxine",
    brandName: "Thyronorm 50",
    rxcui: "10582",
    dosage: "50 mcg",
    frequency: "Morning empty stomach",
    startDate: "2026-07-01",
    endDate: null,
    prescribedFor: "Hypothyroidism",
    addedAt: "2026-07-01T00:00:00.000Z",
  },
];

const SAMPLE_LABS: LabBiomarker[] = [
  { testName: "eGFR", value: "42", numericValue: 42, unit: "mL/min/1.73m2", flag: "LOW" },
];

describe("TxGemmaPharmacologyPanel", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(haiDefService.getHaiDefReadiness).mockResolvedValue({
      medgemmaConfigured: true,
      txgemmaConfigured: true,
      medEncodersConfigured: true,
      checkedAt: Date.now(),
    });
  });

  it("invokes TxGemma 9B with active medications and labs and renders deterministic flags + synthesis", async () => {
    vi.mocked(haiDefService.invokeTxGemmaPharmacology).mockResolvedValue({
      model: "google/txgemma-9b-chat",
      quant: "Q6_K",
      mode: "drug_lab_safety",
      text: "1. Key Mechanism: Metformin is renally cleared; review eGFR trend with your physician.",
      deterministic_flags: [
        {
          id: "metformin_renal_review",
          severity: "high",
          title: "Metformin & Kidney Filtration Check",
          mechanism: "Reduced eGFR (<45) increases Metformin accumulation risk.",
          clinician_question: "Does my Metformin need review given my eGFR?",
        },
      ],
      phiRedactionsApplied: 1,
      latency_ms: 1450,
      disclaimer: "Educational pharmacology reference powered by Google HAI-DEF TxGemma 9B.",
    });

    render(
      <TxGemmaPharmacologyPanel
        medications={SAMPLE_MEDS}
        labBiomarkers={SAMPLE_LABS}
        isAuthenticated={true}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/TxGemma 9B Ready/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId("txgemma-mode-drug_lab_safety"));
    fireEvent.change(screen.getByLabelText(/Optional Pharmacology Question/i), {
      target: { value: "Is Metformin safe with eGFR 42?" },
    });
    fireEvent.click(screen.getByTestId("txgemma-run-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("txgemma-results")).toBeTruthy();
    });

    expect(haiDefService.invokeTxGemmaPharmacology).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "drug_lab_safety",
        medications: expect.arrayContaining([expect.objectContaining({ name: "Metformin", dose: "500 mg" })]),
        labs: expect.arrayContaining([expect.objectContaining({ name: "eGFR", value: 42 })]),
        question: "Is Metformin safe with eGFR 42?",
      }),
    );

    const results = screen.getByTestId("txgemma-results").textContent || "";
    expect(results).toContain("Metformin & Kidney Filtration Check");
    expect(results).toContain("PHI Scrubbed (1)");
    expect(results).toContain("1450 ms");
    expect(results).toContain("Metformin is renally cleared");
  });

  it("blocks unauthenticated guest invocations with a clear sign-in notice", async () => {
    render(
      <TxGemmaPharmacologyPanel
        medications={SAMPLE_MEDS}
        labBiomarkers={SAMPLE_LABS}
        isAuthenticated={false}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/TxGemma 9B Ready/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId("txgemma-run-btn"));
    expect(await screen.findByTestId("txgemma-error")).toBeTruthy();
    expect(haiDefService.invokeTxGemmaPharmacology).not.toHaveBeenCalled();
  });
});

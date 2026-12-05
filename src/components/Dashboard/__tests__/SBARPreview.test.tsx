import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SBARPreview, normalizeSbarInput } from "../SBARPreview";
import { DEMO_SBAR, DEMO_PROFILE } from "../../../data/sandboxDemoData";

vi.mock("../../Common/RegionalAudioPlayer", () => ({
  RegionalAudioPlayer: () => null,
}));

vi.mock("../LabBookingModal", () => ({
  LabBookingModal: () => null,
}));

describe("SBARPreview — Structured DEMO_SBAR & String Resilience", () => {
  it("normalizes structured DEMO_SBAR objects into valid S-B-A-R text without throwing", () => {
    const normalized = normalizeSbarInput(DEMO_SBAR);
    expect(typeof normalized).toBe("string");
    expect(normalized).toContain("S - SITUATION");
    expect(normalized).toContain("B - BACKGROUND");
    expect(normalized).toContain("A - ASSESSMENT");
    expect(normalized).toContain("R - RECOMMENDATION");
    expect(normalized).toContain("HbA1c");
  });

  it("renders Guest Demo DEMO_SBAR cleanly without crashing into AIErrorBoundary", () => {
    render(
      <SBARPreview
        isOpen={true}
        onClose={vi.fn()}
        sbar={DEMO_SBAR}
        patientProfile={DEMO_PROFILE}
      />,
    );

    expect(screen.getAllByText(/Clinical Handover/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/multi-system health index is 86\/100/i).length).toBeGreaterThan(0);
  });

  it("renders raw markdown SBAR string payloads cleanly", () => {
    const raw = "S - SITUATION\nRoutine lipid check.\n\nB - BACKGROUND\nNo chronic meds.\n\nA - ASSESSMENT\nLDL mildly elevated.\n\nR - RECOMMENDATION\nDiscuss statin risk score with physician.";
    render(
      <SBARPreview
        isOpen={true}
        onClose={vi.fn()}
        sbar={raw}
        patientProfile={DEMO_PROFILE}
      />,
    );

    expect(screen.getAllByText(/Routine lipid check\./i).length).toBeGreaterThan(0);
  });
});

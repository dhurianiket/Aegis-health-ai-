import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import AmieIntakeWizard from "../Specialists/AmieIntakeWizard";
import DicomStudyVaultPanel from "../Upload/DicomStudyVaultPanel";

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({ user: null }),
}));

describe("Phase 4 UI Wiring (AMIE Intake Wizard & Mumbai DICOM Vault)", () => {
  it("renders AmieIntakeWizard, triggers instant Hinglish red-flag banner, and submits structured SBAR", () => {
    const onSubmit = vi.fn();
    render(
      <AmieIntakeWizard
        specialistId="cardiologist"
        specialistDisplayName="Cardiology AI Guide"
        knownConditions={["Hypertension"]}
        currentMedications={["Telmisartan 40mg"]}
        recentAbnormalLabs={["LDL: 152 mg/dL"]}
        onSubmitToSpecialist={onSubmit}
        defaultOpen
      />,
    );

    expect(screen.getByText(/AMIE Guided Clinical Intake/i)).toBeTruthy();

    // Enter Hinglish emergency symptom -> red-flag banner must trigger immediately
    const complaintBox = screen.getByPlaceholderText(/Persistent afternoon fatigue/i);
    fireEvent.change(complaintBox, { target: { value: "Seene mein dard since morning" } });
    expect(screen.getByTestId("amie-emergency-banner")).toBeTruthy();
    expect(screen.getByText(/Call 112 Emergency/i)).toBeTruthy();

    // Replace with non-emergency symptom and advance to SBAR Prep stage
    fireEvent.change(complaintBox, { target: { value: "Mild ankle swelling after desk work" } });
    fireEvent.click(screen.getByRole("tab", { name: /5\. SBAR Prep/i }));

    const sendBtn = screen.getByRole("button", {
      name: /Send Structured Intake to Cardiology AI Guide/i,
    });
    fireEvent.click(sendBtn);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toContain("Mild ankle swelling after desk work");
    expect(onSubmit.mock.calls[0][0]).toContain("do NOT diagnose or prescribe");
  });

  it("renders DicomStudyVaultPanel with Mumbai asia-south1 Cloud Healthcare DICOM badge", () => {
    render(<DicomStudyVaultPanel />);
    expect(screen.getByTestId("dicom-study-vault-panel")).toBeTruthy();
    expect(screen.getByText(/Mumbai Cloud Healthcare DICOM Store/i)).toBeTruthy();
    expect(screen.getByText(/asia-south1 · Zero-IDOR/i)).toBeTruthy();
    expect(screen.getByLabelText(/Upload DICOM Part 10 study file/i)).toBeTruthy();
  });
});

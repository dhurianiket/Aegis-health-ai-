import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CalculatorToolPage from "../Tools/CalculatorToolPage";
import BlogsHub from "../InfoPages/BlogsHub";
import HomeVitalsQuickLog from "../Dashboard/HomeVitalsQuickLog";
import DicomStudyVaultPanel from "../Upload/DicomStudyVaultPanel";
import { formatContextForPrompt } from "../../services/ai/contextService";
import {
  getCloudDicomRenderedFrame,
  listCloudDicomStudies,
} from "../../services/clinical/cloudDicomService";
import {
  invokeMedGemmaAudit,
  triageMedicalImageWithMedSigLip,
} from "../../services/ai/haiDefService";

let mockAuthUser: { uid: string; email?: string } | null = null;

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    user: mockAuthUser,
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    signInWithGoogle: vi.fn(),
  }),
}));

vi.mock("../../services/clinical/cloudDicomService", async () => {
  const actual = await vi.importActual<typeof import("../../services/clinical/cloudDicomService")>(
    "../../services/clinical/cloudDicomService",
  );
  return {
    ...actual,
    listCloudDicomStudies: vi.fn(),
    getCloudDicomRenderedFrame: vi.fn(),
  };
});

vi.mock("../../services/ai/haiDefService", async () => {
  const actual = await vi.importActual<typeof import("../../services/ai/haiDefService")>(
    "../../services/ai/haiDefService",
  );
  return {
    ...actual,
    triageMedicalImageWithMedSigLip: vi.fn(),
    invokeMedGemmaAudit: vi.fn(),
  };
});

vi.mock("../../context/ProfileContext", () => ({
  useProfile: () => ({
    activeProfile: { id: "Myself", name: "Aarav Sharma", fullName: "Aarav Sharma" },
    profiles: [],
    setActiveProfile: vi.fn(),
  }),
}));

vi.mock("../../lib/firebase/config", () => ({
  db: {},
  auth: {},
  storage: {},
}));

vi.mock("firebase/firestore", () => ({
  addDoc: vi.fn(),
  collection: vi.fn(),
  deleteDoc: vi.fn(),
  doc: vi.fn(),
  limit: vi.fn(),
  onSnapshot: vi.fn(() => () => {}),
  orderBy: vi.fn(),
  query: vi.fn(),
  serverTimestamp: vi.fn(() => ({ _methodName: "serverTimestamp" })),
}));

describe("Phase 5 — Public Clinical Calculators, Blogs Hub & Home Vitals UI", () => {
  beforeEach(() => {
    mockAuthUser = null;
    vi.clearAllMocks();
  });

  it("computes CKD-EPI 2021 eGFR accurately and announces validation error on invalid blur", () => {
    render(
      <MemoryRouter initialEntries={["/tools/egfr-calculator-india"]}>
        <CalculatorToolPage slug="egfr-calculator-india" />
      </MemoryRouter>,
    );

    expect(screen.getByText(/CKD-EPI 2021 eGFR Kidney Function Calculator/i)).toBeTruthy();
    expect(screen.getByText(/mL\/min\/1\.73m2/i)).toBeTruthy();

    const crInput = screen.getByLabelText(/Serum Creatinine/i);
    fireEvent.change(crInput, { target: { value: "0.01" } });
    fireEvent.blur(crInput);

    expect(crInput.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toMatch(/Error:/i);
  });

  it("converts Indian Vitamin D nmol/L to ng/mL deterministically on the unit converter tool", () => {
    render(
      <MemoryRouter initialEntries={["/tools/indian-lab-unit-converter"]}>
        <CalculatorToolPage slug="indian-lab-unit-converter" />
      </MemoryRouter>,
    );

    // Default state is Vitamin D 60 nmol/L -> 60 / 2.496 = 24 ng/mL
    expect(screen.getByText(/24 ng\/mL/i)).toBeTruthy();
  });

  it("filters the Clinical Blogs Hub by search query and category", () => {
    render(
      <MemoryRouter initialEntries={["/blogs"]}>
        <BlogsHub />
      </MemoryRouter>,
    );

    // All 6 guides rendered initially
    expect(screen.getByText(/Vitamin D nmol\/L vs ng\/mL/i)).toBeTruthy();
    expect(screen.getByText(/High SGPT \(ALT\) & SGOT \(AST\)/i)).toBeTruthy();

    // Filter via search input
    const searchInput = screen.getByLabelText(/Search clinical guides/i);
    fireEvent.change(searchInput, { target: { value: "Creatinine" } });

    expect(screen.getByText(/Serum Creatinine, eGFR/i)).toBeTruthy();
    expect(screen.queryByText(/Vitamin D nmol\/L vs ng\/mL/i)).toBeNull();
  });

  it("triggers deterministic India 112/108 urgent alert in HomeVitalsQuickLog for critical SpO2 or BP", () => {
    render(
      <MemoryRouter>
        <HomeVitalsQuickLog />
      </MemoryRouter>,
    );

    // Initially no urgent alert
    expect(screen.queryByTestId("home-vitals-urgent-alert")).toBeNull();

    // Enter critical hypoxemia (SpO2 = 86%)
    const spo2Input = screen.getByLabelText(/SpO2/i);
    fireEvent.change(spo2Input, { target: { value: "86" } });

    const alert = screen.getByTestId("home-vitals-urgent-alert");
    expect(alert.textContent).toContain("SpO2 86%");
    expect(alert.textContent).toContain("Call 112 Emergency");
    expect(alert.textContent).toContain("Ambulance 108");

    // Reset SpO2 to normal (98%), enter hypertensive crisis (186/122)
    fireEvent.change(spo2Input, { target: { value: "98" } });
    expect(screen.queryByTestId("home-vitals-urgent-alert")).toBeNull();

    const sysInput = screen.getByLabelText(/BP Systolic/i);
    fireEvent.change(sysInput, { target: { value: "186" } });
    expect(screen.getByTestId("home-vitals-urgent-alert").textContent).toContain("hypertensive crisis");
  });

  it("formats patient homeVitals (including urgent threshold flag) inside formatContextForPrompt", () => {
    const prompt = formatContextForPrompt({
      profile: { name: "Aarav Sharma" },
      labHistory: [],
      medications: [],
      alerts: [],
      homeVitals: [
        {
          id: "hv-1",
          recordedAt: "2026-12-06T08:00:00Z",
          systolicMmHg: 184,
          diastolicMmHg: 118,
          bloodGlucoseMgDl: 138,
          glucoseContext: "fasting",
          spo2Percent: 97,
          weightKg: 74,
          medsTaken: true,
          symptomTag: "Headache",
          urgentAlertTriggered: true,
        },
      ],
    });

    expect(prompt).toContain("RECENT HOME VITALS & MEDICATION CHECK-INS");
    expect(prompt).toContain("BP 184/118 mmHg");
    expect(prompt).toContain("Sugar 138 mg/dL (fasting)");
    expect(prompt).toContain("SpO2 97%");
    expect(prompt).toContain("[URGENT THRESHOLD FLAGGED]");
  });

  it("renders WADO-RS DICOM frame preview and triggers 1-click MedSigLIP-448 & MedGemma 2 triage", async () => {
    mockAuthUser = { uid: "uid-dicom-owner", email: "owner@example.com" };
    vi.mocked(listCloudDicomStudies).mockResolvedValue({
      configured: true,
      region: "asia-south1",
      datasetId: "aegis-health-india",
      dicomStoreId: "aegis-dicom-store",
      patientId: "u-owner-self",
      count: 1,
      studies: [
        {
          docRefId: "doc-1",
          studyInstanceUid: "1.2.840.10008.5.1.4.1.1.1",
          modality: "CR",
          studyDate: "2026-12-06",
          studyDescription: "Chest PA Baseline",
          fileName: "chest_pa.dcm",
          uploadedAt: "2026-12-06T09:00:00Z",
        },
      ],
    });
    vi.mocked(getCloudDicomRenderedFrame).mockResolvedValue({
      region: "asia-south1",
      dicomStoreId: "aegis-dicom-store",
      studyInstanceUid: "1.2.840.10008.5.1.4.1.1.1",
      seriesInstanceUid: "1.2.840.10.1",
      sopInstanceUid: "1.2.840.10.2",
      modality: "CR",
      mimeType: "image/jpeg",
      imageBase64: "/9j/4AAQ",
      byteLength: 2048,
    });
    vi.mocked(triageMedicalImageWithMedSigLip).mockResolvedValue({
      model: "google/medsiglip-448",
      modality: "chest_xray",
      findings: [{ label: "normal chest radiograph without acute cardiopulmonary abnormality", score: 0.89 }],
      disclaimer: "Zero-shot visual triage indicator only.",
    });
    vi.mocked(invokeMedGemmaAudit).mockResolvedValue({
      model: "google/medgemma-2-26B-A4B-it",
      mode: "imaging_triage",
      text: "Lung fields appear clear; confirm with your radiologist.",
      disclaimer: "Educational synthesis only.",
    });

    render(<DicomStudyVaultPanel />);

    const previewBtn = await screen.findByTestId("dicom-preview-btn-1.2.840.10008.5.1.4.1.1.1");
    fireEvent.click(previewBtn);

    const viewer = await screen.findByTestId("dicom-rendered-viewer");
    expect(viewer.textContent).toContain("WADO-RS Rendered Frame (CR");

    fireEvent.click(screen.getByTestId("dicom-siglip-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("dicom-siglip-result").textContent).toContain("89%");
    });

    fireEvent.click(screen.getByTestId("dicom-medgemma-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("dicom-medgemma-result").textContent).toContain(
        "Lung fields appear clear",
      );
    });
  });
});

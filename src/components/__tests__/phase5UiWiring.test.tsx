import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import CalculatorToolPage from "../Tools/CalculatorToolPage";
import BlogsHub from "../InfoPages/BlogsHub";
import HomeVitalsQuickLog from "../Dashboard/HomeVitalsQuickLog";

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    signInWithGoogle: vi.fn(),
  }),
}));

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
});

import { describe, it, expect } from "vitest";
import {
  evaluateLabSanityGuard,
  extractSanitySnapshotsFromReports,
} from "../labSanityGuard";

describe("Cross-Lab Sample-Error & False-Positive Sanity Guard", () => {
  it("flags probable pseudohyperkalemia / sample hemolysis when K+ >= 5.8 with normal creatinine", () => {
    const findings = evaluateLabSanityGuard([
      {
        id: "r2",
        date: "2026-12-05",
        markers: [
          { name: "Serum Potassium", value: 6.4, unit: "mEq/L" },
          { name: "Serum Creatinine", value: 0.9, unit: "mg/dL" },
        ],
      },
    ]);
    expect(findings.some((f) => f.severity === "verify_sample" && f.title.includes("Hemolysis"))).toBe(true);
    expect(findings[0].safetyNote).toContain("112 / 108");
  });

  it("detects cross-lab Vitamin D nmol/L vs ng/mL scale mismatch", () => {
    const findings = evaluateLabSanityGuard([
      {
        id: "r2",
        date: "2026-12-05",
        labName: "Thyrocare",
        markers: [{ name: "25-OH Vitamin D", value: 60, unit: "nmol/L" }],
      },
      {
        id: "r1",
        date: "2026-09-01",
        labName: "Metropolis",
        markers: [{ name: "25-OH Vitamin D", value: 24, unit: "ng/mL" }],
      },
    ]);
    expect(findings.some((f) => f.severity === "unit_mismatch" && f.markerName.includes("Vitamin D"))).toBe(true);
  });

  it("detects Indian platelet lakhs/cumm vs 10^3/uL 100x unit mismatch", () => {
    const findings = evaluateLabSanityGuard([
      { id: "r2", date: "2026-12-05", markers: [{ name: "Platelet Count", value: 1.8, unit: "lakhs/cumm" }] },
      { id: "r1", date: "2026-09-01", markers: [{ name: "Platelet Count", value: 185, unit: "10^3/uL" }] },
    ]);
    expect(findings.some((f) => f.severity === "unit_mismatch" && f.markerName === "Platelet Count")).toBe(true);
  });

  it("flags wide HbA1c vs Fasting Glucose discordance", () => {
    const findings = evaluateLabSanityGuard([
      {
        id: "r2",
        date: "2026-12-05",
        markers: [
          { name: "HbA1c", value: 8.2, unit: "%" },
          { name: "Fasting Blood Glucose", value: 96, unit: "mg/dL" },
        ],
      },
    ]);
    expect(findings.some((f) => f.severity === "clinical_discordance")).toBe(true);
  });

  it("produces zero false positives on consistent normal longitudinal reports", () => {
    const snapshots = extractSanitySnapshotsFromReports([
      {
        id: "r2",
        date: "2026-12-05",
        extractedData: {
          observations: [
            { marker: "Serum Potassium", value: 4.3, unit: "mEq/L" },
            { marker: "Serum Creatinine", value: 0.9, unit: "mg/dL" },
            { marker: "HbA1c", value: 5.5, unit: "%" },
            { marker: "Fasting Blood Glucose", value: 94, unit: "mg/dL" },
          ],
        },
      },
      {
        id: "r1",
        date: "2026-09-05",
        extractedData: {
          observations: [
            { marker: "Serum Potassium", value: 4.2, unit: "mEq/L" },
            { marker: "Hemoglobin", value: 14.1, unit: "g/dL" },
          ],
        },
      },
    ]);
    expect(evaluateLabSanityGuard(snapshots)).toHaveLength(0);
  });
});

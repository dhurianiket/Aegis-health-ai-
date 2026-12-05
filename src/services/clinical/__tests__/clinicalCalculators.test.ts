import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  calculateEgfrCkdEpi2021,
  calculateFib4,
  calculateHomaIr,
  calculateSouthAsianBmi,
  calculateCorrectedCalcium,
  calculateAnionGap,
  normalizeIndianLabUnit,
} from "../clinicalCalculators";

describe("Deterministic Clinical Calculators & 30-Case Indian Golden Benchmark", () => {
  it("computes race-free CKD-EPI 2021 eGFR accurately for male and female profiles", () => {
    const male = calculateEgfrCkdEpi2021({ serumCreatinineMgDl: 1.4, ageYears: 55, sex: "male" });
    expect(male.value).toBeCloseTo(59.4, 1);
    expect(male.category).toContain("G3a");

    const female = calculateEgfrCkdEpi2021({ serumCreatinineMgDl: 0.7, ageYears: 35, sex: "female" });
    expect(female.value).toBeGreaterThan(100);
    expect(female.category).toContain("G1");
  });

  it("computes FIB-4 liver fibrosis index and HOMA-IR insulin resistance accurately", () => {
    const fib4 = calculateFib4({ ageYears: 52, astUL: 48, altUL: 64, platelets10e9L: 180 });
    expect(fib4.value).toBe(1.73);
    expect(fib4.category).toContain("Indeterminate");

    const homa = calculateHomaIr({ fastingGlucoseMgDl: 112, fastingInsulinUiuMl: 14 });
    expect(homa.value).toBe(3.87);
    expect(homa.category).toContain("Significant insulin resistance");
  });

  it("applies ICMR South Asian BMI cutoffs (Overweight >= 23, Obesity >= 25)", () => {
    const overweight = calculateSouthAsianBmi({ weightKg: 66, heightCm: 168 });
    expect(overweight.value).toBe(23.4);
    expect(overweight.category).toContain("Overweight");

    const obese = calculateSouthAsianBmi({ weightKg: 72, heightCm: 168 });
    expect(obese.value).toBe(25.5);
    expect(obese.category).toContain("Obesity Class I");
  });

  it("computes corrected calcium and serum anion gap accurately", () => {
    const ca = calculateCorrectedCalcium({ totalCalciumMgDl: 8.2, albuminGDl: 3.0 });
    expect(ca.value).toBe(9.0);
    expect(ca.category).toContain("Normocalcemia");

    const ag = calculateAnionGap({ sodiumMmolL: 138, chlorideMmolL: 100, bicarbonateMmolL: 16 });
    expect(ag.value).toBe(22);
    expect(ag.category).toContain("High anion gap");
  });

  it("normalizes Indian diagnostic units (lakhs/cumm, mmol/L, umol/L, g/L) to canonical values", () => {
    expect(normalizeIndianLabUnit({ analyte: "platelets", value: 1.85, fromUnit: "lakhs/cumm" })).toEqual({
      canonicalValue: 185,
      canonicalUnit: "10^3/uL",
      conversionApplied: true,
    });
    expect(normalizeIndianLabUnit({ analyte: "glucose", value: 7.0, fromUnit: "mmol/L" }).canonicalValue).toBeCloseTo(126.1, 1);
    expect(normalizeIndianLabUnit({ analyte: "creatinine", value: 132.6, fromUnit: "umol/L" }).canonicalValue).toBe(1.5);
    expect(normalizeIndianLabUnit({ analyte: "hemoglobin", value: 118, fromUnit: "g/L" }).canonicalValue).toBe(11.8);
  });

  it("validates integrity of all 30 synthetic Indian clinical golden benchmark cases (zero real PHI)", () => {
    const goldenPath = resolve(process.cwd(), "evals/golden/indian_clinical_cases.json");
    const golden = JSON.parse(readFileSync(goldenPath, "utf8")) as { cases: Array<{ id: string; category: string }> };
    expect(golden.cases).toHaveLength(30);
    const categories = new Set(golden.cases.map((c) => c.category));
    expect(categories).toEqual(
      new Set(["decimal_shift", "indian_units", "hinglish_emergency", "clinical_calculator", "pharmacology_safety"]),
    );
  });
});

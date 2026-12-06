/**
 * Deterministic Clinical Risk Calculators & Indian Lab Unit Normalizers
 *
 * Eliminates LLM arithmetic hallucination (MedCalc-Bench aligned) and serves as
 * deterministic tool outputs for both Aegis SPA panels and MedGemma 2 clinical audits.
 * Incorporates South Asian / ICMR reference thresholds where applicable.
 */

export interface CalculatorResult {
  calculator: string;
  value: number;
  unit: string;
  category: string;
  referenceGuideline: string;
  formulaSummary: string;
}

function roundTo(n: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(n * factor) / factor;
}

/**
 * 2021 CKD-EPI Creatinine Equation (race-free, KDIGO 2024 / ISN India standard).
 */
export function calculateEgfrCkdEpi2021(params: {
  serumCreatinineMgDl: number;
  ageYears: number;
  sex: "female" | "male";
}): CalculatorResult {
  const { serumCreatinineMgDl: scr, ageYears: age, sex } = params;
  if (!Number.isFinite(scr) || scr <= 0 || !Number.isFinite(age) || age < 18 || age > 120) {
    throw new Error("Invalid serum creatinine (>0) or age (18-120) for CKD-EPI 2021 eGFR");
  }

  const kappa = sex === "female" ? 0.7 : 0.9;
  const alpha = sex === "female" ? -0.241 : -0.302;
  const sexFactor = sex === "female" ? 1.012 : 1.0;

  const ratio = scr / kappa;
  const minPart = Math.min(ratio, 1) ** alpha;
  const maxPart = Math.max(ratio, 1) ** -1.2;
  const egfr = roundTo(142 * minPart * maxPart * (0.9938 ** age) * sexFactor, 1);

  let category = "G1 (Normal or high >= 90)";
  if (egfr < 15) category = "G5 (Kidney failure < 15)";
  else if (egfr < 30) category = "G4 (Severely decreased 15-29)";
  else if (egfr < 45) category = "G3b (Moderately to severely decreased 30-44)";
  else if (egfr < 60) category = "G3a (Mildly to moderately decreased 45-59)";
  else if (egfr < 90) category = "G2 (Mildly decreased 60-89)";

  return {
    calculator: "eGFR_CKD_EPI_2021",
    value: egfr,
    unit: "mL/min/1.73m2",
    category,
    referenceGuideline: "KDIGO 2024 / CKD-EPI 2021 (Race-Free)",
    formulaSummary: "142 * min(Scr/k,1)^a * max(Scr/k,1)^-1.200 * 0.9938^Age * sexFactor",
  };
}

/**
 * FIB-4 Index for Non-Invasive Liver Fibrosis / MASLD Risk Stratification (ISG / AASLD).
 * `platelets10e9L` is in 10^9/L (numerically identical to 10^3/uL; 1.5 lakhs/cumm = 150).
 */
export function calculateFib4(params: {
  ageYears: number;
  astUL: number;
  altUL: number;
  platelets10e9L: number;
}): CalculatorResult {
  const { ageYears, astUL, altUL, platelets10e9L } = params;
  if (ageYears <= 0 || astUL <= 0 || altUL <= 0 || platelets10e9L <= 0) {
    throw new Error("All FIB-4 inputs (age, AST, ALT, platelets) must be positive numbers");
  }
  const value = roundTo((ageYears * astUL) / (platelets10e9L * Math.sqrt(altUL)), 2);

  const lowCutoff = ageYears >= 65 ? 2.0 : 1.3;
  let category = `Low risk of advanced fibrosis (< ${lowCutoff.toFixed(2)})`;
  if (value > 2.67) category = "High risk of advanced fibrosis (> 2.67)";
  else if (value >= lowCutoff) category = `Indeterminate fibrosis risk (${lowCutoff.toFixed(2)}-2.67)`;

  return {
    calculator: "FIB_4",
    value,
    unit: "index",
    category,
    referenceGuideline: "ISG / AASLD MASLD Guidelines",
    formulaSummary: "(Age * AST) / (Platelets * sqrt(ALT))",
  };
}

/**
 * HOMA-IR Insulin Resistance Index (RSSDI / South Asian metabolic screening).
 */
export function calculateHomaIr(params: {
  fastingGlucoseMgDl: number;
  fastingInsulinUiuMl: number;
}): CalculatorResult {
  const { fastingGlucoseMgDl, fastingInsulinUiuMl } = params;
  if (fastingGlucoseMgDl <= 0 || fastingInsulinUiuMl <= 0) {
    throw new Error("Fasting glucose and fasting insulin must be positive numbers");
  }
  const value = roundTo((fastingGlucoseMgDl * fastingInsulinUiuMl) / 405, 2);

  let category = "Insulin sensitive (< 1.9)";
  if (value >= 2.9) category = "Significant insulin resistance (>= 2.9)";
  else if (value >= 1.9) category = "Early insulin resistance (1.9-2.89)";

  return {
    calculator: "HOMA_IR",
    value,
    unit: "index",
    category,
    referenceGuideline: "RSSDI / South Asian Cardiometabolic Criteria",
    formulaSummary: "(Fasting Glucose mg/dL * Fasting Insulin uIU/mL) / 405",
  };
}

/**
 * South Asian / ICMR Consensus Body Mass Index (BMI) classification.
 * Uses stricter Asian-Indian risk thresholds (Overweight >= 23.0, Obesity >= 25.0).
 */
export function calculateSouthAsianBmi(params: {
  weightKg: number;
  heightCm: number;
}): CalculatorResult {
  const { weightKg, heightCm } = params;
  if (weightKg <= 0 || heightCm <= 30) {
    throw new Error("Weight (kg) and height (cm) must be valid positive numbers");
  }
  const heightM = heightCm / 100;
  const value = roundTo(weightKg / (heightM * heightM), 1);

  let category = "Normal (18.5-22.9)";
  if (value < 18.5) category = "Underweight (< 18.5)";
  else if (value >= 30.0) category = "Obesity Class II (>= 30.0, ICMR)";
  else if (value >= 25.0) category = "Obesity Class I (25.0-29.9, ICMR)";
  else if (value >= 23.0) category = "Overweight (23.0-24.9, ICMR)";

  return {
    calculator: "BMI_SOUTH_ASIAN",
    value,
    unit: "kg/m2",
    category,
    referenceGuideline: "ICMR / Consensus Guidelines for Asian Indians",
    formulaSummary: "Weight(kg) / Height(m)^2",
  };
}

/**
 * Albumin-Corrected Serum Calcium (Payne's Formula).
 */
export function calculateCorrectedCalcium(params: {
  totalCalciumMgDl: number;
  albuminGDl: number;
}): CalculatorResult {
  const { totalCalciumMgDl, albuminGDl } = params;
  if (totalCalciumMgDl <= 0 || albuminGDl <= 0) {
    throw new Error("Total calcium and serum albumin must be positive numbers");
  }
  const value = roundTo(totalCalciumMgDl + 0.8 * (4.0 - albuminGDl), 2);

  let category = "Normocalcemia (8.5-10.5 mg/dL)";
  if (value < 8.5) category = "Hypocalcemia (< 8.5 mg/dL)";
  else if (value > 10.5) category = "Hypercalcemia (> 10.5 mg/dL)";

  return {
    calculator: "CORRECTED_CALCIUM",
    value,
    unit: "mg/dL",
    category,
    referenceGuideline: "Standard Clinical Chemistry (Payne Formula)",
    formulaSummary: "Measured Ca + 0.8 * (4.0 - Albumin)",
  };
}

/**
 * Serum Anion Gap (metabolic acidosis / DKA evaluation).
 */
export function calculateAnionGap(params: {
  sodiumMmolL: number;
  chlorideMmolL: number;
  bicarbonateMmolL: number;
}): CalculatorResult {
  const { sodiumMmolL, chlorideMmolL, bicarbonateMmolL } = params;
  if (sodiumMmolL <= 0 || chlorideMmolL <= 0 || bicarbonateMmolL <= 0) {
    throw new Error("Electrolytes (Na, Cl, HCO3) must be positive numbers");
  }
  const value = roundTo(sodiumMmolL - (chlorideMmolL + bicarbonateMmolL), 1);

  let category = "Normal anion gap (8-12 mEq/L)";
  if (value > 12) category = "High anion gap metabolic acidosis (> 12 mEq/L)";
  else if (value < 8) category = "Low anion gap (< 8 mEq/L)";

  return {
    calculator: "ANION_GAP",
    value,
    unit: "mEq/L",
    category,
    referenceGuideline: "Standard Acid-Base Clinical Chemistry",
    formulaSummary: "Na - (Cl + HCO3)",
  };
}

/**
 * Normalizes common Indian diagnostic laboratory units into canonical units.
 */
export function normalizeIndianLabUnit(params: {
  analyte: "glucose" | "cholesterol" | "triglycerides" | "creatinine" | "platelets" | "hemoglobin" | "vitamin_d";
  value: number;
  fromUnit: string;
}): { canonicalValue: number; canonicalUnit: string; conversionApplied: boolean } {
  const unit = params.fromUnit.trim().toLowerCase().replace(/\s+/g, "");
  const val = params.value;

  switch (params.analyte) {
    case "vitamin_d":
      if (unit === "nmol/l") {
        return { canonicalValue: roundTo(val / 2.496, 1), canonicalUnit: "ng/mL", conversionApplied: true };
      }
      return { canonicalValue: roundTo(val, 1), canonicalUnit: "ng/mL", conversionApplied: false };
    case "glucose":
      if (unit === "mmol/l") {
        return { canonicalValue: roundTo(val * 18.0182, 1), canonicalUnit: "mg/dL", conversionApplied: true };
      }
      return { canonicalValue: roundTo(val, 1), canonicalUnit: "mg/dL", conversionApplied: false };

    case "cholesterol":
      if (unit === "mmol/l") {
        return { canonicalValue: roundTo(val * 38.67, 1), canonicalUnit: "mg/dL", conversionApplied: true };
      }
      return { canonicalValue: roundTo(val, 1), canonicalUnit: "mg/dL", conversionApplied: false };

    case "triglycerides":
      if (unit === "mmol/l") {
        return { canonicalValue: roundTo(val * 88.57, 1), canonicalUnit: "mg/dL", conversionApplied: true };
      }
      return { canonicalValue: roundTo(val, 1), canonicalUnit: "mg/dL", conversionApplied: false };

    case "creatinine":
      if (unit === "umol/l" || unit === "µmol/l" || unit === "μmol/l") {
        return { canonicalValue: roundTo(val / 88.4, 2), canonicalUnit: "mg/dL", conversionApplied: true };
      }
      return { canonicalValue: roundTo(val, 2), canonicalUnit: "mg/dL", conversionApplied: false };

    case "platelets":
      if (unit.includes("lakh")) {
        return { canonicalValue: roundTo(val * 100, 1), canonicalUnit: "10^3/uL", conversionApplied: true };
      }
      if (unit === "/cumm" || unit === "cells/cumm" || unit === "/ul" || unit === "/µl") {
        return { canonicalValue: roundTo(val / 1000, 1), canonicalUnit: "10^3/uL", conversionApplied: true };
      }
      return { canonicalValue: roundTo(val, 1), canonicalUnit: "10^3/uL", conversionApplied: false };

    case "hemoglobin":
      if (unit === "g/l") {
        return { canonicalValue: roundTo(val / 10, 1), canonicalUnit: "g/dL", conversionApplied: true };
      }
      return { canonicalValue: roundTo(val, 1), canonicalUnit: "g/dL", conversionApplied: false };
  }
}

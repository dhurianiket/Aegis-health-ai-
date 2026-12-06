import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calculator,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import InfoPageLayout from "../InfoPages/InfoPageLayout";
import { PUBLIC_CLINICAL_TOOLS } from "./ClinicalToolsHub";
import {
  calculateEgfrCkdEpi2021,
  calculateFib4,
  calculateHomaIr,
  calculateSouthAsianBmi,
  normalizeIndianLabUnit,
} from "../../services/clinical/clinicalCalculators";
import { trackEvent } from "../../utils/analytics";

export type ClinicalToolSlug =
  | "egfr-calculator-india"
  | "hba1c-calculator-india"
  | "fib4-fatty-liver-calculator"
  | "homa-ir-calculator"
  | "icmr-south-asian-bmi"
  | "indian-lab-unit-converter";

interface CalculatorToolPageProps {
  slug: ClinicalToolSlug;
}

interface ValidatedInputProps {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (val: string) => void;
  min: number;
  max: number;
  step?: string;
  errorText: string;
}

/**
 * Accessible numeric input implementing Modern Web Guidance's
 * validate-input-after-interaction pattern (:user-invalid + synced aria-invalid + aria-describedby).
 */
function ValidatedNumberField({
  id,
  label,
  hint,
  value,
  onChange,
  min,
  max,
  step = "0.1",
  errorText,
}: ValidatedInputProps) {
  const [touched, setTouched] = useState(false);
  const num = Number(value);
  const isInvalid =
    value.trim() === "" || !Number.isFinite(num) || num < min || num > max;
  const showError = touched && isInvalid;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-bold text-slate-100">
        {label}
      </label>
      {/* Hint placed above input per Modern Web Guidance so mobile keyboards never cover it */}
      <span id={hintId} className="block text-[11px] text-slate-400">
        {hint}
      </span>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        required
        value={value}
        onBlur={() => setTouched(true)}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={showError ? "true" : "false"}
        aria-describedby={showError ? `${hintId} ${errorId}` : hintId}
        className={`w-full min-h-[44px] rounded-xl px-3.5 py-2.5 text-sm text-white bg-[#060E24] border transition-colors focus:outline-none focus:ring-2 focus:ring-teal-400 ${
          showError
            ? "border-rose-500 bg-rose-950/20"
            : "border-white/15 user-invalid:border-rose-500 user-valid:border-emerald-500/60"
        }`}
      />
      {showError && (
        <div
          id={errorId}
          role="alert"
          className="flex items-center gap-1.5 text-xs text-rose-300 font-medium"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Error: {errorText}</span>
        </div>
      )}
    </div>
  );
}

export default function CalculatorToolPage({ slug }: CalculatorToolPageProps) {
  const meta =
    PUBLIC_CLINICAL_TOOLS.find((t) => t.slug === slug) || PUBLIC_CLINICAL_TOOLS[0];

  // eGFR state
  const [egfrAge, setEgfrAge] = useState("52");
  const [egfrSex, setEgfrSex] = useState<"male" | "female">("male");
  const [egfrCr, setEgfrCr] = useState("1.1");
  const [egfrUnit, setEgfrUnit] = useState<"mg/dL" | "umol/L">("mg/dL");

  // HbA1c state
  const [hba1cVal, setHba1cVal] = useState("6.2");

  // FIB-4 state
  const [fibAge, setFibAge] = useState("46");
  const [fibAst, setFibAst] = useState("44");
  const [fibAlt, setFibAlt] = useState("58");
  const [fibPlt, setFibPlt] = useState("1.85");
  const [fibPltUnit, setFibPltUnit] = useState<"lakhs/cumm" | "10^3/uL">("lakhs/cumm");

  // HOMA-IR state
  const [homaGlucose, setHomaGlucose] = useState("106");
  const [homaGlucoseUnit, setHomaGlucoseUnit] = useState<"mg/dL" | "mmol/L">("mg/dL");
  const [homaInsulin, setHomaInsulin] = useState("14.5");

  // ICMR BMI state
  const [bmiWeight, setBmiWeight] = useState("74");
  const [bmiHeight, setBmiHeight] = useState("170");
  const [waistCm, setWaistCm] = useState("89");

  // Indian Lab Unit Converter state
  const [convAnalyte, setConvAnalyte] = useState<
    "vitamin_d" | "platelets" | "glucose" | "cholesterol" | "triglycerides" | "creatinine" | "hemoglobin"
  >("vitamin_d");
  const [convVal, setConvVal] = useState("60");
  const [convFromUnit, setConvFromUnit] = useState("nmol/L");

  const computed = useMemo(() => {
    try {
      if (slug === "egfr-calculator-india") {
        const rawCr = Number(egfrCr);
        const age = Number(egfrAge);
        const crMgDl =
          egfrUnit === "umol/L"
            ? normalizeIndianLabUnit({ analyte: "creatinine", value: rawCr, fromUnit: "umol/L" })
                .canonicalValue
            : rawCr;
        const res = calculateEgfrCkdEpi2021({
          serumCreatinineMgDl: crMgDl,
          ageYears: age,
          sex: egfrSex,
        });
        return {
          headlineValue: `${res.value} ${res.unit}`,
          category: res.category,
          guideline: res.referenceGuideline,
          formula: res.formulaSummary,
          extra:
            egfrUnit === "umol/L"
              ? `Normalized Creatinine: ${crMgDl} mg/dL (from ${rawCr} µmol/L)`
              : "Using race-free 2021 CKD-EPI creatinine equation (KDIGO 2024 standard).",
        };
      }

      if (slug === "hba1c-calculator-india") {
        const a1c = Number(hba1cVal);
        if (!Number.isFinite(a1c) || a1c < 3 || a1c > 20) return null;
        const eagMgDl = Math.round(28.7 * a1c - 46.7);
        const eagMmol = (eagMgDl / 18.0182).toFixed(1);
        const category =
          a1c < 5.7
            ? "Normal Glycemic Control (< 5.7%)"
            : a1c < 6.5
              ? "Prediabetes Range (5.7% – 6.4% · ICMR / RSSDI)"
              : "Diabetes Threshold (≥ 6.5% · Physician Review Recommended)";
        return {
          headlineValue: `${eagMgDl} mg/dL (${eagMmol} mmol/L)`,
          category,
          guideline: "Nathan ADAG Formula · ICMR-INDIAB / RSSDI",
          formula: "eAG (mg/dL) = 28.7 × HbA1c (%) − 46.7",
          extra: "Represents your estimated 90-day average blood glucose.",
        };
      }

      if (slug === "fib4-fatty-liver-calculator") {
        const rawPlt = Number(fibPlt);
        const pltCanonical =
          fibPltUnit === "lakhs/cumm"
            ? normalizeIndianLabUnit({ analyte: "platelets", value: rawPlt, fromUnit: "lakhs/cumm" })
                .canonicalValue
            : rawPlt;
        const res = calculateFib4({
          ageYears: Number(fibAge),
          astUL: Number(fibAst),
          altUL: Number(fibAlt),
          platelets10e9L: pltCanonical,
        });
        return {
          headlineValue: `${res.value}`,
          category: res.category,
          guideline: res.referenceGuideline,
          formula: res.formulaSummary,
          extra: `Normalized Platelets: ${pltCanonical} ×10³/µL · AST/ALT Ratio: ${(
            Number(fibAst) / Math.max(1, Number(fibAlt))
          ).toFixed(2)}`,
        };
      }

      if (slug === "homa-ir-calculator") {
        const rawGlu = Number(homaGlucose);
        const gluMgDl =
          homaGlucoseUnit === "mmol/L"
            ? normalizeIndianLabUnit({ analyte: "glucose", value: rawGlu, fromUnit: "mmol/L" })
                .canonicalValue
            : rawGlu;
        const res = calculateHomaIr({
          fastingGlucoseMgDl: gluMgDl,
          fastingInsulinUiuMl: Number(homaInsulin),
        });
        return {
          headlineValue: `${res.value}`,
          category: res.category,
          guideline: res.referenceGuideline,
          formula: res.formulaSummary,
          extra: `Fasting Glucose used: ${gluMgDl} mg/dL`,
        };
      }

      if (slug === "icmr-south-asian-bmi") {
        const res = calculateSouthAsianBmi({
          weightKg: Number(bmiWeight),
          heightCm: Number(bmiHeight),
        });
        const whRatio =
          Number(waistCm) > 30 && Number(bmiHeight) > 50
            ? (Number(waistCm) / Number(bmiHeight)).toFixed(2)
            : null;
        return {
          headlineValue: `${res.value} ${res.unit}`,
          category: res.category,
          guideline: res.referenceGuideline,
          formula: res.formulaSummary,
          extra: whRatio
            ? `Waist-to-Height Ratio: ${whRatio} (${Number(whRatio) >= 0.5 ? "Elevated central adiposity ≥ 0.50" : "Healthy central range < 0.50"})`
            : "ICMR uses lower cutoffs (≥ 23 Overweight, ≥ 25 Obesity) for Asian Indians.",
        };
      }

      // indian-lab-unit-converter
      const val = Number(convVal);
      if (!Number.isFinite(val) || val <= 0) return null;
      const res = normalizeIndianLabUnit({
        analyte: convAnalyte,
        value: val,
        fromUnit: convFromUnit,
      });
      return {
        headlineValue: `${res.canonicalValue} ${res.canonicalUnit}`,
        category: res.conversionApplied
          ? `Converted from ${val} ${convFromUnit}`
          : `Already in canonical Indian clinical unit (${res.canonicalUnit})`,
        guideline: "IFCC / Indian Pathology Standard Conversion Factors",
        formula: "Deterministic SI-to-Conventional Indian Lab Normalization",
        extra: "Matches Thyrocare, Metropolis, Dr. Lal PathLabs, and Apollo canonical reporting.",
      };
    } catch {
      return null;
    }
  }, [
    slug,
    egfrAge,
    egfrSex,
    egfrCr,
    egfrUnit,
    hba1cVal,
    fibAge,
    fibAst,
    fibAlt,
    fibPlt,
    fibPltUnit,
    homaGlucose,
    homaGlucoseUnit,
    homaInsulin,
    bmiWeight,
    bmiHeight,
    waistCm,
    convAnalyte,
    convVal,
    convFromUnit,
  ]);

  const handleAnalyteChange = (
    next: "vitamin_d" | "platelets" | "glucose" | "cholesterol" | "triglycerides" | "creatinine" | "hemoglobin",
  ) => {
    setConvAnalyte(next);
    const defaultFrom: Record<typeof next, { val: string; unit: string }> = {
      vitamin_d: { val: "60", unit: "nmol/L" },
      platelets: { val: "1.85", unit: "lakhs/cumm" },
      glucose: { val: "6.4", unit: "mmol/L" },
      cholesterol: { val: "5.2", unit: "mmol/L" },
      triglycerides: { val: "2.0", unit: "mmol/L" },
      creatinine: { val: "110", unit: "umol/L" },
      hemoglobin: { val: "128", unit: "g/L" },
    };
    setConvVal(defaultFrom[next].val);
    setConvFromUnit(defaultFrom[next].unit);
    trackEvent("tool_calculated", "ClinicalTools", next);
  };

  return (
    <InfoPageLayout activePath={meta.path}>
      <main className="flex-1 py-12 px-4 md:px-6 font-sans relative z-10">
        <div className="max-w-4xl mx-auto space-y-8">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400">
            <Link to="/" className="hover:text-teal-300 transition-colors">
              Home
            </Link>
            <span>/</span>
            <Link to="/tools" className="hover:text-teal-300 transition-colors inline-flex items-center gap-1">
              <ArrowLeft className="w-3 h-3" /> Free Clinical Tools
            </Link>
            <span>/</span>
            <span className="text-slate-200 font-semibold truncate">{meta.shortTitle}</span>
          </nav>

          {/* Main Tool Card */}
          <article className="bg-[#0B1736]/90 border border-white/10 rounded-3xl p-6 md:p-10 shadow-2xl space-y-8">
            <header className="space-y-3 border-b border-white/10 pb-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/15 border border-teal-400/30 text-teal-300 text-xs font-mono font-bold uppercase tracking-wider">
                <Calculator className="w-3.5 h-3.5" />
                {meta.badge}
              </div>
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-white leading-tight">
                {meta.title}
              </h1>
              <p className="text-sm md:text-base text-slate-300 leading-relaxed">
                {meta.summary}
              </p>
            </header>

            {/* Interactive Inputs */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                trackEvent("tool_calculated", "ClinicalTools", slug);
              }}
              noValidate
              className="grid grid-cols-1 sm:grid-cols-2 gap-5"
            >
              {slug === "egfr-calculator-india" && (
                <>
                  <ValidatedNumberField
                    id="egfr-cr"
                    label="Serum Creatinine"
                    hint={egfrUnit === "mg/dL" ? "Typical adult range: 0.5 – 1.5 mg/dL" : "SI range: 45 – 135 µmol/L"}
                    value={egfrCr}
                    onChange={setEgfrCr}
                    min={egfrUnit === "mg/dL" ? 0.1 : 10}
                    max={egfrUnit === "mg/dL" ? 25 : 2200}
                    step="0.05"
                    errorText="Enter a valid positive creatinine measurement."
                  />
                  <div className="space-y-1.5">
                    <label htmlFor="egfr-unit" className="block text-xs font-bold text-slate-100">
                      Creatinine Unit on Your Report
                    </label>
                    <span className="block text-[11px] text-slate-400">
                      Most Indian labs print mg/dL; international labs may use µmol/L
                    </span>
                    <select
                      id="egfr-unit"
                      value={egfrUnit}
                      onChange={(e) => setEgfrUnit(e.target.value as "mg/dL" | "umol/L")}
                      className="w-full min-h-[44px] rounded-xl px-3.5 py-2.5 text-sm text-white bg-[#060E24] border border-white/15"
                    >
                      <option value="mg/dL">mg/dL (Standard India)</option>
                      <option value="umol/L">µmol/L (SI Unit)</option>
                    </select>
                  </div>
                  <ValidatedNumberField
                    id="egfr-age"
                    label="Age (Years)"
                    hint="CKD-EPI 2021 is validated for adults ages 18 – 120"
                    value={egfrAge}
                    onChange={setEgfrAge}
                    min={18}
                    max={120}
                    step="1"
                    errorText="Age must be between 18 and 120 years."
                  />
                  <div className="space-y-1.5">
                    <label htmlFor="egfr-sex" className="block text-xs font-bold text-slate-100">
                      Biological Sex
                    </label>
                    <span className="block text-[11px] text-slate-400">
                      Used by the race-free CKD-EPI 2021 creatinine coefficient
                    </span>
                    <select
                      id="egfr-sex"
                      value={egfrSex}
                      onChange={(e) => setEgfrSex(e.target.value as "male" | "female")}
                      className="w-full min-h-[44px] rounded-xl px-3.5 py-2.5 text-sm text-white bg-[#060E24] border border-white/15"
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                    </select>
                  </div>
                </>
              )}

              {slug === "hba1c-calculator-india" && (
                <div className="sm:col-span-2">
                  <ValidatedNumberField
                    id="hba1c-input"
                    label="HbA1c Value (%)"
                    hint="Enter the percentage printed on your lab report (3.5% – 18.0%)"
                    value={hba1cVal}
                    onChange={setHba1cVal}
                    min={3.5}
                    max={18}
                    step="0.1"
                    errorText="Enter an HbA1c percentage between 3.5% and 18.0%."
                  />
                </div>
              )}

              {slug === "fib4-fatty-liver-calculator" && (
                <>
                  <ValidatedNumberField
                    id="fib-age"
                    label="Age (Years)"
                    hint="Enter age in years (18 – 110)"
                    value={fibAge}
                    onChange={setFibAge}
                    min={18}
                    max={110}
                    step="1"
                    errorText="Enter age between 18 and 110."
                  />
                  <ValidatedNumberField
                    id="fib-ast"
                    label="SGOT / AST (U/L)"
                    hint="Aspartate aminotransferase printed on LFT report"
                    value={fibAst}
                    onChange={setFibAst}
                    min={1}
                    max={5000}
                    step="1"
                    errorText="Enter a positive AST/SGOT value."
                  />
                  <ValidatedNumberField
                    id="fib-alt"
                    label="SGPT / ALT (U/L)"
                    hint="Alanine aminotransferase printed on LFT report"
                    value={fibAlt}
                    onChange={setFibAlt}
                    min={1}
                    max={5000}
                    step="1"
                    errorText="Enter a positive ALT/SGPT value."
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <ValidatedNumberField
                      id="fib-plt"
                      label="Platelets"
                      hint={fibPltUnit === "lakhs/cumm" ? "e.g. 1.85 lakhs" : "e.g. 185 (×10³/µL)"}
                      value={fibPlt}
                      onChange={setFibPlt}
                      min={0.1}
                      max={2000}
                      step="0.05"
                      errorText="Enter positive platelets."
                    />
                    <div className="space-y-1.5">
                      <label htmlFor="fib-plt-unit" className="block text-xs font-bold text-slate-100">
                        Platelet Unit
                      </label>
                      <span className="block text-[11px] text-slate-400">Indian format</span>
                      <select
                        id="fib-plt-unit"
                        value={fibPltUnit}
                        onChange={(e) =>
                          setFibPltUnit(e.target.value as "lakhs/cumm" | "10^3/uL")
                        }
                        className="w-full min-h-[44px] rounded-xl px-2.5 py-2.5 text-xs text-white bg-[#060E24] border border-white/15"
                      >
                        <option value="lakhs/cumm">lakhs/cumm</option>
                        <option value="10^3/uL">10³/µL (×10⁹/L)</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {slug === "homa-ir-calculator" && (
                <>
                  <ValidatedNumberField
                    id="homa-glucose"
                    label="Fasting Blood Glucose"
                    hint={homaGlucoseUnit === "mg/dL" ? "Typical range: 60 – 300 mg/dL" : "SI range: 3.3 – 16.5 mmol/L"}
                    value={homaGlucose}
                    onChange={setHomaGlucose}
                    min={homaGlucoseUnit === "mg/dL" ? 30 : 1.5}
                    max={homaGlucoseUnit === "mg/dL" ? 600 : 35}
                    step="0.1"
                    errorText="Enter a valid fasting glucose measurement."
                  />
                  <div className="space-y-1.5">
                    <label htmlFor="homa-unit" className="block text-xs font-bold text-slate-100">
                      Glucose Unit
                    </label>
                    <span className="block text-[11px] text-slate-400">mg/dL (India) or mmol/L</span>
                    <select
                      id="homa-unit"
                      value={homaGlucoseUnit}
                      onChange={(e) => setHomaGlucoseUnit(e.target.value as "mg/dL" | "mmol/L")}
                      className="w-full min-h-[44px] rounded-xl px-3.5 py-2.5 text-sm text-white bg-[#060E24] border border-white/15"
                    >
                      <option value="mg/dL">mg/dL</option>
                      <option value="mmol/L">mmol/L</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <ValidatedNumberField
                      id="homa-insulin"
                      label="Fasting Insulin (µIU/mL)"
                      hint="Typical fasting insulin range: 2 – 25 µIU/mL"
                      value={homaInsulin}
                      onChange={setHomaInsulin}
                      min={0.5}
                      max={300}
                      step="0.1"
                      errorText="Enter fasting insulin between 0.5 and 300 µIU/mL."
                    />
                  </div>
                </>
              )}

              {slug === "icmr-south-asian-bmi" && (
                <>
                  <ValidatedNumberField
                    id="bmi-weight"
                    label="Weight (kg)"
                    hint="Enter weight in kilograms (20 – 250 kg)"
                    value={bmiWeight}
                    onChange={setBmiWeight}
                    min={20}
                    max={250}
                    step="0.5"
                    errorText="Enter weight between 20 and 250 kg."
                  />
                  <ValidatedNumberField
                    id="bmi-height"
                    label="Height (cm)"
                    hint="Enter height in centimeters (e.g., 170 cm = 5 ft 7 in)"
                    value={bmiHeight}
                    onChange={setBmiHeight}
                    min={80}
                    max={240}
                    step="0.5"
                    errorText="Enter height between 80 and 240 cm."
                  />
                  <div className="sm:col-span-2">
                    <ValidatedNumberField
                      id="bmi-waist"
                      label="Waist Circumference (cm — Optional Visceral Fat Ratio)"
                      hint="Measure at navel level (e.g., 89 cm ≈ 35 inches)"
                      value={waistCm}
                      onChange={setWaistCm}
                      min={40}
                      max={200}
                      step="0.5"
                      errorText="Enter waist circumference between 40 and 200 cm."
                    />
                  </div>
                </>
              )}

              {slug === "indian-lab-unit-converter" && (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="conv-analyte" className="block text-xs font-bold text-slate-100">
                      Biomarker / Lab Test
                    </label>
                    <span className="block text-[11px] text-slate-400">
                      Choose the marker printed on your Thyrocare / Metropolis / Lal PathLabs PDF
                    </span>
                    <select
                      id="conv-analyte"
                      value={convAnalyte}
                      onChange={(e) => handleAnalyteChange(e.target.value as any)}
                      className="w-full min-h-[44px] rounded-xl px-3.5 py-2.5 text-sm text-white bg-[#060E24] border border-white/15"
                    >
                      <option value="vitamin_d">25-OH Vitamin D (nmol/L → ng/mL)</option>
                      <option value="platelets">Platelet Count (lakhs/cumm → 10³/µL)</option>
                      <option value="glucose">Blood Glucose (mmol/L → mg/dL)</option>
                      <option value="cholesterol">Cholesterol / LDL / HDL (mmol/L → mg/dL)</option>
                      <option value="triglycerides">Triglycerides (mmol/L → mg/dL)</option>
                      <option value="creatinine">Serum Creatinine (µmol/L → mg/dL)</option>
                      <option value="hemoglobin">Hemoglobin (g/L → g/dL)</option>
                    </select>
                  </div>
                  <ValidatedNumberField
                    id="conv-value"
                    label={`Value in ${convFromUnit}`}
                    hint="Enter the numeric measurement printed on your lab report"
                    value={convVal}
                    onChange={setConvVal}
                    min={0.01}
                    max={1000000}
                    step="0.01"
                    errorText="Enter a positive numeric lab value."
                  />
                </>
              )}
            </form>

            {/* Result Output Card */}
            {computed && (
              <section
                aria-live="polite"
                data-testid="calculator-result-box"
                className="rounded-2xl border border-teal-400/35 bg-gradient-to-br from-teal-950/50 via-[#071530] to-sky-950/40 p-6 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-mono uppercase tracking-widest text-teal-300 font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Deterministic Result
                  </span>
                  <span className="text-[11px] font-mono text-slate-300">{computed.guideline}</span>
                </div>
                <div className="text-3xl sm:text-4xl font-black text-white tabular-nums">
                  {computed.headlineValue}
                </div>
                <p className="text-sm font-bold text-teal-200">{computed.category}</p>
                <p className="text-xs text-slate-300">{computed.extra}</p>
                <p className="text-[11px] font-mono text-slate-400 pt-2 border-t border-white/10">
                  Formula: {computed.formula}
                </p>
              </section>
            )}

            {/* Educational Disclaimer & Next-Step CTA */}
            <div className="rounded-2xl border border-amber-400/30 bg-amber-950/25 p-4 text-xs text-amber-100 leading-relaxed flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <p>
                <strong>Medical Disclaimer:</strong> This calculator provides educational health information only and is not a diagnosis or treatment recommendation. Always discuss your full laboratory report with a registered medical practitioner (RMP).
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 text-xs sm:text-sm font-bold transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                Upload Your Lab PDF for Auto-Calculations &amp; 3-Year Trends
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to={meta.relatedBlogPath}
                className="text-xs sm:text-sm font-semibold text-sky-300 hover:text-sky-200 underline underline-offset-4"
              >
                {meta.relatedBlogLabel} →
              </Link>
            </div>
          </article>
        </div>
      </main>
    </InfoPageLayout>
  );
}

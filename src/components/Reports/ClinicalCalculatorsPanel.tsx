import React, { useEffect, useMemo, useState } from "react";
import { Calculator, Cpu, Loader2, ShieldCheck, AlertTriangle } from "lucide-react";
import {
  calculateAnionGap,
  calculateCorrectedCalcium,
  calculateEgfrCkdEpi2021,
  calculateFib4,
  calculateHomaIr,
  calculateSouthAsianBmi,
  normalizeIndianLabUnit,
  type CalculatorResult,
} from "../../services/clinical/clinicalCalculators";
import {
  getHaiDefReadiness,
  invokeMedGemmaAudit,
  type HaiDefReadiness,
  type MedGemmaAuditResponse,
} from "../../services/ai/haiDefService";

interface LabReportLike {
  extractedData?: {
    observations?: Array<Record<string, unknown>>;
    lab_values?: Array<Record<string, unknown>>;
  };
}

interface ProfileLike {
  age?: number | string;
  dateOfBirth?: string;
  gender?: string;
  sex?: string;
  heightCm?: number | string;
  height?: number | string;
  weightKg?: number | string;
  weight?: number | string;
}

interface ExtractedInputs {
  age: string;
  sex: "male" | "female";
  creatinine: string;
  ast: string;
  alt: string;
  platelets: string;
  fastingGlucose: string;
  fastingInsulin: string;
  weightKg: string;
  heightCm: string;
  calcium: string;
  albumin: string;
  sodium: string;
  chloride: string;
  bicarbonate: string;
  autoDetectedCount: number;
}

function parseNumeric(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const cleaned = raw.replace(/,/g, "").trim();
    const match = /-?\d+(?:\.\d+)?/.exec(cleaned);
    if (match) {
      const n = Number(match[0]);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function extractAutoInputs(reports: LabReportLike[], profile?: ProfileLike | null): ExtractedInputs {
  let ageVal = parseNumeric(profile?.age);
  if (!ageVal && profile?.dateOfBirth) {
    const dobMs = Date.parse(profile.dateOfBirth);
    if (Number.isFinite(dobMs)) {
      const computedAge = Math.floor((Date.now() - dobMs) / (365.25 * 24 * 3600 * 1000));
      if (computedAge >= 18 && computedAge <= 120) ageVal = computedAge;
    }
  }
  const rawSex = String(profile?.sex || profile?.gender || "").toLowerCase();
  const sex: "male" | "female" = rawSex.startsWith("f") ? "female" : "male";

  let creatinine: number | null = null;
  let ast: number | null = null;
  let alt: number | null = null;
  let platelets: number | null = null;
  let fastingGlucose: number | null = null;
  let fastingInsulin: number | null = null;
  let calcium: number | null = null;
  let albumin: number | null = null;
  let sodium: number | null = null;
  let chloride: number | null = null;
  let bicarbonate: number | null = null;

  for (const report of reports) {
    const items = [
      ...(report.extractedData?.observations || []),
      ...(report.extractedData?.lab_values || []),
    ];
    for (const item of items) {
      const name = String(item.marker || item.name || item.testName || item.analyte || "").toLowerCase();
      const val = parseNumeric(item.value ?? item.result ?? item.numericValue);
      const unit = String(item.unit || "");
      if (!name || val === null || val <= 0) continue;

      if (creatinine === null && name.includes("creatinine") && !name.includes("ratio") && !name.includes("urine")) {
        creatinine = normalizeIndianLabUnit({ analyte: "creatinine", value: val, fromUnit: unit }).canonicalValue;
      } else if (ast === null && (name.includes("sgot") || /\bast\b/.test(name) || name.includes("aspartate"))) {
        ast = val;
      } else if (alt === null && (name.includes("sgpt") || /\balt\b/.test(name) || name.includes("alanine"))) {
        alt = val;
      } else if (platelets === null && (name.includes("platelet") || /\bplt\b/.test(name))) {
        platelets = normalizeIndianLabUnit({ analyte: "platelets", value: val, fromUnit: unit }).canonicalValue;
      } else if (fastingGlucose === null && (name.includes("fasting") && (name.includes("glucose") || name.includes("sugar") || name.includes("fbs")))) {
        fastingGlucose = normalizeIndianLabUnit({ analyte: "glucose", value: val, fromUnit: unit }).canonicalValue;
      } else if (fastingInsulin === null && name.includes("insulin")) {
        fastingInsulin = val;
      } else if (calcium === null && name.includes("calcium") && !name.includes("ionized")) {
        calcium = val;
      } else if (albumin === null && name.includes("albumin") && !name.includes("ratio") && !name.includes("urine") && !name.includes("globulin")) {
        albumin = val;
      } else if (sodium === null && (name.includes("sodium") || /\bna\+?\b/.test(name))) {
        sodium = val;
      } else if (chloride === null && (name.includes("chloride") || /\bcl-?\b/.test(name))) {
        chloride = val;
      } else if (bicarbonate === null && (name.includes("bicarbonate") || name.includes("hco3"))) {
        bicarbonate = val;
      }
    }
  }

  const weightVal = parseNumeric(profile?.weightKg ?? profile?.weight);
  const heightVal = parseNumeric(profile?.heightCm ?? profile?.height);

  const detected = [
    creatinine,
    ast,
    alt,
    platelets,
    fastingGlucose,
    fastingInsulin,
    weightVal,
    heightVal,
    calcium,
    albumin,
    sodium,
    chloride,
    bicarbonate,
  ].filter((v) => v !== null).length;

  return {
    age: ageVal ? String(ageVal) : "38",
    sex,
    creatinine: creatinine !== null ? String(creatinine) : "",
    ast: ast !== null ? String(ast) : "",
    alt: alt !== null ? String(alt) : "",
    platelets: platelets !== null ? String(platelets) : "",
    fastingGlucose: fastingGlucose !== null ? String(fastingGlucose) : "",
    fastingInsulin: fastingInsulin !== null ? String(fastingInsulin) : "",
    weightKg: weightVal !== null ? String(weightVal) : "",
    heightCm: heightVal !== null ? String(heightVal) : "",
    calcium: calcium !== null ? String(calcium) : "",
    albumin: albumin !== null ? String(albumin) : "",
    sodium: sodium !== null ? String(sodium) : "",
    chloride: chloride !== null ? String(chloride) : "",
    bicarbonate: bicarbonate !== null ? String(bicarbonate) : "",
    autoDetectedCount: detected,
  };
}

function safeCompute(fn: () => CalculatorResult): CalculatorResult | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

export default function ClinicalCalculatorsPanel({
  reports = [],
  profile = null,
}: {
  reports?: LabReportLike[];
  profile?: ProfileLike | null;
}) {
  const auto = useMemo(() => extractAutoInputs(reports, profile), [reports, profile]);
  const [inputs, setInputs] = useState<ExtractedInputs>(auto);
  const [readiness, setReadiness] = useState<HaiDefReadiness | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditResult, setAuditResult] = useState<MedGemmaAuditResponse | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);

  useEffect(() => {
    setInputs(auto);
  }, [auto]);

  useEffect(() => {
    let active = true;
    void getHaiDefReadiness().then((status) => {
      if (active) setReadiness(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const updateField = <K extends keyof ExtractedInputs>(key: K, value: ExtractedInputs[K]) => {
    setInputs((prev) => ({ ...prev, [key]: value }));
  };

  const egfr = useMemo(
    () =>
      safeCompute(() =>
        calculateEgfrCkdEpi2021({
          serumCreatinineMgDl: Number(inputs.creatinine),
          ageYears: Number(inputs.age),
          sex: inputs.sex,
        }),
      ),
    [inputs.creatinine, inputs.age, inputs.sex],
  );

  const fib4 = useMemo(
    () =>
      safeCompute(() =>
        calculateFib4({
          ageYears: Number(inputs.age),
          astUL: Number(inputs.ast),
          altUL: Number(inputs.alt),
          platelets10e9L: Number(inputs.platelets),
        }),
      ),
    [inputs.age, inputs.ast, inputs.alt, inputs.platelets],
  );

  const homaIr = useMemo(
    () =>
      safeCompute(() =>
        calculateHomaIr({
          fastingGlucoseMgDl: Number(inputs.fastingGlucose),
          fastingInsulinUiuMl: Number(inputs.fastingInsulin),
        }),
      ),
    [inputs.fastingGlucose, inputs.fastingInsulin],
  );

  const bmi = useMemo(
    () =>
      safeCompute(() =>
        calculateSouthAsianBmi({
          weightKg: Number(inputs.weightKg),
          heightCm: Number(inputs.heightCm),
        }),
      ),
    [inputs.weightKg, inputs.heightCm],
  );

  const correctedCa = useMemo(
    () =>
      safeCompute(() =>
        calculateCorrectedCalcium({
          totalCalciumMgDl: Number(inputs.calcium),
          albuminGDl: Number(inputs.albumin),
        }),
      ),
    [inputs.calcium, inputs.albumin],
  );

  const anionGap = useMemo(
    () =>
      safeCompute(() =>
        calculateAnionGap({
          sodiumMmolL: Number(inputs.sodium),
          chlorideMmolL: Number(inputs.chloride),
          bicarbonateMmolL: Number(inputs.bicarbonate),
        }),
      ),
    [inputs.sodium, inputs.chloride, inputs.bicarbonate],
  );

  const computedSummaryList = [egfr, fib4, homaIr, bmi, correctedCa, anionGap].filter(
    (item): item is CalculatorResult => item !== null,
  );

  const runMedGemmaAudit = async () => {
    setAuditError(null);
    setIsAuditing(true);
    try {
      const calcInputs: Record<string, unknown> = {};
      if (egfr) {
        calcInputs.serum_creatinine_mg_dl = Number(inputs.creatinine);
        calcInputs.age_years = Number(inputs.age);
        calcInputs.sex = inputs.sex;
      }
      if (fib4) {
        calcInputs.age_years = Number(inputs.age);
        calcInputs.ast_u_l = Number(inputs.ast);
        calcInputs.alt_u_l = Number(inputs.alt);
        calcInputs.platelets_10e9_l = Number(inputs.platelets);
      }
      if (homaIr) {
        calcInputs.fasting_glucose_mg_dl = Number(inputs.fastingGlucose);
        calcInputs.fasting_insulin_uiu_ml = Number(inputs.fastingInsulin);
      }
      const summaryLines = computedSummaryList
        .map((c) => `${c.calculator}: ${c.value} ${c.unit} (${c.category})`)
        .join("; ");
      const res = await invokeMedGemmaAudit({
        mode: "clinical_audit",
        messages: [
          {
            role: "user",
            content: `Review these deterministic clinical calculator results (${summaryLines}) for a ${inputs.age}-year-old ${inputs.sex}. Summarize what they indicate in plain English and list 3 focused questions to ask their physician.`,
          },
        ],
        calculatorInputs: Object.keys(calcInputs).length > 0 ? calcInputs : undefined,
      });
      setAuditResult(res);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : "MedGemma 2 clinical audit failed.");
    } finally {
      setIsAuditing(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="clinical-calculators-panel">
      {/* Header */}
      <div className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-[var(--color-primary)]" />
              <h3 className="text-lg font-bold text-[var(--color-text)]">
                Deterministic Clinical Risk Calculators
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-[var(--color-text-muted)] mt-1">
              Zero-hallucination TypeScript formulas aligned with <strong>KDIGO 2024</strong>,{" "}
              <strong>ICMR South Asian</strong>, <strong>ISG/AASLD</strong>, and <strong>RSSDI</strong> guidelines.
              Indian lab units (<code>lakhs/cumm</code>, <code>µmol/L</code>, <code>mmol/L</code>) are normalized automatically.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/10 border border-teal-500/30 px-3 py-1 text-xs font-semibold text-teal-700 dark:text-teal-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            {auto.autoDetectedCount > 0
              ? `Auto-filled ${auto.autoDetectedCount} markers from vault`
              : "Interactive Mode"}
          </span>
        </div>

        {/* Shared Demographics Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div>
            <label htmlFor="calc-age" className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Age (years)
            </label>
            <input
              id="calc-age"
              type="number"
              min={18}
              max={120}
              value={inputs.age}
              onChange={(e) => updateField("age", e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs text-[var(--color-text)]"
            />
          </div>
          <div>
            <label htmlFor="calc-sex" className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Sex
            </label>
            <select
              id="calc-sex"
              value={inputs.sex}
              onChange={(e) => updateField("sex", e.target.value as "male" | "female")}
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs text-[var(--color-text)]"
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>
          <div>
            <label htmlFor="calc-weight" className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Weight (kg)
            </label>
            <input
              id="calc-weight"
              type="number"
              step="0.5"
              value={inputs.weightKg}
              onChange={(e) => updateField("weightKg", e.target.value)}
              placeholder="72"
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs text-[var(--color-text)]"
            />
          </div>
          <div>
            <label htmlFor="calc-height" className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Height (cm)
            </label>
            <input
              id="calc-height"
              type="number"
              step="0.5"
              value={inputs.heightCm}
              onChange={(e) => updateField("heightCm", e.target.value)}
              placeholder="168"
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs text-[var(--color-text)]"
            />
          </div>
        </div>
      </div>

      {/* 6 Deterministic Calculator Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. CKD-EPI 2021 eGFR */}
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3" data-testid="calc-card-egfr">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[var(--color-text)]">CKD-EPI 2021 eGFR (Kidney)</h4>
              <p className="text-[11px] text-[var(--color-text-muted)]">KDIGO 2024 Race-Free Equation</p>
            </div>
            {egfr && (
              <span className="text-lg font-black text-[var(--color-primary)] tabular-nums">
                {egfr.value} <span className="text-[11px] font-normal">{egfr.unit}</span>
              </span>
            )}
          </div>
          <div>
            <label htmlFor="calc-creatinine" className="block text-[11px] text-[var(--color-text-muted)] mb-1">
              Serum Creatinine (mg/dL)
            </label>
            <input
              id="calc-creatinine"
              type="number"
              step="0.05"
              value={inputs.creatinine}
              onChange={(e) => updateField("creatinine", e.target.value)}
              placeholder="1.0"
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)]"
            />
          </div>
          {egfr ? (
            <div className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] px-3 py-2 text-xs space-y-0.5">
              <div className="font-bold text-[var(--color-text)]">{egfr.category}</div>
              <div className="text-[11px] text-[var(--color-text-muted)] font-mono">{egfr.formulaSummary}</div>
            </div>
          ) : (
            <p className="text-xs text-[var(--color-text-muted)]">Enter Serum Creatinine &amp; Age (18–120) to compute eGFR.</p>
          )}
        </div>

        {/* 2. FIB-4 Liver Fibrosis */}
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3" data-testid="calc-card-fib4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[var(--color-text)]">FIB-4 Liver Fibrosis Index</h4>
              <p className="text-[11px] text-[var(--color-text-muted)]">ISG / AASLD MASLD Screening</p>
            </div>
            {fib4 && (
              <span className="text-lg font-black text-[var(--color-primary)] tabular-nums">
                {fib4.value} <span className="text-[11px] font-normal">{fib4.unit}</span>
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="calc-ast" className="block text-[11px] text-[var(--color-text-muted)] mb-1">AST/SGOT</label>
              <input id="calc-ast" type="number" value={inputs.ast} onChange={(e) => updateField("ast", e.target.value)} placeholder="32" className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text)]" />
            </div>
            <div>
              <label htmlFor="calc-alt" className="block text-[11px] text-[var(--color-text-muted)] mb-1">ALT/SGPT</label>
              <input id="calc-alt" type="number" value={inputs.alt} onChange={(e) => updateField("alt", e.target.value)} placeholder="36" className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text)]" />
            </div>
            <div>
              <label htmlFor="calc-plt" className="block text-[11px] text-[var(--color-text-muted)] mb-1">Plt (10³/µL)</label>
              <input id="calc-plt" type="number" value={inputs.platelets} onChange={(e) => updateField("platelets", e.target.value)} placeholder="210" className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text)]" />
            </div>
          </div>
          {fib4 ? (
            <div className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] px-3 py-2 text-xs space-y-0.5">
              <div className="font-bold text-[var(--color-text)]">{fib4.category}</div>
              <div className="text-[11px] text-[var(--color-text-muted)] font-mono">{fib4.formulaSummary}</div>
            </div>
          ) : (
            <p className="text-xs text-[var(--color-text-muted)]">Enter AST, ALT, and Platelets (e.g., 1.85 lakhs/cumm = 185).</p>
          )}
        </div>

        {/* 3. HOMA-IR */}
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3" data-testid="calc-card-homair">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[var(--color-text)]">HOMA-IR Insulin Resistance</h4>
              <p className="text-[11px] text-[var(--color-text-muted)]">RSSDI / South Asian Metabolic Criteria</p>
            </div>
            {homaIr && (
              <span className="text-lg font-black text-[var(--color-primary)] tabular-nums">
                {homaIr.value} <span className="text-[11px] font-normal">{homaIr.unit}</span>
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="calc-fglu" className="block text-[11px] text-[var(--color-text-muted)] mb-1">Fasting Glucose (mg/dL)</label>
              <input id="calc-fglu" type="number" value={inputs.fastingGlucose} onChange={(e) => updateField("fastingGlucose", e.target.value)} placeholder="98" className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text)]" />
            </div>
            <div>
              <label htmlFor="calc-fins" className="block text-[11px] text-[var(--color-text-muted)] mb-1">Fasting Insulin (µIU/mL)</label>
              <input id="calc-fins" type="number" step="0.1" value={inputs.fastingInsulin} onChange={(e) => updateField("fastingInsulin", e.target.value)} placeholder="12" className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text)]" />
            </div>
          </div>
          {homaIr ? (
            <div className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] px-3 py-2 text-xs space-y-0.5">
              <div className="font-bold text-[var(--color-text)]">{homaIr.category}</div>
              <div className="text-[11px] text-[var(--color-text-muted)] font-mono">{homaIr.formulaSummary}</div>
            </div>
          ) : (
            <p className="text-xs text-[var(--color-text-muted)]">Enter Fasting Glucose and Fasting Insulin to screen insulin sensitivity.</p>
          )}
        </div>

        {/* 4. ICMR South Asian BMI */}
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3" data-testid="calc-card-bmi">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[var(--color-text)]">ICMR South Asian BMI</h4>
              <p className="text-[11px] text-[var(--color-text-muted)]">Asian Indian Cutoffs (Overweight ≥ 23, Obesity ≥ 25)</p>
            </div>
            {bmi && (
              <span className="text-lg font-black text-[var(--color-primary)] tabular-nums">
                {bmi.value} <span className="text-[11px] font-normal">{bmi.unit}</span>
              </span>
            )}
          </div>
          {bmi ? (
            <div className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] px-3 py-2 text-xs space-y-0.5">
              <div className="font-bold text-[var(--color-text)]">{bmi.category}</div>
              <div className="text-[11px] text-[var(--color-text-muted)] font-mono">{bmi.formulaSummary}</div>
            </div>
          ) : (
            <p className="text-xs text-[var(--color-text-muted)]">Enter Weight (kg) and Height (cm) above to calculate ICMR BMI.</p>
          )}
        </div>

        {/* 5. Albumin-Corrected Calcium */}
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3" data-testid="calc-card-calcium">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[var(--color-text)]">Albumin-Corrected Calcium</h4>
              <p className="text-[11px] text-[var(--color-text-muted)]">Payne Formula</p>
            </div>
            {correctedCa && (
              <span className="text-lg font-black text-[var(--color-primary)] tabular-nums">
                {correctedCa.value} <span className="text-[11px] font-normal">{correctedCa.unit}</span>
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="calc-ca" className="block text-[11px] text-[var(--color-text-muted)] mb-1">Total Calcium (mg/dL)</label>
              <input id="calc-ca" type="number" step="0.1" value={inputs.calcium} onChange={(e) => updateField("calcium", e.target.value)} placeholder="8.6" className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text)]" />
            </div>
            <div>
              <label htmlFor="calc-alb" className="block text-[11px] text-[var(--color-text-muted)] mb-1">Serum Albumin (g/dL)</label>
              <input id="calc-alb" type="number" step="0.1" value={inputs.albumin} onChange={(e) => updateField("albumin", e.target.value)} placeholder="3.5" className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text)]" />
            </div>
          </div>
          {correctedCa && (
            <div className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] px-3 py-2 text-xs font-bold text-[var(--color-text)]">
              {correctedCa.category}
            </div>
          )}
        </div>

        {/* 6. Serum Anion Gap */}
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3" data-testid="calc-card-aniongap">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[var(--color-text)]">Serum Anion Gap</h4>
              <p className="text-[11px] text-[var(--color-text-muted)]">Acid-Base Balance Check</p>
            </div>
            {anionGap && (
              <span className="text-lg font-black text-[var(--color-primary)] tabular-nums">
                {anionGap.value} <span className="text-[11px] font-normal">{anionGap.unit}</span>
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="calc-na" className="block text-[11px] text-[var(--color-text-muted)] mb-1">Na⁺</label>
              <input id="calc-na" type="number" value={inputs.sodium} onChange={(e) => updateField("sodium", e.target.value)} placeholder="140" className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text)]" />
            </div>
            <div>
              <label htmlFor="calc-cl" className="block text-[11px] text-[var(--color-text-muted)] mb-1">Cl⁻</label>
              <input id="calc-cl" type="number" value={inputs.chloride} onChange={(e) => updateField("chloride", e.target.value)} placeholder="104" className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text)]" />
            </div>
            <div>
              <label htmlFor="calc-hco3" className="block text-[11px] text-[var(--color-text-muted)] mb-1">HCO₃⁻</label>
              <input id="calc-hco3" type="number" value={inputs.bicarbonate} onChange={(e) => updateField("bicarbonate", e.target.value)} placeholder="24" className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text)]" />
            </div>
          </div>
          {anionGap && (
            <div className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] px-3 py-2 text-xs font-bold text-[var(--color-text)]">
              {anionGap.category}
            </div>
          )}
        </div>
      </div>

      {/* Optional MedGemma 2 L4 GPU Verification Audit */}
      {readiness?.medgemmaConfigured && computedSummaryList.length > 0 && (
        <div className="rounded-2xl border border-emerald-500/30 bg-[var(--color-surface)] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-[var(--color-text)]">
                Verify Renal &amp; Metabolic Summary with MedGemma 2 (L4 GPU)
              </h4>
              <p className="text-xs text-[var(--color-text-muted)]">
                Passes your exact deterministic scores to MedGemma 2 to generate plain-English context and physician questions.
              </p>
            </div>
            <button
              type="button"
              disabled={isAuditing}
              onClick={runMedGemmaAudit}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-slate-950 hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {isAuditing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cpu className="w-4 h-4" />}
              {isAuditing ? "Auditing on L4 GPU..." : "Audit with MedGemma 2"}
            </button>
          </div>

          {auditError && (
            <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{auditError}</span>
            </div>
          )}

          {auditResult && (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-xs sm:text-sm text-[var(--color-text)] whitespace-pre-wrap leading-relaxed">
              {auditResult.text}
            </div>
          )}
        </div>
      )}

      <p className="text-[11px] text-[var(--color-text-muted)]">
        Educational clinical risk calculators only — values are computed deterministically from published formulas and do not
        replace a registered physician&apos;s diagnosis or clinical judgment.
      </p>
    </div>
  );
}

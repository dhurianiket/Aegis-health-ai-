import React from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Calculator,
  Droplets,
  HeartPulse,
  Scale,
  ShieldCheck,
  Sparkles,
  Repeat,
} from "lucide-react";
import InfoPageLayout from "../InfoPages/InfoPageLayout";
import { SpotlightCard } from "../ui/SpotlightCard";

export interface PublicClinicalToolMeta {
  slug: string;
  path: string;
  title: string;
  shortTitle: string;
  badge: string;
  guideline: string;
  summary: string;
  relatedBlogPath: string;
  relatedBlogLabel: string;
  icon: "kidney" | "glucose" | "liver" | "insulin" | "bmi" | "units";
}

export const PUBLIC_CLINICAL_TOOLS: readonly PublicClinicalToolMeta[] = [
  {
    slug: "egfr-calculator-india",
    path: "/tools/egfr-calculator-india",
    title: "CKD-EPI 2021 eGFR Kidney Function Calculator (India)",
    shortTitle: "eGFR Calculator (CKD-EPI 2021)",
    badge: "KDIGO 2024 · Race-Free",
    guideline: "KDIGO 2024 / Indian Society of Nephrology",
    summary:
      "Compute exact race-free estimated Glomerular Filtration Rate (eGFR) from Serum Creatinine (mg/dL or µmol/L), age, and sex with KDIGO G1–G5 stage guidance.",
    relatedBlogPath: "/blog-creatinine-egfr-kidney",
    relatedBlogLabel: "Read Creatinine & eGFR Guide",
    icon: "kidney",
  },
  {
    slug: "hba1c-calculator-india",
    path: "/tools/hba1c-calculator-india",
    title: "HbA1c to Average Blood Sugar (eAG) Calculator (ICMR / RSSDI)",
    shortTitle: "HbA1c ↔ Average Glucose (eAG)",
    badge: "ICMR / RSSDI · LOINC 4548-4",
    guideline: "ICMR-INDIAB & RSSDI / Nathan ADAG Formula",
    summary:
      "Convert your 90-day HbA1c percentage into Estimated Average Glucose in mg/dL & mmol/L with South Asian prediabetes and diabetes cutoffs.",
    relatedBlogPath: "/blog-hba1c.html",
    relatedBlogLabel: "Read HbA1c Clinical Guide",
    icon: "glucose",
  },
  {
    slug: "fib4-fatty-liver-calculator",
    path: "/tools/fib4-fatty-liver-calculator",
    title: "FIB-4 Fatty Liver (MASLD / NAFLD) Fibrosis Score Calculator",
    shortTitle: "FIB-4 Fatty Liver Index",
    badge: "ISG / AASLD MASLD",
    guideline: "Indian Society of Gastroenterology & AASLD",
    summary:
      "Estimate non-invasive liver fibrosis risk from Age, SGOT (AST), SGPT (ALT), and Platelets — supports Indian lakhs/cumm or 10³/µL lab units.",
    relatedBlogPath: "/blog-fatty-liver-sgpt-fib4",
    relatedBlogLabel: "Read Fatty Liver & SGPT Guide",
    icon: "liver",
  },
  {
    slug: "homa-ir-calculator",
    path: "/tools/homa-ir-calculator",
    title: "HOMA-IR Insulin Resistance Calculator (India & PCOS)",
    shortTitle: "HOMA-IR Insulin Resistance",
    badge: "RSSDI Metabolic Screen",
    guideline: "Matthews Formula / South Asian Metabolic Criteria",
    summary:
      "Check early insulin resistance from Fasting Blood Glucose (mg/dL or mmol/L) and Fasting Insulin (µIU/mL) — widely used for PCOS and pre-diabetes screening.",
    relatedBlogPath: "/blog-hba1c.html",
    relatedBlogLabel: "Read Metabolic & HbA1c Guide",
    icon: "insulin",
  },
  {
    slug: "icmr-south-asian-bmi",
    path: "/tools/icmr-south-asian-bmi",
    title: "ICMR South Asian BMI & Waist-to-Height Calculator (India)",
    shortTitle: "ICMR South Asian BMI",
    badge: "ICMR Asian-Indian Cutoffs",
    guideline: "ICMR / Consensus Guidelines for Asian Indians",
    summary:
      "Uses stricter Indian clinical thresholds (Overweight ≥ 23.0 kg/m², Obesity ≥ 25.0 kg/m²) plus Waist-to-Height visceral fat screening.",
    relatedBlogPath: "/blog-fatty-liver-sgpt-fib4",
    relatedBlogLabel: "Read Cardiometabolic Guide",
    icon: "bmi",
  },
  {
    slug: "indian-lab-unit-converter",
    path: "/tools/indian-lab-unit-converter",
    title: "Indian Lab Report Unit Converter (nmol/L, lakhs/cumm, mmol/L)",
    shortTitle: "Indian Lab Unit Converter",
    badge: "Thyrocare · Metropolis · Lal PathLabs",
    guideline: "IFCC / SI-to-Conventional Indian Lab Factors",
    summary:
      "Instantly convert Vitamin D (nmol/L ↔ ng/mL), Platelets (lakhs/cumm ↔ 10³/µL), Glucose & Lipids (mmol/L ↔ mg/dL), Creatinine (µmol/L ↔ mg/dL), and Hemoglobin (g/L ↔ g/dL).",
    relatedBlogPath: "/blog-vitamin-d-india",
    relatedBlogLabel: "Read Vitamin D nmol/L vs ng/mL Guide",
    icon: "units",
  },
] as const;

function renderToolIcon(icon: PublicClinicalToolMeta["icon"]) {
  switch (icon) {
    case "kidney":
      return <Droplets className="w-5 h-5 text-sky-400" />;
    case "glucose":
      return <Activity className="w-5 h-5 text-emerald-400" />;
    case "liver":
      return <HeartPulse className="w-5 h-5 text-amber-400" />;
    case "insulin":
      return <Calculator className="w-5 h-5 text-violet-400" />;
    case "bmi":
      return <Scale className="w-5 h-5 text-teal-400" />;
    case "units":
      return <Repeat className="w-5 h-5 text-cyan-400" />;
  }
}

export default function ClinicalToolsHub() {
  return (
    <InfoPageLayout activePath="/tools">
      <main className="flex-1 py-14 px-4 md:px-6 font-sans relative z-10">
        <div className="max-w-6xl mx-auto space-y-12">
          {/* Hero */}
          <header className="text-center max-w-3xl mx-auto space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-teal-500/15 border border-teal-400/30 text-teal-300 text-xs font-mono font-bold uppercase tracking-widest">
              <Calculator className="w-3.5 h-3.5" />
              Zero-Login Deterministic Indian Clinical Tools
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-tight">
              Free Clinical Calculators &amp;{" "}
              <span className="bg-gradient-to-r from-teal-300 via-sky-300 to-indigo-300 bg-clip-text text-transparent">
                Indian Lab Unit Converters
              </span>
            </h1>
            <p className="text-slate-300 text-base md:text-lg leading-relaxed">
              Every formula runs deterministically in your browser with zero AI guesswork, zero signup, and zero data sent off your device — grounded in KDIGO 2024, ICMR, RSSDI, and Indian pathology unit standards.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 text-sm font-bold transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                Auto-Calculate From Your Lab PDF (Free)
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/blogs"
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-100 text-sm font-semibold transition-colors"
              >
                Browse Indian Lab Guides
              </Link>
            </div>
          </header>

          {/* Tools Grid */}
          <section aria-label="Deterministic Clinical Calculators">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {PUBLIC_CLINICAL_TOOLS.map((tool) => (
                <SpotlightCard
                  key={tool.slug}
                  spotlightColor="rgba(45, 212, 191, 0.16)"
                  className="bg-[#0B1736]/90 border border-white/10 rounded-3xl p-6 flex flex-col justify-between gap-5 hover:border-teal-400/40 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-10 h-10 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center">
                        {renderToolIcon(tool.icon)}
                      </div>
                      <span className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded-full bg-teal-500/10 text-teal-300 border border-teal-400/25">
                        {tool.badge}
                      </span>
                    </div>
                    <h2 className="text-lg font-extrabold text-white leading-snug">
                      {tool.shortTitle}
                    </h2>
                    <p className="text-sm text-slate-300 leading-relaxed">{tool.summary}</p>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-white/10">
                    <p className="text-[11px] font-mono text-slate-400">{tool.guideline}</p>
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={tool.path}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-teal-400/15 hover:bg-teal-400/25 border border-teal-400/35 text-teal-200 text-xs font-bold transition-colors"
                      >
                        Open Calculator
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                      <Link
                        to={tool.relatedBlogPath}
                        className="text-xs text-sky-300 hover:text-sky-200 underline underline-offset-2"
                      >
                        Guide
                      </Link>
                    </div>
                  </div>
                </SpotlightCard>
              ))}
            </div>
          </section>

          {/* Governance Banner */}
          <section className="rounded-3xl border border-emerald-400/25 bg-emerald-950/25 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                <strong className="text-white">Zero-Hallucination Clinical Math &amp; DPDP Privacy:</strong>{" "}
                All calculations execute locally in TypeScript without sending values to any server. Results are strictly educational — always review scores and treatment decisions with a registered medical practitioner (RMP).
              </div>
            </div>
            <Link
              to="/demo"
              className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-white text-slate-950 text-xs font-bold hover:bg-slate-200 transition-colors"
            >
              Try Full Lab Workspace
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </section>
        </div>
      </main>
    </InfoPageLayout>
  );
}

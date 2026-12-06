import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  FlaskConical,
  Info,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { Medication } from "../../types/health";
import type { LabBiomarker } from "../../services/clinical/drugLabEngine";
import {
  getHaiDefReadiness,
  invokeTxGemmaPharmacology,
  type HaiDefReadiness,
  type TxGemmaPharmacologyResponse,
} from "../../services/ai/haiDefService";

type TxGemmaMode = "interaction_review" | "drug_lab_safety" | "adme_profile";

const MODE_OPTIONS: Array<{ id: TxGemmaMode; label: string; helper: string }> = [
  {
    id: "interaction_review",
    label: "Drug–Drug & CYP450",
    helper: "Checks enzyme overlap, transporter interactions, and tablet spacing.",
  },
  {
    id: "drug_lab_safety",
    label: "Drug–Lab Organ Safety",
    helper: "Cross-checks active medicines against your kidney, liver, and electrolyte labs.",
  },
  {
    id: "adme_profile",
    label: "ADME & Meal Timing",
    helper: "Explains absorption with Indian meals/chai, metabolism, and lab monitoring.",
  },
];

const QUICK_PROMPTS = [
  "Should any of these tablets be spaced away from morning chai, dairy, or calcium/iron?",
  "Which lab markers (kidney eGFR, liver SGPT, potassium) matter most while taking this regimen?",
  "Are there any CYP450 or absorption interactions I should ask my prescribing doctor about?",
];

interface TxGemmaPharmacologyPanelProps {
  medications: Medication[];
  labBiomarkers: LabBiomarker[];
  isAuthenticated: boolean;
}

export default function TxGemmaPharmacologyPanel({
  medications,
  labBiomarkers,
  isAuthenticated,
}: TxGemmaPharmacologyPanelProps) {
  const [readiness, setReadiness] = useState<HaiDefReadiness | null>(null);
  const [mode, setMode] = useState<TxGemmaMode>("interaction_review");
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TxGemmaPharmacologyResponse | null>(null);

  useEffect(() => {
    let active = true;
    getHaiDefReadiness()
      .then((r) => {
        if (active) setReadiness(r);
      })
      .catch(() => {
        if (active) {
          setReadiness({
            medgemmaConfigured: false,
            txgemmaConfigured: false,
            medEncodersConfigured: false,
            checkedAt: Date.now(),
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const gpuAvailable = readiness ? readiness.txgemmaConfigured : true;
  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === mode) ?? MODE_OPTIONS[0];

  const handleRunAudit = async () => {
    if (medications.length === 0) {
      setError("Add at least one active medication before running a TxGemma 9B pharmacology audit.");
      return;
    }
    if (!isAuthenticated) {
      setError("Sign in with your Aegis account to invoke the private Google HAI-DEF TxGemma 9B L4 GPU service.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const medPayload = medications.slice(0, 20).map((m) => ({
        name: m.genericName,
        ...(m.dosage ? { dose: m.dosage } : {}),
        ...(m.frequency ? { frequency: m.frequency } : {}),
      }));
      const labPayload = labBiomarkers.slice(0, 20).map((lab) => ({
        name: lab.testName,
        value: lab.numericValue ?? lab.value,
        ...(lab.unit ? { unit: lab.unit } : {}),
        ...(lab.flag ? { status: lab.flag } : {}),
      }));

      const response = await invokeTxGemmaPharmacology({
        mode,
        medications: medPayload,
        labs: labPayload,
        question: question.trim() || undefined,
      });
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "TxGemma 9B pharmacology audit failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-label="Google HAI-DEF TxGemma 9B Pharmacology Safety Audit"
      data-testid="txgemma-pharmacology-panel"
      className="rounded-[28px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6 space-y-5 shadow-xl"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-300 border border-teal-500/25">
              <FlaskConical className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-300">
                Google HAI-DEF Therapeutics · L4 GPU
              </p>
              <h3 className="text-lg font-bold text-[var(--color-text)] leading-snug">
                TxGemma 9B Pharmacology &amp; ADME Safety Audit
              </h3>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-text-muted)] leading-relaxed pt-1">
            Cross-checks your{" "}
            <strong className="text-[var(--color-text)]">{medications.length} active medication{medications.length === 1 ? "" : "s"}</strong>{" "}
            {labBiomarkers.length > 0 ? (
              <>
                and <strong className="text-[var(--color-text)]">{labBiomarkers.length} lab markers</strong>{" "}
              </>
            ) : null}
            using <strong>google/txgemma-9b-chat</strong> (Q6_K on scale-to-zero NVIDIA L4 GPU) plus deterministic renal,
            hepatic, and absorption-spacing rules.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border ${
            gpuAvailable
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
              : "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          {readiness === null
            ? "Checking TxGemma L4 GPU..."
            : gpuAvailable
              ? "TxGemma 9B Ready · Scale-to-Zero"
              : "TxGemma L4 Offline"}
        </span>
      </div>

      {/* Mode Selector */}
      <div className="space-y-2">
        <div role="tablist" aria-label="Pharmacology audit mode" className="flex flex-wrap gap-2">
          {MODE_OPTIONS.map((opt) => {
            const selected = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={selected}
                data-testid={`txgemma-mode-${opt.id}`}
                onClick={() => setMode(opt.id)}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                  selected
                    ? "bg-teal-600 text-white border-teal-500 shadow-sm"
                    : "bg-[var(--color-bg)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-[var(--color-text-muted)]">{activeModeMeta.helper}</p>
      </div>

      {/* Optional Educational Question */}
      <div className="space-y-2">
        <label
          htmlFor="txgemma-question"
          className="block text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]"
        >
          Optional Pharmacology Question (Indian PHI Scrubbed Before GPU Inference)
        </label>
        <input
          id="txgemma-question"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={600}
          placeholder="e.g. Should I space Levothyroxine away from morning chai or Shelcal calcium?"
          className="w-full min-h-[44px] rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2.5 text-sm text-[var(--color-text)] placeholder-[var(--color-text-faint)] focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        />
        <div className="flex flex-wrap gap-2 pt-0.5">
          {QUICK_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setQuestion(chip)}
              className="text-[11px] font-medium px-3 py-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-teal-500/40 transition-colors text-left"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          data-testid="txgemma-run-btn"
          onClick={() => void handleRunAudit()}
          disabled={loading || medications.length === 0 || !gpuAvailable}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition-colors shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Auditing on TxGemma 9B L4 GPU...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Audit Regimen with TxGemma 9B
            </>
          )}
        </button>

        {!isAuthenticated && (
          <span className="inline-flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300 font-medium">
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Sign in required to invoke private L4 GPU inference (zero-login RxNorm &amp; Drug–Lab Matrix work below).
          </span>
        )}
      </div>

      {error && (
        <div
          role="alert"
          data-testid="txgemma-error"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Results */}
      {result && (
        <div
          data-testid="txgemma-results"
          className="rounded-2xl border border-teal-500/30 bg-[var(--color-bg)] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-300">
                TxGemma 9B Chat · {result.quant || "Q6_K"} on L4 GPU
              </span>
              <h4 className="text-base font-bold text-[var(--color-text)]">
                Pharmacology &amp; ADME Educational Review
              </h4>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {typeof result.phiRedactionsApplied === "number" && (
                <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  PHI Scrubbed ({result.phiRedactionsApplied})
                </span>
              )}
              {typeof result.latency_ms === "number" && (
                <span className="rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] px-2.5 py-1 text-[11px] font-mono text-[var(--color-text-muted)]">
                  {result.latency_ms} ms
                </span>
              )}
            </div>
          </div>

          {result.deterministic_flags && result.deterministic_flags.length > 0 && (
            <div className="space-y-2.5" data-testid="txgemma-deterministic-flags">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                Deterministic Pharmacology Safety Flags
              </p>
              {result.deterministic_flags.map((flag) => {
                const isHigh = flag.severity === "high";
                return (
                  <div
                    key={flag.id}
                    className={`rounded-xl border p-3.5 space-y-1.5 text-xs ${
                      isHigh
                        ? "border-red-500/35 bg-red-500/10 text-red-900 dark:text-red-200"
                        : "border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold flex items-center gap-1.5">
                        {isHigh ? (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        {flag.title}
                      </span>
                      <span className="uppercase font-mono text-[10px] font-bold px-2 py-0.5 rounded-full border border-current">
                        {flag.severity} priority
                      </span>
                    </div>
                    <p className="leading-relaxed opacity-90">{flag.mechanism}</p>
                    <p className="font-semibold pt-0.5">
                      Ask your doctor: &ldquo;{flag.clinician_question}&rdquo;
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          <div className="whitespace-pre-wrap text-sm text-[var(--color-text)] leading-relaxed">
            {result.text}
          </div>

          <p className="text-[11px] text-[var(--color-text-muted)] border-t border-[var(--color-border)] pt-3 leading-relaxed">
            {result.disclaimer ||
              "Educational pharmacology reference powered by Google HAI-DEF TxGemma 9B — never start, stop, or adjust any medicine without consulting a Registered Medical Practitioner (RMP)."}
          </p>
        </div>
      )}
    </section>
  );
}

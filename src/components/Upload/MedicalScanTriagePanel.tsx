import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Cpu,
  ImagePlus,
  Layers,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  getHaiDefReadiness,
  invokeMedGemmaAudit,
  triageMedicalImageWithMedSigLip,
  type HaiDefReadiness,
  type MedGemmaAuditResponse,
  type MedSigLipTriageResponse,
} from "../../services/ai/haiDefService";
import DicomStudyVaultPanel from "./DicomStudyVaultPanel";

type ScanModality = "chest_xray" | "dermatology" | "ecg_strip" | "general";

const MODALITY_OPTIONS: ReadonlyArray<{ id: ScanModality; label: string; hint: string }> = [
  { id: "chest_xray", label: "Chest X-Ray", hint: "PA/AP radiograph triage & longitudinal comparison" },
  { id: "dermatology", label: "Dermatology", hint: "Skin lesion or rash visual triage" },
  { id: "ecg_strip", label: "ECG Strip", hint: "12-lead or rhythm strip screening" },
  { id: "general", label: "General Scan", hint: "Other diagnostic scan or clinical image" },
];

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

async function readImageFileAsBase64(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  const mime = file.type === "image/jpg" ? "image/jpeg" : file.type;
  if (!ALLOWED_IMAGE_MIME.has(mime)) {
    throw new Error("Please upload a JPEG, PNG, or WEBP medical image.");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("Image exceeds the 6 MB limit. Please choose a smaller image.");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = dataUrl.indexOf(",");
      if (commaIdx < 0) {
        reject(new Error("Could not decode the selected image file."));
        return;
      }
      resolve({
        base64: dataUrl.slice(commaIdx + 1),
        mimeType: mime,
        previewUrl: dataUrl,
      });
    };
    reader.onerror = () => reject(new Error("Failed to read the selected image file."));
    reader.readAsDataURL(file);
  });
}

export default function MedicalScanTriagePanel() {
  const [readiness, setReadiness] = useState<HaiDefReadiness | null>(null);
  const [modality, setModality] = useState<ScanModality>("chest_xray");
  const [primaryImage, setPrimaryImage] = useState<{
    name: string;
    base64: string;
    mimeType: string;
    previewUrl: string;
  } | null>(null);
  const [baselineImage, setBaselineImage] = useState<{
    name: string;
    base64: string;
    mimeType: string;
    previewUrl: string;
  } | null>(null);
  const [clinicalNote, setClinicalNote] = useState("");
  const [ageYears, setAgeYears] = useState("");
  const [sex, setSex] = useState<"" | "male" | "female">("");
  const [creatinine, setCreatinine] = useState("");

  const [isRunning, setIsRunning] = useState<"idle" | "siglip" | "medgemma" | "full">("idle");
  const [error, setError] = useState<string | null>(null);
  const [triageResult, setTriageResult] = useState<MedSigLipTriageResponse | null>(null);
  const [medgemmaResult, setMedgemmaResult] = useState<MedGemmaAuditResponse | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    void getHaiDefReadiness().then((status) => {
      if (active) setReadiness(status);
    });
    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, []);

  const handlePrimaryFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setTriageResult(null);
    setMedgemmaResult(null);
    try {
      const encoded = await readImageFileAsBase64(file);
      setPrimaryImage({ name: file.name, ...encoded });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load scan image.");
    }
  };

  const handleBaselineFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const encoded = await readImageFileAsBase64(file);
      setBaselineImage({ name: file.name, ...encoded });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load baseline image.");
    }
  };

  const buildCalculatorInputs = (): Record<string, unknown> | undefined => {
    const scr = Number(creatinine);
    const age = Number(ageYears);
    if (Number.isFinite(scr) && scr > 0 && Number.isFinite(age) && age >= 18 && age <= 120 && sex) {
      return {
        serum_creatinine_mg_dl: scr,
        age_years: age,
        sex,
      };
    }
    return undefined;
  };

  const startController = () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    return ctrl;
  };

  const runSigLip = async () => {
    if (!primaryImage) {
      setError("Please select a medical scan image first.");
      return;
    }
    setError(null);
    setIsRunning("siglip");
    const ctrl = startController();
    try {
      const res = await triageMedicalImageWithMedSigLip({
        imageBase64: primaryImage.base64,
        baselineImageBase64: baselineImage?.base64,
        modality,
        signal: ctrl.signal,
      });
      setTriageResult(res);
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setError(err instanceof Error ? err.message : "MedSigLIP-448 visual triage failed.");
      }
    } finally {
      if (!ctrl.signal.aborted) setIsRunning("idle");
    }
  };

  const runMedGemma = async (triageContext?: MedSigLipTriageResponse | null) => {
    if (!primaryImage) {
      setError("Please select a medical scan image first.");
      return;
    }
    setError(null);
    setIsRunning((prev) => (prev === "full" ? "full" : "medgemma"));
    const ctrl = startController();
    try {
      const topFindings = triageContext?.findings
        ?.slice(0, 3)
        .map((f) => `${f.label} (${Math.round(f.score * 100)}%)`)
        .join("; ");
      const userPrompt = [
        `Provide a structured, non-diagnostic imaging triage summary for this ${modality.replace("_", " ")} scan.`,
        topFindings ? `MedSigLIP-448 visual indicators: ${topFindings}.` : "",
        triageContext?.longitudinal_similarity !== undefined && triageContext?.longitudinal_similarity !== null
          ? `Longitudinal cosine similarity vs prior baseline scan: ${(triageContext.longitudinal_similarity * 100).toFixed(1)}%.`
          : "",
        clinicalNote.trim() ? `Patient context: ${clinicalNote.trim()}` : "",
        "Highlight image quality, key observations for a specialist to verify, and 3 concise questions for the attending doctor.",
      ]
        .filter(Boolean)
        .join(" ");

      const res = await invokeMedGemmaAudit({
        mode: "imaging_triage",
        messages: [{ role: "user", content: userPrompt }],
        imageBase64: primaryImage.base64,
        imageMimeType: primaryImage.mimeType,
        calculatorInputs: buildCalculatorInputs(),
        signal: ctrl.signal,
      });
      setMedgemmaResult(res);
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setError(err instanceof Error ? err.message : "MedGemma 2 synthesis failed.");
      }
    } finally {
      if (!ctrl.signal.aborted) setIsRunning("idle");
    }
  };

  const runFullAnalysis = async () => {
    if (!primaryImage) {
      setError("Please select a medical scan image first.");
      return;
    }
    setError(null);
    setIsRunning("full");
    const ctrl = startController();
    try {
      const siglip = await triageMedicalImageWithMedSigLip({
        imageBase64: primaryImage.base64,
        baselineImageBase64: baselineImage?.base64,
        modality,
        signal: ctrl.signal,
      });
      setTriageResult(siglip);
      if (ctrl.signal.aborted) return;

      const topFindings = siglip.findings
        .slice(0, 3)
        .map((f) => `${f.label} (${Math.round(f.score * 100)}%)`)
        .join("; ");
      const userPrompt = [
        `Provide a structured, non-diagnostic imaging triage summary for this ${modality.replace("_", " ")} scan.`,
        `MedSigLIP-448 visual indicators: ${topFindings}.`,
        siglip.longitudinal_similarity !== undefined && siglip.longitudinal_similarity !== null
          ? `Longitudinal cosine similarity vs prior baseline scan: ${(siglip.longitudinal_similarity * 100).toFixed(1)}%.`
          : "",
        clinicalNote.trim() ? `Patient context: ${clinicalNote.trim()}` : "",
        "List observations to confirm with a specialist and 3 concise doctor questions.",
      ]
        .filter(Boolean)
        .join(" ");

      const mg = await invokeMedGemmaAudit({
        mode: "imaging_triage",
        messages: [{ role: "user", content: userPrompt }],
        imageBase64: primaryImage.base64,
        imageMimeType: primaryImage.mimeType,
        calculatorInputs: buildCalculatorInputs(),
        signal: ctrl.signal,
      });
      setMedgemmaResult(mg);
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setError(err instanceof Error ? err.message : "Full medical scan analysis failed.");
      }
    } finally {
      if (!ctrl.signal.aborted) setIsRunning("idle");
    }
  };

  const gpuAvailable = readiness ? readiness.medgemmaConfigured || readiness.medEncodersConfigured : true;

  return (
    <div className="space-y-6" data-testid="medical-scan-triage-panel">
      {/* Header & L4 GPU Readiness */}
      <div className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-[var(--color-primary)]" />
              <h3 className="text-lg font-bold text-[var(--color-text)]">
                Medical Scan Visual Triage &amp; Multimodal Synthesis
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-[var(--color-text-muted)] mt-1">
              Powered by Google HAI-DEF <strong>MedSigLIP-448</strong> (zero-shot scan triage + longitudinal comparison) and{" "}
              <strong>MedGemma 2 E4B</strong> on scale-to-zero NVIDIA L4 GPUs.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
              gpuAvailable
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                : "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {readiness === null
              ? "Checking L4 GPU status..."
              : gpuAvailable
                ? "L4 GPU Ready · Scale-to-Zero"
                : "L4 GPU Offline"}
          </span>
        </div>

        {/* Modality selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Scan modality">
          {MODALITY_OPTIONS.map((opt) => {
            const active = modality === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setModality(opt.id)}
                className={`rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                  active
                    ? "border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-text)] shadow-xs"
                    : "border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-muted)] hover:border-[var(--color-primary)]/40"
                }`}
              >
                <div className="text-xs font-bold text-[var(--color-text)]">{opt.label}</div>
                <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 leading-snug">{opt.hint}</div>
              </button>
            );
          })}
        </div>

        {/* Primary & optional baseline scan uploads */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="rounded-2xl border-2 border-dashed border-[var(--color-border)] bg-[var(--color-bg)] p-4 flex flex-col gap-2 cursor-pointer hover:border-[var(--color-primary)]/60 transition-colors">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-1.5">
              <ImagePlus className="w-4 h-4 text-[var(--color-primary)]" />
              Current Scan Image (Required)
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Upload primary medical scan image"
              onChange={handlePrimaryFile}
              className="text-xs text-[var(--color-text-muted)] file:mr-3 file:rounded-lg file:border-0 file:bg-[var(--color-primary)]/15 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[var(--color-primary)]"
            />
            {primaryImage && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <img
                  src={primaryImage.previewUrl}
                  alt="Primary medical scan preview"
                  className="h-14 w-14 rounded-lg object-cover border border-[var(--color-border)]"
                />
                <span className="text-xs text-[var(--color-text)] truncate flex-1">{primaryImage.name}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setPrimaryImage(null);
                  }}
                  aria-label="Remove primary scan"
                  className="p-1 rounded-lg hover:bg-red-500/10 text-[var(--color-text-muted)] hover:text-red-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </label>

          <label className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-bg)] p-4 flex flex-col gap-2 cursor-pointer hover:border-[var(--color-primary)]/60 transition-colors">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-sky-500" />
              Prior Baseline Scan (Optional · Longitudinal Delta)
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Upload prior baseline medical scan image"
              onChange={handleBaselineFile}
              className="text-xs text-[var(--color-text-muted)] file:mr-3 file:rounded-lg file:border-0 file:bg-sky-500/15 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-sky-600 dark:file:text-sky-300"
            />
            {baselineImage && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <img
                  src={baselineImage.previewUrl}
                  alt="Baseline medical scan preview"
                  className="h-14 w-14 rounded-lg object-cover border border-[var(--color-border)]"
                />
                <span className="text-xs text-[var(--color-text)] truncate flex-1">{baselineImage.name}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setBaselineImage(null);
                  }}
                  aria-label="Remove baseline scan"
                  className="p-1 rounded-lg hover:bg-red-500/10 text-[var(--color-text-muted)] hover:text-red-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </label>
        </div>

        {/* Optional Clinical Context & Renal Inputs */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Clinical Context / Question (Optional)
            </label>
            <input
              type="text"
              value={clinicalNote}
              onChange={(e) => setClinicalNote(e.target.value)}
              placeholder="e.g., Persistent dry cough for 2 weeks, checking follow-up X-ray"
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs text-[var(--color-text)]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Age (yrs)
            </label>
            <input
              type="number"
              min={18}
              max={120}
              value={ageYears}
              onChange={(e) => setAgeYears(e.target.value)}
              placeholder="55"
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs text-[var(--color-text)]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Sex
            </label>
            <select
              value={sex}
              onChange={(e) => setSex(e.target.value as "" | "male" | "female")}
              aria-label="Patient sex for deterministic eGFR"
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs text-[var(--color-text)]"
            >
              <option value="">Optional</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Creatinine (mg/dL)
            </label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={creatinine}
              onChange={(e) => setCreatinine(e.target.value)}
              placeholder="1.1"
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs text-[var(--color-text)]"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={!primaryImage || isRunning !== "idle"}
            onClick={runFullAnalysis}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 py-2.5 text-xs font-bold text-slate-950 hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {isRunning === "full" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Run Full Scan Analysis
          </button>
          <button
            type="button"
            disabled={!primaryImage || isRunning !== "idle"}
            onClick={runSigLip}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2.5 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)]/60 disabled:opacity-50 cursor-pointer"
          >
            {isRunning === "siglip" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Activity className="w-4 h-4" />}
            Visual Triage (MedSigLIP-448)
          </button>
          <button
            type="button"
            disabled={!primaryImage || isRunning !== "idle"}
            onClick={() => runMedGemma(triageResult)}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2.5 text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)]/60 disabled:opacity-50 cursor-pointer"
          >
            {isRunning === "medgemma" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cpu className="w-4 h-4" />}
            Multimodal Synthesis (MedGemma 2)
          </button>
          {isRunning !== "idle" && (
            <button
              type="button"
              onClick={() => {
                abortRef.current?.abort();
                setIsRunning("idle");
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-300 cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>

        <p className="text-[11px] text-[var(--color-text-muted)]">
          First request wakes scale-to-zero NVIDIA L4 GPU in ~30–65s; warm follow-ups complete in &lt; 5s. Text inputs are
          automatically scrubbed for Indian PHI before reaching the GPU region.
        </p>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-200 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* MedSigLIP-448 Results */}
      {triageResult && (
        <div
          className="rounded-3xl border border-sky-500/30 bg-[var(--color-surface)] p-5 sm:p-6 space-y-4"
          data-testid="medsiglip-results"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-500">
                MedSigLIP-448 Zero-Shot Visual Triage
              </span>
              <h4 className="text-base font-bold text-[var(--color-text)]">
                Ranked Visual Indicators ({triageResult.modality.replace("_", " ")})
              </h4>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {typeof triageResult.longitudinal_similarity === "number" && (
                <span className="rounded-full bg-indigo-500/15 border border-indigo-400/35 px-3 py-1 text-xs font-bold text-indigo-700 dark:text-indigo-200 tabular-nums">
                  Longitudinal Stability: {(triageResult.longitudinal_similarity * 100).toFixed(1)}%
                </span>
              )}
              {typeof triageResult.latency_ms === "number" && (
                <span className="rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] px-2.5 py-1 text-[11px] font-mono text-[var(--color-text-muted)]">
                  {triageResult.latency_ms} ms
                </span>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            {triageResult.findings.map((finding) => {
              const pct = Math.max(0, Math.min(100, Math.round(finding.score * 1000) / 10));
              return (
                <div key={finding.label} className="space-y-1">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-[var(--color-text)] font-medium">{finding.label}</span>
                    <span className="font-mono font-bold text-[var(--color-text)] tabular-nums">{pct}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[var(--color-bg)] overflow-hidden border border-[var(--color-border)]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-teal-400"
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
            {triageResult.disclaimer ||
              "Zero-shot visual triage indicator only — NOT a radiology or dermatology diagnosis. Review with a licensed specialist."}
          </p>
        </div>
      )}

      {/* MedGemma 2 Synthesis Results */}
      {medgemmaResult && (
        <div
          className="rounded-3xl border border-emerald-500/30 bg-[var(--color-surface)] p-5 sm:p-6 space-y-4"
          data-testid="medgemma-results"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-500">
                MedGemma 2 E4B · Native BF16 on L4 GPU
              </span>
              <h4 className="text-base font-bold text-[var(--color-text)]">Multimodal Clinical Synthesis</h4>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {typeof medgemmaResult.phiRedactionsApplied === "number" && (
                <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  PHI Scrubbed ({medgemmaResult.phiRedactionsApplied})
                </span>
              )}
              {typeof medgemmaResult.latency_ms === "number" && (
                <span className="rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] px-2.5 py-1 text-[11px] font-mono text-[var(--color-text-muted)]">
                  {medgemmaResult.latency_ms} ms
                </span>
              )}
            </div>
          </div>

          {medgemmaResult.deterministic_calculators &&
            Object.keys(medgemmaResult.deterministic_calculators).length > 0 && (
              <div className="flex flex-wrap gap-2">
                {Object.entries(medgemmaResult.deterministic_calculators).map(([key, calc]) => (
                  <span
                    key={key}
                    className="rounded-xl border border-teal-500/35 bg-teal-500/10 px-3 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-200 tabular-nums"
                  >
                    {key.replace(/_/g, " ").toUpperCase()}: {calc.value} {calc.unit}
                  </span>
                ))}
              </div>
            )}

          <div className="whitespace-pre-wrap text-sm text-[var(--color-text)] leading-relaxed rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] p-4">
            {medgemmaResult.text}
          </div>

          <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
            {medgemmaResult.disclaimer ||
              "AI clinical decision support synthesis only — verify with a registered medical practitioner."}
          </p>
        </div>
      )}

      {/* Phase 4: Mumbai Cloud Healthcare DICOM Store (PACS / STOW-RS Vault) */}
      <DicomStudyVaultPanel />
    </div>
  );
}

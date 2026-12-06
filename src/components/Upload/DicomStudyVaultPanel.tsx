import React, { useEffect, useState } from "react";
import {
  Database,
  FileCode2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  Eye,
  AlertCircle,
  Image as ImageIcon,
  Sparkles,
  ScanSearch,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import {
  deleteCloudDicomStudy,
  fileToDicomBase64,
  getCloudDicomRenderedFrame,
  getCloudDicomStudyMetadata,
  listCloudDicomStudies,
  uploadCloudDicomStudy,
  type CloudDicomMetadataResponse,
  type CloudDicomRenderedResponse,
  type CloudDicomStudy,
} from "../../services/clinical/cloudDicomService";
import {
  invokeMedGemmaAudit,
  triageMedicalImageWithMedSigLip,
  type MedGemmaAuditResponse,
  type MedSigLipTriageResponse,
} from "../../services/ai/haiDefService";

function mapDicomModalityToSigLip(
  modality?: string,
): "chest_xray" | "dermatology" | "ecg_strip" | "general" {
  const m = (modality || "").trim().toUpperCase();
  if (m === "CR" || m === "DX" || m === "XR") return "chest_xray";
  if (m === "ECG" || m === "EKG") return "ecg_strip";
  return "general";
}

export default function DicomStudyVaultPanel() {
  const { user } = useAuth();
  const [studies, setStudies] = useState<CloudDicomStudy[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedMeta, setSelectedMeta] = useState<CloudDicomMetadataResponse | null>(null);
  const [renderedFrame, setRenderedFrame] = useState<CloudDicomRenderedResponse | null>(null);
  const [loadingRenderUid, setLoadingRenderUid] = useState<string | null>(null);
  const [triageLoading, setTriageLoading] = useState(false);
  const [medgemmaLoading, setMedgemmaLoading] = useState(false);
  const [siglipResult, setSiglipResult] = useState<MedSigLipTriageResponse | null>(null);
  const [medgemmaResult, setMedgemmaResult] = useState<MedGemmaAuditResponse | null>(null);
  const [modalityHint, setModalityHint] = useState("CR");
  const [descHint, setDescHint] = useState("");

  const loadStudies = async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const res = await listCloudDicomStudies();
      setStudies(res.studies || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Mumbai DICOM Vault studies.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      void loadStudies();
    }
  }, [user?.uid]);

  const handleDicomUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!user) {
      setError("Sign in to store DICOM studies in Mumbai Cloud Healthcare.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError("DICOM (.dcm) files must be 15 MB or smaller.");
      return;
    }

    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const dicomBase64 = await fileToDicomBase64(file);
      const result = await uploadCloudDicomStudy({
        dicomBase64,
        fileName: file.name,
        modality: modalityHint,
        studyDescription: descHint.trim() || undefined,
      });
      setNotice(
        `Stored ${result.fileName} (${result.modality}) in Mumbai Cloud Healthcare DICOM Store (UID ${result.studyInstanceUid.slice(0, 22)}…).`,
      );
      setDescHint("");
      await loadStudies();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload DICOM (.dcm) file.");
    } finally {
      setUploading(false);
    }
  };

  const handleInspectMetadata = async (studyUid: string) => {
    setError(null);
    try {
      const meta = await getCloudDicomStudyMetadata(studyUid);
      setSelectedMeta(meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to inspect study metadata.");
    }
  };

  const handleRenderPreview = async (studyUid: string) => {
    setError(null);
    setLoadingRenderUid(studyUid);
    setSiglipResult(null);
    setMedgemmaResult(null);
    try {
      const frame = await getCloudDicomRenderedFrame(studyUid);
      setRenderedFrame(frame);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to render DICOM image frame via WADO-RS.");
    } finally {
      setLoadingRenderUid(null);
    }
  };

  const handleRunSigLipOnDicom = async () => {
    if (!renderedFrame) return;
    setError(null);
    setTriageLoading(true);
    try {
      const res = await triageMedicalImageWithMedSigLip({
        imageBase64: renderedFrame.imageBase64,
        modality: mapDicomModalityToSigLip(renderedFrame.modality),
      });
      setSiglipResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "MedSigLIP-448 visual triage failed.");
    } finally {
      setTriageLoading(false);
    }
  };

  const handleRunMedGemmaOnDicom = async () => {
    if (!renderedFrame) return;
    setError(null);
    setMedgemmaLoading(true);
    try {
      const res = await invokeMedGemmaAudit({
        mode: "imaging_triage",
        imageBase64: renderedFrame.imageBase64,
        imageMimeType: renderedFrame.mimeType,
        messages: [
          {
            role: "user",
            content: `Review this rendered DICOM (${renderedFrame.modality}) radiology frame and provide a clear, non-diagnostic educational visual summary plus 3 questions the patient should ask their radiologist or physician.`,
          },
        ],
      });
      setMedgemmaResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "MedGemma 2 26B-A4B imaging review failed.");
    } finally {
      setMedgemmaLoading(false);
    }
  };

  const handleDeleteStudy = async (studyUid: string) => {
    setError(null);
    setNotice(null);
    try {
      await deleteCloudDicomStudy(studyUid);
      setStudies((prev) => prev.filter((s) => s.studyInstanceUid !== studyUid));
      if (selectedMeta?.studyInstanceUid === studyUid) {
        setSelectedMeta(null);
      }
      if (renderedFrame?.studyInstanceUid === studyUid) {
        setRenderedFrame(null);
        setSiglipResult(null);
        setMedgemmaResult(null);
      }
      setNotice("DICOM study permanently erased from Mumbai Cloud Healthcare & FHIR ownership index (DPDP Sec 12).");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete DICOM study.");
    }
  };

  return (
    <div
      data-testid="dicom-study-vault-panel"
      className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-[var(--color-text)]">
                Mumbai Cloud Healthcare DICOM Store (PACS / STOW-RS)
              </h4>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="w-3 h-3" /> asia-south1 · Zero-IDOR
              </span>
            </div>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              Archive raw hospital <code>.dcm</code> radiology studies directly to <code>aegis-dicom-store</code> (Mumbai) with tenant-isolated FHIR ownership and one-click DPDP erasure.
            </p>
          </div>
        </div>
        {user && (
          <button
            type="button"
            onClick={() => void loadStudies()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-semibold text-[var(--color-text)] hover:opacity-80"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        )}
      </div>

      {/* Upload Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
        <div className="md:col-span-3">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
            Modality Hint
          </label>
          <select
            value={modalityHint}
            onChange={(e) => setModalityHint(e.target.value)}
            aria-label="DICOM modality hint"
            className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs text-[var(--color-text)]"
          >
            <option value="CR">CR — Computed Radiography (X-Ray)</option>
            <option value="DX">DX — Digital Radiography</option>
            <option value="CT">CT — Computed Tomography</option>
            <option value="MR">MR — MRI</option>
            <option value="US">US — Ultrasound</option>
            <option value="ECG">ECG — Waveform / Strip</option>
          </select>
        </div>
        <div className="md:col-span-5">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
            Study Label (Optional)
          </label>
          <input
            type="text"
            value={descHint}
            onChange={(e) => setDescHint(e.target.value)}
            placeholder="e.g., Chest PA Baseline — Suburban Diagnostics"
            className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs text-[var(--color-text)]"
          />
        </div>
        <div className="md:col-span-4">
          <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer transition-colors">
            {uploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Uploading via STOW-RS…
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" /> Store DICOM (.dcm) Study
              </>
            )}
            <input
              type="file"
              accept=".dcm,application/dicom"
              aria-label="Upload DICOM Part 10 study file"
              disabled={uploading}
              onChange={handleDicomUpload}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Owned Studies List */}
      {!user ? (
        <p className="text-xs text-[var(--color-text-muted)]">
          Sign in to archive and inspect hospital <code>.dcm</code> studies in your private Mumbai Cloud Healthcare vault.
        </p>
      ) : studies.length === 0 && !loading ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-xs text-[var(--color-text-muted)] flex items-center gap-2.5">
          <FileCode2 className="w-4 h-4 shrink-0 text-sky-500" />
          <span>No DICOM Part 10 studies archived yet. Upload a hospital <code>.dcm</code> file above to store it in <code>asia-south1</code>.</span>
        </div>
      ) : (
        <div className="space-y-2">
          {studies.map((study) => (
            <div
              key={study.studyInstanceUid}
              className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[11px] font-bold">
                    {study.modality}
                  </span>
                  <span className="text-xs font-bold text-[var(--color-text)] truncate">
                    {study.studyDescription}
                  </span>
                  {study.studyDate && (
                    <span className="text-[11px] text-[var(--color-text-muted)] font-mono">
                      {study.studyDate}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--color-text-muted)] font-mono truncate mt-0.5">
                  UID: {study.studyInstanceUid} · {study.fileName}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <button
                  type="button"
                  data-testid={`dicom-preview-btn-${study.studyInstanceUid}`}
                  onClick={() => void handleRenderPreview(study.studyInstanceUid)}
                  disabled={loadingRenderUid === study.studyInstanceUid}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600/15 border border-sky-500/35 text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-600/25 disabled:opacity-50"
                >
                  {loadingRenderUid === study.studyInstanceUid ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5" />
                  )}
                  Preview &amp; AI
                </button>
                <button
                  type="button"
                  onClick={() => void handleInspectMetadata(study.studyInstanceUid)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] text-[11px] font-semibold text-[var(--color-text)] hover:bg-[var(--color-surface)]"
                >
                  <Eye className="w-3.5 h-3.5" /> Metadata
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteStudy(study.studyInstanceUid)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/30 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Erase
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {renderedFrame && (
        <div
          data-testid="dicom-rendered-viewer"
          className="rounded-2xl border border-sky-500/35 bg-[var(--color-bg)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-sky-700 dark:text-sky-300">
                WADO-RS Rendered Frame ({renderedFrame.modality} · {renderedFrame.region})
              </p>
              <p className="text-[11px] font-mono text-[var(--color-text-muted)]">
                SOP UID: {renderedFrame.sopInstanceUid} · {(renderedFrame.byteLength / 1024).toFixed(1)} KB
              </p>
            </div>
            <button
              type="button"
              aria-label="Close DICOM preview"
              onClick={() => {
                setRenderedFrame(null);
                setSiglipResult(null);
                setMedgemmaResult(null);
              }}
              className="p-1.5 rounded-lg border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-5 rounded-xl overflow-hidden border border-[var(--color-border)] bg-black flex items-center justify-center">
              <img
                src={`data:${renderedFrame.mimeType};base64,${renderedFrame.imageBase64}`}
                alt={`Rendered DICOM ${renderedFrame.modality} preview`}
                className="max-h-64 w-auto object-contain"
              />
            </div>
            <div className="md:col-span-7 space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="dicom-siglip-btn"
                  onClick={() => void handleRunSigLipOnDicom()}
                  disabled={triageLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold disabled:opacity-50 transition-colors"
                >
                  {triageLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ScanSearch className="w-3.5 h-3.5" />
                  )}
                  MedSigLIP-448 Triage
                </button>
                <button
                  type="button"
                  data-testid="dicom-medgemma-btn"
                  onClick={() => void handleRunMedGemmaOnDicom()}
                  disabled={medgemmaLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 transition-colors"
                >
                  {medgemmaLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  MedGemma 2 26B-A4B Review
                </button>
              </div>

              {siglipResult && (
                <div
                  data-testid="dicom-siglip-result"
                  className="rounded-xl border border-teal-500/30 bg-teal-500/5 p-3 space-y-2 text-xs"
                >
                  <p className="font-bold text-teal-700 dark:text-teal-300">
                    MedSigLIP-448 Visual Triage ({siglipResult.modality})
                  </p>
                  <div className="space-y-1.5">
                    {(siglipResult.findings || []).slice(0, 4).map((f) => (
                      <div key={f.label} className="space-y-0.5">
                        <div className="flex justify-between gap-2 text-[11px]">
                          <span className="text-[var(--color-text)] truncate">{f.label}</span>
                          <span className="font-mono font-bold text-teal-600 dark:text-teal-300">
                            {Math.round(f.score * 100)}%
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-teal-500"
                            style={{ width: `${Math.min(100, Math.max(2, Math.round(f.score * 100)))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[10px] text-[var(--color-text-muted)]">
                    {siglipResult.disclaimer || "Zero-shot visual triage indicator only — NOT a radiology diagnosis. Review with a licensed specialist."}
                  </p>
                </div>
              )}

              {medgemmaResult && (
                <div
                  data-testid="dicom-medgemma-result"
                  className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3 space-y-1.5 text-xs"
                >
                  <p className="font-bold text-indigo-700 dark:text-indigo-300">
                    MedGemma 2 26B-A4B Educational Imaging Review
                  </p>
                  <p className="whitespace-pre-wrap text-[var(--color-text)] leading-relaxed">
                    {medgemmaResult.text}
                  </p>
                  <p className="text-[10px] text-[var(--color-text-muted)]">
                    {medgemmaResult.disclaimer || "Educational synthesis only — confirm all radiology findings with a Registered Medical Practitioner (RMP)."}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {selectedMeta && (
        <div className="rounded-2xl border border-sky-500/30 bg-sky-500/5 p-3.5 text-xs space-y-1">
          <p className="font-bold text-sky-700 dark:text-sky-300">
            DICOMweb Study Metadata ({selectedMeta.region} · {selectedMeta.dicomStoreId})
          </p>
          <p className="text-[var(--color-text)]">
            Instances: <strong>{selectedMeta.summary.instanceCount}</strong> · Modalities:{" "}
            <strong>{selectedMeta.summary.modalities.join(", ") || "OT"}</strong>
            {selectedMeta.summary.bodyPartExamined
              ? ` · Body Part: ${selectedMeta.summary.bodyPartExamined}`
              : ""}
            {selectedMeta.summary.rows && selectedMeta.summary.columns
              ? ` · Matrix: ${selectedMeta.summary.rows}×${selectedMeta.summary.columns}`
              : ""}
          </p>
        </div>
      )}
    </div>
  );
}

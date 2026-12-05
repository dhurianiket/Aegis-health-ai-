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
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import {
  deleteCloudDicomStudy,
  fileToDicomBase64,
  getCloudDicomStudyMetadata,
  listCloudDicomStudies,
  uploadCloudDicomStudy,
  type CloudDicomMetadataResponse,
  type CloudDicomStudy,
} from "../../services/clinical/cloudDicomService";

export default function DicomStudyVaultPanel() {
  const { user } = useAuth();
  const [studies, setStudies] = useState<CloudDicomStudy[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedMeta, setSelectedMeta] = useState<CloudDicomMetadataResponse | null>(null);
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

  const handleDeleteStudy = async (studyUid: string) => {
    setError(null);
    setNotice(null);
    try {
      await deleteCloudDicomStudy(studyUid);
      setStudies((prev) => prev.filter((s) => s.studyInstanceUid !== studyUid));
      if (selectedMeta?.studyInstanceUid === studyUid) {
        setSelectedMeta(null);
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
              <div className="flex items-center gap-1.5 shrink-0">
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

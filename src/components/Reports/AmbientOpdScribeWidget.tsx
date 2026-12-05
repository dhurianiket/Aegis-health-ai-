import React, { useState, useRef, useEffect } from "react";
import {
  Mic,
  Square,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Languages,
  ArrowRight,
} from "lucide-react";
import {
  transcribeAndScribeAmbientOpd,
  transcribeAudioAndScribeOpd,
  type IndicScribeResult,
} from "../../services/ai/indicAmbientScribeService";

interface AmbientOpdScribeWidgetProps {
  patientContext?: string;
  onApplyToSbar?: (result: IndicScribeResult) => void;
}

const LANGUAGE_OPTIONS = [
  "Auto-detect Indic (Hindi / Marathi / Tamil / Telugu / Hinglish)",
  "Hindi / Hinglish",
  "Marathi",
  "Tamil",
  "Telugu",
  "Indian English",
];

const MAX_RECORDING_SECONDS = 300; // 5 minutes

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

export default function AmbientOpdScribeWidget({
  patientContext,
  onApplyToSbar,
}: AmbientOpdScribeWidgetProps) {
  const [languageHint, setLanguageHint] = useState(LANGUAGE_OPTIONS[0]);
  const [manualTranscript, setManualTranscript] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scribeResult, setScribeResult] = useState<IndicScribeResult | null>(null);
  const [applied, setApplied] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanupRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
  };

  useEffect(() => {
    return () => cleanupRecording();
  }, []);

  const stopRecordingAndTranscribe = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      cleanupRecording();
    }
  };

  const startRecording = async () => {
    setError(null);
    setApplied(false);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Microphone recording is unavailable in this browser. Paste or type the consultation notes below.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || preferredMime || "audio/webm";
        const recordedChunks = [...chunksRef.current];
        cleanupRecording();

        if (recordedChunks.length === 0) {
          setError("No audio captured. Please try recording again.");
          return;
        }

        const audioBlob = new Blob(recordedChunks, { type: mimeType });
        if (audioBlob.size > 8 * 1024 * 1024) {
          setError("Recording exceeds the 8 MB limit. Please keep clips under 5 minutes.");
          return;
        }

        setIsProcessing(true);
        try {
          const audioBase64 = await blobToBase64(audioBlob);
          const result = await transcribeAudioAndScribeOpd({
            audioBase64,
            mimeType,
            sourceLanguageHint: languageHint,
            patientContext,
          });
          setScribeResult(result);
          setManualTranscript(result.rawTranscript);
        } catch (err: any) {
          setError(err?.message || "Unable to transcribe audio right now. You can paste notes below.");
        } finally {
          setIsProcessing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      setIsRecording(true);
      setElapsedSec(0);

      timerRef.current = setInterval(() => {
        setElapsedSec((prev) => {
          if (prev + 1 >= MAX_RECORDING_SECONDS) {
            stopRecordingAndTranscribe();
            return MAX_RECORDING_SECONDS;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err: any) {
      cleanupRecording();
      setError(
        err?.name === "NotAllowedError"
          ? "Microphone permission was denied. Enable mic access or type notes below."
          : "Unable to access microphone. You can paste or type the consultation notes below.",
      );
    }
  };

  const handleStructureText = async () => {
    const trimmed = manualTranscript.trim();
    if (!trimmed) {
      setError("Record an OPD audio clip or enter Hindi / Marathi / Tamil / Telugu / English notes first.");
      return;
    }
    setError(null);
    setApplied(false);
    setIsProcessing(true);
    try {
      const result = await transcribeAndScribeAmbientOpd({
        rawTranscript: trimmed,
        sourceLanguageHint: languageHint,
        patientContext,
      });
      setScribeResult(result);
    } catch (err: any) {
      setError(err?.message || "Unable to structure clinical note right now.");
    } finally {
      setIsProcessing(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  return (
    <div className="space-y-4">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-[var(--color-text)] flex items-center gap-2">
              <Mic className="w-4 h-4 text-indigo-500" />
              Indic Ambient OPD Scribe
            </h4>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              Record Hindi, Marathi, Tamil, Telugu, or Hinglish OPD visits (≤ 5 min) for verbatim transcription &amp; structured SOAP / SBAR notes.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Languages className="w-4 h-4 text-[var(--color-text-muted)]" />
            <select
              aria-label="OPD Scribe Language"
              value={languageHint}
              onChange={(e) => setLanguageHint(e.target.value)}
              disabled={isRecording || isProcessing}
              className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[var(--color-text)] focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Recording Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {!isRecording ? (
            <button
              type="button"
              onClick={startRecording}
              disabled={isProcessing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-colors"
            >
              <Mic className="w-4 h-4" />
              Start OPD Recording
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecordingAndTranscribe}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm animate-pulse"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Stop &amp; Transcribe ({formatTimer(elapsedSec)})
            </button>
          )}

          <button
            type="button"
            onClick={handleStructureText}
            disabled={isRecording || isProcessing || !manualTranscript.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--color-bg)] hover:bg-indigo-500/10 disabled:opacity-50 border border-[var(--color-border)] text-[var(--color-text)] text-xs font-bold transition-colors"
          >
            {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-indigo-500" />}
            Structure Transcript to SOAP &amp; SBAR
          </button>
        </div>

        {/* Vernacular / Verbatim Transcript Box */}
        <div className="space-y-1.5">
          <label htmlFor="opd-scribe-transcript" className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
            Consultation Transcript (Hindi / Marathi / Tamil / Telugu / English)
          </label>
          <textarea
            id="opd-scribe-transcript"
            value={manualTranscript}
            onChange={(e) => setManualTranscript(e.target.value)}
            placeholder='Example: "Doctor sahab 3 din se seene me jalan aur khansi hai, BP 132/84 hai aur Metformin 500mg chal rahi hai..."'
            className="w-full min-h-[88px] bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-faint)] focus:outline-none focus:border-indigo-500/50"
          />
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Structured Clinical Output */}
      {scribeResult && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-500" />
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
                Structured Clinical Note ({scribeResult.detectedLanguage})
              </span>
            </div>
            <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
              {scribeResult.audioEngine}
              {scribeResult.transcriptionModel ? ` · ASR: ${scribeResult.transcriptionModel}` : ""}
            </span>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-500">
              English Medical Translation
            </p>
            <p className="text-sm text-[var(--color-text)] leading-relaxed">
              {scribeResult.englishMedicalTranslation}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(
              [
                ["Subjective (S)", scribeResult.soapNotes.subjective],
                ["Objective (O)", scribeResult.soapNotes.objective],
                ["Assessment (A)", scribeResult.soapNotes.assessment],
                ["Plan (P)", scribeResult.soapNotes.plan],
              ] as const
            ).map(([label, content]) => (
              <div key={label} className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-500">{label}</p>
                <p className="text-xs text-[var(--color-text)] leading-relaxed">{content}</p>
              </div>
            ))}
          </div>

          {(scribeResult.extractedVitals.symptoms.length > 0 ||
            scribeResult.extractedVitals.medicationsMentioned.length > 0) && (
            <div className="flex flex-wrap gap-2 text-xs">
              {scribeResult.extractedVitals.bloodPressure && (
                <span className="px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-300 font-semibold">
                  BP: {scribeResult.extractedVitals.bloodPressure}
                </span>
              )}
              {scribeResult.extractedVitals.symptoms.map((sym, idx) => (
                <span key={`sym-${idx}`} className="px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold">
                  {sym}
                </span>
              ))}
              {scribeResult.extractedVitals.medicationsMentioned.map((med, idx) => (
                <span key={`med-${idx}`} className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold">
                  Rx: {med}
                </span>
              ))}
            </div>
          )}

          {onApplyToSbar && (
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
              <button
                type="button"
                onClick={() => {
                  onApplyToSbar(scribeResult);
                  setApplied(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
              >
                {applied ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> Merged into SBAR Draft
                  </>
                ) : (
                  <>
                    Merge into Editable SBAR Draft <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

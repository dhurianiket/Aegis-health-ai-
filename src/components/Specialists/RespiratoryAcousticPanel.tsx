import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Loader2,
  Mic,
  PhoneCall,
  ShieldCheck,
  Square,
  Upload,
  Wind,
} from "lucide-react";
import {
  getHaiDefReadiness,
  screenRespiratoryAudioWithHeAR,
  type HaiDefReadiness,
  type HearRespiratoryResponse,
} from "../../services/ai/haiDefService";
import { decodeAudioBlobTo16kWavBase64 } from "../../utils/wavEncoder";

const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const MAX_RECORD_SECONDS = 10;

async function blobToRawBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = dataUrl.indexOf(",");
      if (commaIdx < 0) {
        reject(new Error("Could not encode audio file."));
        return;
      }
      resolve(dataUrl.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error("Failed to read audio file."));
    reader.readAsDataURL(blob);
  });
}

export default function RespiratoryAcousticPanel({
  defaultOpen = false,
  initialAqi,
}: {
  defaultOpen?: boolean;
  initialAqi?: number;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [readiness, setReadiness] = useState<HaiDefReadiness | null>(null);
  const [aqiInput, setAqiInput] = useState(initialAqi !== undefined ? String(initialAqi) : "");
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [isScreening, setIsScreening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<HearRespiratoryResponse | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let active = true;
    void getHaiDefReadiness().then((status) => {
      if (active) setReadiness(status);
    });
    return () => {
      active = false;
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const parsedAqi = (): number | undefined => {
    if (!aqiInput.trim()) return undefined;
    const n = Number(aqiInput);
    if (!Number.isFinite(n)) return undefined;
    return Math.max(0, Math.min(500, Math.round(n)));
  };

  const submitAudioClip = async (audioBase64: string, mimeType: string) => {
    setError(null);
    setIsScreening(true);
    try {
      const res = await screenRespiratoryAudioWithHeAR({
        audioBase64,
        mimeType,
        aqiIndex: parsedAqi(),
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "HeAR respiratory acoustic check failed.");
    } finally {
      setIsScreening(false);
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const startRecording = async () => {
    setError(null);
    setResult(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Microphone capture is unavailable in this browser. Upload a short .wav / .ogg / .flac clip instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        try {
          const wavBase64 = await decodeAudioBlobTo16kWavBase64(blob);
          await submitAudioClip(wavBase64, "audio/wav");
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not encode recorded audio to WAV.");
        }
      };

      setRecordSeconds(0);
      setIsRecording(true);
      recorder.start();
      timerRef.current = setInterval(() => {
        setRecordSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORD_SECONDS) {
            stopRecording();
          }
          return next;
        });
      }, 1000);
    } catch {
      setError("Microphone permission was denied. You can still upload a .wav, .ogg, or .flac clip below.");
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setResult(null);
    if (file.size > MAX_AUDIO_BYTES) {
      setError("Audio clip exceeds the 4 MB limit (keep clips <= 10 seconds).");
      return;
    }
    const lowerName = file.name.toLowerCase();
    const mime =
      file.type && ["audio/wav", "audio/x-wav", "audio/flac", "audio/ogg"].includes(file.type.toLowerCase())
        ? file.type.toLowerCase()
        : lowerName.endsWith(".flac")
          ? "audio/flac"
          : lowerName.endsWith(".ogg")
            ? "audio/ogg"
            : "audio/wav";

    try {
      if (mime === "audio/wav" || mime === "audio/x-wav" || mime === "audio/flac" || mime === "audio/ogg") {
        const rawB64 = await blobToRawBase64(file);
        await submitAudioClip(rawB64, mime === "audio/x-wav" ? "audio/wav" : mime);
      } else {
        const wavB64 = await decodeAudioBlobTo16kWavBase64(file);
        await submitAudioClip(wavB64, "audio/wav");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read audio clip.");
    }
  };

  return (
    <div
      className="rounded-2xl border border-sky-500/30 bg-sky-50/70 dark:bg-sky-950/25 px-4 py-3 text-slate-900 dark:text-slate-100"
      data-testid="respiratory-acoustic-panel"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-600 dark:text-sky-300 shrink-0">
            <Wind className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                Respiratory Acoustic Wellness (HeAR · L4 GPU)
              </span>
              {readiness?.medEncodersConfigured && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="w-3 h-3" /> Live
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
              Record or upload a 4–10s cough/breath clip paired with ambient AQI for non-diagnostic acoustic wellness screening.
            </p>
          </div>
        </div>
        {open ? <ChevronUp className="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-300" /> : <ChevronDown className="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-300" />}
      </button>

      {open && (
        <div className="mt-3 pt-3 border-t border-sky-500/20 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="hear-aqi-input" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                Local AQI Index (0–500, Optional)
              </label>
              <input
                id="hear-aqi-input"
                type="number"
                min={0}
                max={500}
                value={aqiInput}
                onChange={(e) => setAqiInput(e.target.value)}
                placeholder="e.g. 180"
                className="w-32 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            {!isRecording ? (
              <button
                type="button"
                disabled={isScreening}
                onClick={startRecording}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-3.5 py-2 text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" /> Record Cough / Breath (up to 10s)
              </button>
            ) : (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white px-3.5 py-2 text-xs font-bold cursor-pointer animate-pulse"
              >
                <Square className="w-3.5 h-3.5" /> Stop ({recordSeconds}s / {MAX_RECORD_SECONDS}s)
              </button>
            )}

            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#111827] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-sky-500/60 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-sky-500" />
              <span>Upload Audio (.wav / .ogg / .flac)</span>
              <input
                type="file"
                accept="audio/wav,audio/x-wav,audio/ogg,audio/flac,.wav,.ogg,.flac"
                aria-label="Upload respiratory audio clip for HeAR screening"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>

          {isScreening && (
            <div className="flex items-center gap-2 text-xs text-sky-700 dark:text-sky-300">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Analyzing respiratory acoustics with Google HAI-DEF HeAR...</span>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="rounded-xl border border-sky-500/30 bg-white/90 dark:bg-[#0F172A]/90 p-3.5 space-y-2.5" data-testid="hear-results">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`rounded-full px-2.5 py-0.5 font-bold border ${
                    result.signal_quality === "good"
                      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300"
                  }`}
                >
                  Signal Quality: {result.signal_quality}
                </span>
                <span className="rounded-full bg-sky-500/10 border border-sky-500/30 px-2.5 py-0.5 font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
                  {result.embedding_dim}-dim HeAR Embedding ({result.windows_analyzed} window{result.windows_analyzed === 1 ? "" : "s"})
                </span>
                {typeof result.latency_ms === "number" && (
                  <span className="rounded-full bg-slate-100 dark:bg-white/10 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    {result.latency_ms} ms
                  </span>
                )}
              </div>

              {result.aqi_advisory && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-900 dark:text-amber-200">
                  <strong>Air Quality Advisory:</strong> {result.aqi_advisory}
                </div>
              )}

              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {result.disclaimer ||
                  "Respiratory acoustic wellness indicator only — NOT a medical diagnosis. Consult a pulmonologist or call 112/108 for breathing distress."}
              </p>

              <div className="flex flex-wrap gap-2 pt-0.5">
                <a
                  href="tel:112"
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600/15 border border-red-500/30 px-2.5 py-1 text-[11px] font-bold text-red-700 dark:text-red-300 hover:bg-red-600/25"
                >
                  <PhoneCall className="w-3 h-3" /> Call 112 (Emergency)
                </a>
                <a
                  href="tel:108"
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600/10 border border-red-500/25 px-2.5 py-1 text-[11px] font-bold text-red-700 dark:text-red-300 hover:bg-red-600/20"
                >
                  <PhoneCall className="w-3 h-3" /> Call 108 (Ambulance)
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

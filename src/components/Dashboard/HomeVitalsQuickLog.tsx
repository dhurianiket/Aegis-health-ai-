import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  HeartPulse,
  Loader2,
  PhoneCall,
  PlusCircle,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { useAuth } from "../../context/AuthContext";
import { useProfile } from "../../context/ProfileContext";
import { trackEvent } from "../../utils/analytics";

export interface HomeVitalEntry {
  id: string;
  recordedAt?: any;
  systolicMmHg?: number;
  diastolicMmHg?: number;
  bloodGlucoseMgDl?: number;
  glucoseContext?: "fasting" | "post_meal" | "random";
  spo2Percent?: number;
  weightKg?: number;
  medsTaken: boolean;
  symptomTag?: string;
  urgentAlertTriggered: boolean;
}

export interface VitalsSafetyEvaluation {
  urgent: boolean;
  reasons: string[];
}

/**
 * Deterministic emergency threshold evaluation for home vitals (India clinical safety).
 * Flags hypertensive crisis (BP >= 180/120), hypoxemia (SpO2 < 90%), or severe
 * hypoglycemia (< 55 mg/dL) / severe hyperglycemia (> 400 mg/dL) with immediate 112/108 alert.
 */
export function evaluateHomeVitalsSafety(params: {
  systolicMmHg?: number;
  diastolicMmHg?: number;
  bloodGlucoseMgDl?: number;
  spo2Percent?: number;
}): VitalsSafetyEvaluation {
  const reasons: string[] = [];
  if (
    (params.systolicMmHg !== undefined && params.systolicMmHg >= 180) ||
    (params.diastolicMmHg !== undefined && params.diastolicMmHg >= 120)
  ) {
    reasons.push(
      `Blood pressure reading (${params.systolicMmHg ?? "?"}/${params.diastolicMmHg ?? "?"} mmHg) is in the hypertensive crisis range (≥ 180/120 mmHg).`,
    );
  }
  if (params.spo2Percent !== undefined && params.spo2Percent < 90) {
    reasons.push(
      `Oxygen saturation (SpO2 ${params.spo2Percent}%) is critically low (< 90%).`,
    );
  }
  if (params.bloodGlucoseMgDl !== undefined && params.bloodGlucoseMgDl < 55) {
    reasons.push(
      `Blood glucose (${params.bloodGlucoseMgDl} mg/dL) indicates severe hypoglycemia (< 55 mg/dL).`,
    );
  }
  if (params.bloodGlucoseMgDl !== undefined && params.bloodGlucoseMgDl > 400) {
    reasons.push(
      `Blood glucose (${params.bloodGlucoseMgDl} mg/dL) is critically elevated (> 400 mg/dL).`,
    );
  }
  return { urgent: reasons.length > 0, reasons };
}

const SYMPTOM_PRESETS = [
  "Feeling fine",
  "Mild fatigue",
  "Headache",
  "Dizziness",
  "Breathlessness",
  "Post-meal spike",
] as const;

export default function HomeVitalsQuickLog() {
  const { user } = useAuth();
  const { activeProfile } = useProfile();
  const profileId = activeProfile?.id || "Myself";

  const [entries, setEntries] = useState<HomeVitalEntry[]>([]);
  const [systolic, setSystolic] = useState("");
  const [diastolic, setDiastolic] = useState("");
  const [glucose, setGlucose] = useState("");
  const [glucoseContext, setGlucoseContext] = useState<"fasting" | "post_meal" | "random">("fasting");
  const [spo2, setSpo2] = useState("");
  const [weight, setWeight] = useState("");
  const [medsTaken, setMedsTaken] = useState(true);
  const [symptomTag, setSymptomTag] = useState("Feeling fine");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.uid) {
      setEntries([]);
      return;
    }
    const q = query(
      collection(db, "users", user.uid, "profiles", profileId, "homeVitals"),
      orderBy("recordedAt", "desc"),
      limit(7),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setEntries(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<HomeVitalEntry, "id">) })),
        );
      },
      () => {
        setEntries([]);
      },
    );
    return () => unsub();
  }, [user?.uid, profileId]);

  const parsedMetrics = useMemo(() => {
    const parseOpt = (raw: string, min: number, max: number): number | undefined => {
      if (!raw.trim()) return undefined;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < min || n > max) return undefined;
      return n;
    };
    return {
      systolicMmHg: parseOpt(systolic, 60, 260),
      diastolicMmHg: parseOpt(diastolic, 35, 160),
      bloodGlucoseMgDl: parseOpt(glucose, 30, 600),
      spo2Percent: parseOpt(spo2, 70, 100),
      weightKg: parseOpt(weight, 20, 250),
    };
  }, [systolic, diastolic, glucose, spo2, weight]);

  const safety = useMemo(() => evaluateHomeVitalsSafety(parsedMetrics), [parsedMetrics]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    const hasAnyMetric =
      parsedMetrics.systolicMmHg !== undefined ||
      parsedMetrics.diastolicMmHg !== undefined ||
      parsedMetrics.bloodGlucoseMgDl !== undefined ||
      parsedMetrics.spo2Percent !== undefined ||
      parsedMetrics.weightKg !== undefined;

    if (!hasAnyMetric) {
      setError("Enter at least one valid home reading (BP, Glucose, SpO2, or Weight).");
      return;
    }

    if (!user?.uid) {
      setEntries((prev) => [
        {
          id: `demo-${Date.now()}`,
          ...parsedMetrics,
          ...(parsedMetrics.bloodGlucoseMgDl !== undefined ? { glucoseContext } : {}),
          medsTaken,
          symptomTag: symptomTag.slice(0, 80),
          urgentAlertTriggered: safety.urgent,
        },
        ...prev.slice(0, 6),
      ]);
      setFeedback("Logged locally in Demo Mode — sign in to save permanently to your Mumbai vault.");
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        recordedAt: serverTimestamp(),
        medsTaken,
        urgentAlertTriggered: safety.urgent,
        ...(parsedMetrics.systolicMmHg !== undefined ? { systolicMmHg: parsedMetrics.systolicMmHg } : {}),
        ...(parsedMetrics.diastolicMmHg !== undefined ? { diastolicMmHg: parsedMetrics.diastolicMmHg } : {}),
        ...(parsedMetrics.bloodGlucoseMgDl !== undefined
          ? { bloodGlucoseMgDl: parsedMetrics.bloodGlucoseMgDl, glucoseContext }
          : {}),
        ...(parsedMetrics.spo2Percent !== undefined ? { spo2Percent: parsedMetrics.spo2Percent } : {}),
        ...(parsedMetrics.weightKg !== undefined ? { weightKg: parsedMetrics.weightKg } : {}),
        ...(symptomTag.trim() ? { symptomTag: symptomTag.trim().slice(0, 80) } : {}),
      };

      await addDoc(
        collection(db, "users", user.uid, "profiles", profileId, "homeVitals"),
        payload,
      );
      trackEvent("vitals_logged", "HomeVitals", safety.urgent ? "urgent_flagged" : "routine");
      setSystolic("");
      setDiastolic("");
      setGlucose("");
      setSpo2("");
      setWeight("");
      setFeedback("Home vitals saved — ready to include in your next doctor SBAR brief.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save home vitals.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entryId: string) => {
    if (!user?.uid) {
      setEntries((prev) => prev.filter((item) => item.id !== entryId));
      return;
    }
    try {
      await deleteDoc(doc(db, "users", user.uid, "profiles", profileId, "homeVitals", entryId));
    } catch {
      // Ignore deletion errors
    }
  };

  return (
    <section
      data-testid="home-vitals-quick-log"
      aria-label="15-Second Home Vitals Quick Log"
      className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-300 flex items-center justify-center shrink-0">
            <HeartPulse className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[var(--color-text)]">
              15-Second Home Vitals &amp; Med Check-In
            </h3>
            <p className="text-xs text-[var(--color-text-muted)]">
              Log BP, home sugar, SpO2, or weight between lab tests so your doctor sees day-to-day trends.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
          Profile: {activeProfile?.name || activeProfile?.fullName || "Myself"}
        </span>
      </div>

      {/* Deterministic Urgent Medical Alert (India 112 / 108) */}
      {safety.urgent && (
        <div
          role="alert"
          data-testid="home-vitals-urgent-alert"
          className="rounded-2xl border-2 border-red-500 bg-red-50 dark:bg-red-950/50 p-4 text-red-950 dark:text-red-100 space-y-2"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-red-700 dark:text-red-300">
                Urgent Vital Threshold Detected — Seek Prompt Medical Care
              </p>
              <ul className="list-disc pl-4 text-xs space-y-0.5">
                {safety.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pl-7">
            <a
              href="tel:112"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
            >
              <PhoneCall className="w-3.5 h-3.5" /> Call 112 Emergency
            </a>
            <a
              href="tel:108"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-100 dark:bg-red-900/60 text-red-900 dark:text-red-100 border border-red-300 dark:border-red-700 text-xs font-bold"
            >
              <PhoneCall className="w-3.5 h-3.5" /> Ambulance 108
            </a>
          </div>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div>
            <label htmlFor="hv-sys" className="block text-[11px] font-bold text-[var(--color-text-muted)] mb-1">
              BP Systolic (mmHg)
            </label>
            <input
              id="hv-sys"
              type="number"
              min={60}
              max={260}
              value={systolic}
              onChange={(e) => setSystolic(e.target.value)}
              placeholder="122"
              className="w-full min-h-[40px] rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)] user-invalid:border-rose-500"
            />
          </div>
          <div>
            <label htmlFor="hv-dia" className="block text-[11px] font-bold text-[var(--color-text-muted)] mb-1">
              BP Diastolic (mmHg)
            </label>
            <input
              id="hv-dia"
              type="number"
              min={35}
              max={160}
              value={diastolic}
              onChange={(e) => setDiastolic(e.target.value)}
              placeholder="78"
              className="w-full min-h-[40px] rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)] user-invalid:border-rose-500"
            />
          </div>
          <div>
            <label htmlFor="hv-glu" className="block text-[11px] font-bold text-[var(--color-text-muted)] mb-1">
              Sugar (mg/dL)
            </label>
            <input
              id="hv-glu"
              type="number"
              min={30}
              max={600}
              value={glucose}
              onChange={(e) => setGlucose(e.target.value)}
              placeholder="104"
              className="w-full min-h-[40px] rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)] user-invalid:border-rose-500"
            />
          </div>
          <div>
            <label htmlFor="hv-spo2" className="block text-[11px] font-bold text-[var(--color-text-muted)] mb-1">
              SpO2 (%)
            </label>
            <input
              id="hv-spo2"
              type="number"
              min={70}
              max={100}
              value={spo2}
              onChange={(e) => setSpo2(e.target.value)}
              placeholder="98"
              className="w-full min-h-[40px] rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)] user-invalid:border-rose-500"
            />
          </div>
          <div>
            <label htmlFor="hv-wt" className="block text-[11px] font-bold text-[var(--color-text-muted)] mb-1">
              Weight (kg)
            </label>
            <input
              id="hv-wt"
              type="number"
              step="0.1"
              min={20}
              max={250}
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="72.5"
              className="w-full min-h-[40px] rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1.5 text-xs text-[var(--color-text)] user-invalid:border-rose-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Glucose timing context"
              value={glucoseContext}
              onChange={(e) => setGlucoseContext(e.target.value as any)}
              className="min-h-[38px] rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 text-xs text-[var(--color-text)]"
            >
              <option value="fasting">Fasting Sugar</option>
              <option value="post_meal">Post-Meal (PP)</option>
              <option value="random">Random Sugar</option>
            </select>
            <select
              aria-label="Symptom tag"
              value={symptomTag}
              onChange={(e) => setSymptomTag(e.target.value)}
              className="min-h-[38px] rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 text-xs text-[var(--color-text)]"
            >
              {SYMPTOM_PRESETS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={medsTaken}
                onChange={(e) => setMedsTaken(e.target.checked)}
                className="accent-teal-500"
              />
              Meds taken today
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold disabled:opacity-50 transition-colors cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlusCircle className="w-3.5 h-3.5" />}
            Log Vitals
          </button>
        </div>
      </form>

      {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}
      {feedback && (
        <p className="text-xs text-emerald-600 dark:text-emerald-300 font-medium flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" /> {feedback}
        </p>
      )}

      {/* Recent Logs Strip */}
      {entries.length > 0 && (
        <div className="pt-2 border-t border-[var(--color-border)] space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1">
            <Activity className="w-3.5 h-3.5 text-teal-500" /> Recent Home Check-Ins ({entries.length})
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {entries.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2 text-[var(--color-text)]">
                  {item.systolicMmHg && (
                    <span className="font-mono font-bold">
                      BP {item.systolicMmHg}/{item.diastolicMmHg ?? "—"}
                    </span>
                  )}
                  {item.bloodGlucoseMgDl && (
                    <span className="font-mono">
                      Glu {item.bloodGlucoseMgDl} mg/dL
                    </span>
                  )}
                  {item.spo2Percent && (
                    <span className="font-mono">SpO2 {item.spo2Percent}%</span>
                  )}
                  {item.weightKg && <span className="font-mono">{item.weightKg} kg</span>}
                  {item.symptomTag && (
                    <span className="text-[11px] text-[var(--color-text-muted)]">
                      · {item.symptomTag}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  aria-label="Delete vital entry"
                  className="p-1 text-[var(--color-text-muted)] hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

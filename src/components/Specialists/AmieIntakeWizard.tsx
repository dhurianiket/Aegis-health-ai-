import React, { useEffect, useMemo, useReducer, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Check,
  PhoneCall,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { SpecialistId } from "../../types/ai";
import {
  AMIE_STAGE_ORDER,
  UNIVERSAL_RED_FLAGS,
  buildAmieSbarText,
  buildAmieStructuredPrompt,
  computeIntakeCompleteness,
  createInitialAmieIntakeState,
  getSpecialistIntakeQuestions,
  transitionAmieIntake,
  type AmieIntakeStage,
} from "../../services/ai/specialists/amieIntakeStateMachine";

export interface AmieIntakeWizardProps {
  specialistId: SpecialistId;
  specialistDisplayName: string;
  knownConditions?: string[];
  currentMedications?: string[];
  allergies?: string;
  recentAbnormalLabs?: string[];
  onSubmitToSpecialist: (structuredPrompt: string) => void;
  defaultOpen?: boolean;
}

const STAGE_LABELS: Record<AmieIntakeStage, string> = {
  chief_complaint: "1. Concern",
  hpi_opqrst: "2. OPQRST",
  red_flag_screening: "3. Red Flags",
  background_review: "4. History",
  synthesis_ready: "5. SBAR Prep",
};

export default function AmieIntakeWizard({
  specialistId,
  specialistDisplayName,
  knownConditions = [],
  currentMedications = [],
  allergies = "",
  recentAbnormalLabs = [],
  onSubmitToSpecialist,
  defaultOpen = false,
}: AmieIntakeWizardProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [copiedSbar, setCopiedSbar] = useState(false);

  const hydrationPayload = useMemo(
    () => ({
      specialistId,
      knownConditions,
      currentMedications,
      allergies,
      recentAbnormalLabs,
    }),
    [specialistId, knownConditions, currentMedications, allergies, recentAbnormalLabs],
  );

  const [state, dispatch] = useReducer(
    transitionAmieIntake,
    hydrationPayload,
    createInitialAmieIntakeState,
  );

  // Reset stage cleanly when switching active specialist
  useEffect(() => {
    dispatch({ type: "RESET", payload: hydrationPayload });
  }, [specialistId]);

  const specialistQuestions = useMemo(
    () => getSpecialistIntakeQuestions(specialistId),
    [specialistId],
  );
  const completeness = useMemo(() => computeIntakeCompleteness(state), [state]);
  const sbarPreview = useMemo(() => buildAmieSbarText(state), [state]);

  const stageIdx = AMIE_STAGE_ORDER.indexOf(state.stage);
  const isEmergencyBlocked =
    state.emergency.triggered &&
    !state.emergency.acknowledgedForNonEmergencyFollowup &&
    stageIdx >= AMIE_STAGE_ORDER.indexOf("red_flag_screening");

  const handleCopySbar = async () => {
    try {
      await navigator.clipboard.writeText(sbarPreview);
      setCopiedSbar(true);
      setTimeout(() => setCopiedSbar(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted browsers
    }
  };

  const handleSendToSpecialist = () => {
    if (state.emergency.triggered && !state.emergency.acknowledgedForNonEmergencyFollowup) {
      dispatch({ type: "GOTO_STAGE", stage: "red_flag_screening" });
      return;
    }
    const prompt = buildAmieStructuredPrompt(state);
    onSubmitToSpecialist(prompt);
    setIsOpen(false);
  };

  return (
    <div
      data-testid="amie-intake-wizard"
      className="rounded-2xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-950/20 overflow-hidden transition-all"
    >
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-indigo-50/70 dark:hover:bg-indigo-950/35 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-indigo-600/15 dark:bg-indigo-400/15 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                AMIE Guided Clinical Intake
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/80 dark:bg-white/10 text-slate-700 dark:text-slate-200 border border-indigo-200/60 dark:border-white/10">
                {completeness.percent}% complete
              </span>
              {state.emergency.triggered && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">
                  Red Flag Alert
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
              5-step OPQRST history &amp; red-flag screening to prepare for {specialistDisplayName} &amp; your doctor (RMP)
            </p>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <div className="px-4 pb-4 pt-2 space-y-4 border-t border-indigo-200/60 dark:border-indigo-500/20">
          {/* 5-Step Progress Bar */}
          <div className="grid grid-cols-5 gap-1.5" role="tablist" aria-label="Clinical intake stages">
            {AMIE_STAGE_ORDER.map((stageKey, idx) => {
              const active = state.stage === stageKey;
              const completed = idx < stageIdx;
              return (
                <button
                  key={stageKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => dispatch({ type: "GOTO_STAGE", stage: stageKey })}
                  className={`px-2 py-1.5 rounded-xl text-[11px] font-semibold transition-all text-center truncate border ${
                    active
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                      : completed
                        ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                        : "bg-white/70 dark:bg-white/5 text-slate-600 dark:text-slate-400 border-slate-200/70 dark:border-white/10"
                  }`}
                >
                  {STAGE_LABELS[stageKey]}
                </button>
              );
            })}
          </div>

          {/* Instant Deterministic Red-Flag Escalation Card */}
          {state.emergency.triggered && (
            <div
              role="alert"
              data-testid="amie-emergency-banner"
              className="rounded-xl border-2 border-red-500 bg-red-50 dark:bg-red-950/50 p-3.5 text-red-950 dark:text-red-100 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-red-700 dark:text-red-300">
                    Possible Emergency Red Flag — Do Not Wait for Online AI
                  </p>
                  <ul className="list-disc pl-4 text-xs space-y-0.5">
                    {state.emergency.reasons.map((reason, i) => (
                      <li key={i}>{reason}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-7">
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
                {state.emergency.helpline.includes("14416") && (
                  <a
                    href="tel:14416"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold"
                  >
                    <PhoneCall className="w-3.5 h-3.5" /> Tele-MANAS 14416
                  </a>
                )}
                {!state.emergency.acknowledgedForNonEmergencyFollowup && (
                  <button
                    type="button"
                    onClick={() => dispatch({ type: "ACKNOWLEDGE_EMERGENCY_AND_CONTINUE" })}
                    className="text-[11px] font-semibold underline text-red-800 dark:text-red-200 ml-auto"
                  >
                    This is past/resolved — continue documenting for doctor
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Stage 1: Chief Complaint */}
          {state.stage === "chief_complaint" && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  What is your main symptom, report finding, or concern today?
                </label>
                <textarea
                  rows={2}
                  value={state.chiefComplaint}
                  onChange={(e) =>
                    dispatch({ type: "SET_CHIEF_COMPLAINT", chiefComplaint: e.target.value })
                  }
                  placeholder="e.g., Persistent afternoon fatigue and elevated HbA1c (6.8%) on my recent Thyrocare panel"
                  className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1C1C1E] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  What would you like to prepare for your doctor (RMP) visit?
                </label>
                <input
                  type="text"
                  value={state.visitGoal}
                  onChange={(e) =>
                    dispatch({
                      type: "SET_CHIEF_COMPLAINT",
                      chiefComplaint: state.chiefComplaint,
                      visitGoal: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1C1C1E] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          )}

          {/* Stage 2: OPQRST Structured HPI + Specialist-Specific Clarifiers */}
          {state.stage === "hpi_opqrst" && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Onset &amp; Duration (When did it start?)
                  </label>
                  <input
                    type="text"
                    value={state.hpi.onset}
                    onChange={(e) => dispatch({ type: "UPDATE_HPI", patch: { onset: e.target.value } })}
                    placeholder="e.g., Gradual over 3 weeks"
                    className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1C1C1E] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Triggers / What makes it better or worse?
                  </label>
                  <input
                    type="text"
                    value={state.hpi.provocation}
                    onChange={(e) =>
                      dispatch({ type: "UPDATE_HPI", patch: { provocation: e.target.value } })
                    }
                    placeholder="e.g., Worse after meals / improves with rest"
                    className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1C1C1E] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Quality &amp; Location / Radiation
                  </label>
                  <input
                    type="text"
                    value={state.hpi.quality}
                    onChange={(e) => dispatch({ type: "UPDATE_HPI", patch: { quality: e.target.value } })}
                    placeholder="e.g., Dull ache in lower legs / dry tickle"
                    className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1C1C1E] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Timing Pattern &amp; Associated Symptoms
                  </label>
                  <input
                    type="text"
                    value={state.hpi.timingPattern}
                    onChange={(e) =>
                      dispatch({ type: "UPDATE_HPI", patch: { timingPattern: e.target.value } })
                    }
                    placeholder="e.g., Intermittent evenings, mild headache"
                    className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1C1C1E] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  <span>Severity / Impact Scale (0 = none, 10 = severe)</span>
                  <span className="px-2 py-0.5 rounded bg-indigo-600/15 text-indigo-700 dark:text-indigo-300">
                    {state.hpi.severity} / 10
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={state.hpi.severity}
                  onChange={(e) =>
                    dispatch({ type: "UPDATE_HPI", patch: { severity: Number(e.target.value) } })
                  }
                  className="w-full accent-indigo-600"
                />
              </div>

              {/* Specialist-Specific Clarifiers */}
              <div className="pt-1 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  {specialistDisplayName} Clarifying Details
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {specialistQuestions.map((q) => (
                    <div key={q.key}>
                      <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {q.prompt}
                      </label>
                      <input
                        type="text"
                        value={state.specialistAnswers[q.key] || ""}
                        onChange={(e) =>
                          dispatch({
                            type: "SET_SPECIALIST_ANSWER",
                            questionKey: q.key,
                            answer: e.target.value,
                          })
                        }
                        placeholder={q.placeholder}
                        className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1C1C1E] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Stage 3: Red Flag Screening */}
          {state.stage === "red_flag_screening" && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Check any warning signs happening right now (leave all unchecked if none):</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {UNIVERSAL_RED_FLAGS.map((item) => {
                  const checked = state.selectedRedFlagIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? "bg-red-50 dark:bg-red-950/40 border-red-400 text-red-950 dark:text-red-100"
                          : "bg-white/80 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => dispatch({ type: "TOGGLE_RED_FLAG", flagId: item.id })}
                        className="mt-0.5 accent-red-600"
                      />
                      <span className="text-xs leading-snug">{item.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Stage 4: Background Review (Auto-hydrated from Profile & Labs) */}
          {state.stage === "background_review" && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-2.5">
                  <p className="font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Auto-Loaded Conditions &amp; Medications
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    <strong>Conditions:</strong>{" "}
                    {state.background.knownConditions.length
                      ? state.background.knownConditions.join(", ")
                      : "None recorded"}
                  </p>
                  <p className="text-slate-600 dark:text-slate-400 mt-1">
                    <strong>Medicines:</strong>{" "}
                    {state.background.currentMedications.length
                      ? state.background.currentMedications.join(", ")
                      : "None recorded"}
                  </p>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-2.5">
                  <p className="font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Recent Flagged Biomarkers
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    {state.background.recentAbnormalLabs.length
                      ? state.background.recentAbnormalLabs.join("; ")
                      : "No abnormal labs auto-loaded"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Drug / Food Allergies
                  </label>
                  <input
                    type="text"
                    value={state.background.allergies}
                    onChange={(e) =>
                      dispatch({ type: "UPDATE_BACKGROUND", patch: { allergies: e.target.value } })
                    }
                    placeholder="e.g., Sulfa drugs, none known"
                    className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1C1C1E] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Family History / Lifestyle Notes
                  </label>
                  <input
                    type="text"
                    value={state.background.familyOrLifestyleNotes}
                    onChange={(e) =>
                      dispatch({
                        type: "UPDATE_BACKGROUND",
                        patch: { familyOrLifestyleNotes: e.target.value },
                      })
                    }
                    placeholder="e.g., Father has T2DM, vegetarian diet"
                    className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1C1C1E] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.background.confirmedByUser}
                  onChange={(e) =>
                    dispatch({
                      type: "UPDATE_BACKGROUND",
                      patch: { confirmedByUser: e.target.checked },
                    })
                  }
                  className="accent-indigo-600"
                />
                <span>I reviewed this background history (educational preparation only, not a diagnosis).</span>
              </label>
            </div>
          )}

          {/* Stage 5: Pre-Visit SBAR Preview & One-Click Specialist Submission */}
          {state.stage === "synthesis_ready" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Structured AMIE Pre-Visit SBAR Ready ({completeness.percent}% complete)</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopySbar}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                >
                  {copiedSbar ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedSbar ? "Copied SBAR" : "Copy for Doctor"}
                </button>
              </div>
              <pre className="max-h-44 overflow-y-auto rounded-xl bg-white/90 dark:bg-[#141416] border border-slate-200 dark:border-white/10 p-3 text-[11px] leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-mono">
                {sbarPreview}
              </pre>
              <button
                type="button"
                onClick={handleSendToSpecialist}
                disabled={state.chiefComplaint.trim().length < 2}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>Send Structured Intake to {specialistDisplayName}</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Footer Navigation Controls */}
          <div className="flex items-center justify-between pt-2 border-t border-indigo-200/60 dark:border-indigo-500/20">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => dispatch({ type: "PREV_STAGE" })}
                disabled={stageIdx <= 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-white/15 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Back
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: "RESET", payload: hydrationPayload })}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>

            {state.stage !== "synthesis_ready" && (
              <button
                type="button"
                onClick={() => dispatch({ type: "NEXT_STAGE" })}
                disabled={isEmergencyBlocked}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white transition-colors"
              >
                <span>Next Step</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

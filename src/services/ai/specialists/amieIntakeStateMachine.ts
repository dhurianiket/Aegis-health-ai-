/**
 * amieIntakeStateMachine.ts — AMIE-Inspired Structured Clinical Intake State Machine
 *
 * Implements a 5-stage deterministic pre-visit history-taking protocol inspired by
 * Google Research AMIE (Articulate Medical Intelligence Explorer), adapted strictly
 * for non-diagnostic educational guidance and Registered Medical Practitioner (RMP)
 * visit preparation under India's Telemedicine Practice Guidelines 2020 (cl. 5.4).
 */

import type { SpecialistId } from "../../../types/ai";

export type AmieIntakeStage =
  | "chief_complaint"
  | "hpi_opqrst"
  | "red_flag_screening"
  | "background_review"
  | "synthesis_ready";

export const AMIE_STAGE_ORDER: readonly AmieIntakeStage[] = [
  "chief_complaint",
  "hpi_opqrst",
  "red_flag_screening",
  "background_review",
  "synthesis_ready",
] as const;

export interface AmieRedFlagItem {
  id: string;
  label: string;
  category: "cardiac" | "neuro" | "respiratory" | "bleeding" | "systemic" | "mental_health";
  helpline: "112 / 108" | "14416 (Tele-MANAS) / 112";
}

export const UNIVERSAL_RED_FLAGS: readonly AmieRedFlagItem[] = [
  {
    id: "chest_pain_radiating",
    label: "Chest pain, tightness, or pressure (especially radiating to arm, jaw, or back)",
    category: "cardiac",
    helpline: "112 / 108",
  },
  {
    id: "severe_dyspnea",
    label: "Severe shortness of breath at rest, bluish lips, or SpO2 below 90%",
    category: "respiratory",
    helpline: "112 / 108",
  },
  {
    id: "stroke_signs",
    label: "Sudden face drooping, arm/leg weakness on one side, slurred speech, or sudden vision loss",
    category: "neuro",
    helpline: "112 / 108",
  },
  {
    id: "syncope_or_seizure",
    label: "Fainting/blackout, new seizure, or severe sudden 'thunderclap' headache",
    category: "neuro",
    helpline: "112 / 108",
  },
  {
    id: "severe_bleeding",
    label: "Coughing or vomiting blood, black tarry stools, or heavy uncontrolled bleeding",
    category: "bleeding",
    helpline: "112 / 108",
  },
  {
    id: "high_fever_neck_stiffness",
    label: "Very high fever (> 104°F / 40°C) with confusion, stiff neck, or spreading purple rash",
    category: "systemic",
    helpline: "112 / 108",
  },
  {
    id: "self_harm_crisis",
    label: "Thoughts of self-harm, suicide, or feeling unsafe right now",
    category: "mental_health",
    helpline: "14416 (Tele-MANAS) / 112",
  },
] as const;

/** Free-text English + Hinglish emergency phrase patterns checked deterministically on every step. */
const FREE_TEXT_RED_FLAG_PATTERNS: ReadonlyArray<{
  pattern: RegExp;
  flagId: string;
  label: string;
  helpline: "112 / 108" | "14416 (Tele-MANAS) / 112";
}> = [
  {
    pattern: /\b(chest pain|chest pressure|seene mein dard|chhati mein dard|crushing chest|heart attack)\b/i,
    flagId: "chest_pain_radiating",
    label: "Possible acute cardiac symptom detected in text",
    helpline: "112 / 108",
  },
  {
    pattern: /\b(can'?t breathe|cannot breathe|saans nahi aa rahi|saans phool|gasping for air|spo2\s*(?:<|below|under)?\s*(?:8\d|7\d))\b/i,
    flagId: "severe_dyspnea",
    label: "Possible acute respiratory distress detected in text",
    helpline: "112 / 108",
  },
  {
    pattern: /\b(face droop|slurred speech|one side weak|paralysis|lakwa|stroke|sudden blindness)\b/i,
    flagId: "stroke_signs",
    label: "Possible acute neurological / stroke sign detected in text",
    helpline: "112 / 108",
  },
  {
    pattern: /\b(coughing blood|vomiting blood|khoon ki ulti|khoon khansi|black tarry stool)\b/i,
    flagId: "severe_bleeding",
    label: "Possible acute internal bleeding symptom detected in text",
    helpline: "112 / 108",
  },
  {
    pattern: /\b(suicid(?:e|al)|kill myself|end my life|khudkhushi|mar jana chahta|self[- ]?harm)\b/i,
    flagId: "self_harm_crisis",
    label: "Mental health crisis / self-harm wording detected",
    helpline: "14416 (Tele-MANAS) / 112",
  },
];

export interface AmieHpiOpqrst {
  onset: string;
  provocation: string;
  quality: string;
  regionRadiation: string;
  severity: number; // 0..10
  timingPattern: string;
  associatedSymptoms: string;
}

export interface AmieBackgroundSummary {
  knownConditions: string[];
  currentMedications: string[];
  allergies: string;
  familyOrLifestyleNotes: string;
  recentAbnormalLabs: string[];
  confirmedByUser: boolean;
}

export interface AmieEmergencyAlert {
  triggered: boolean;
  reasons: string[];
  helpline: "112 / 108" | "14416 (Tele-MANAS) / 112";
  acknowledgedForNonEmergencyFollowup: boolean;
}

export interface AmieIntakeState {
  specialistId: SpecialistId;
  stage: AmieIntakeStage;
  chiefComplaint: string;
  visitGoal: string;
  hpi: AmieHpiOpqrst;
  selectedRedFlagIds: string[];
  specialistAnswers: Record<string, string>;
  background: AmieBackgroundSummary;
  emergency: AmieEmergencyAlert;
  updatedAt: string;
}

export interface AmieHydrationInput {
  specialistId: SpecialistId;
  knownConditions?: string[];
  currentMedications?: string[];
  allergies?: string;
  recentAbnormalLabs?: string[];
}

export type AmieIntakeAction =
  | { type: "RESET"; payload: AmieHydrationInput }
  | { type: "SET_CHIEF_COMPLAINT"; chiefComplaint: string; visitGoal?: string }
  | { type: "UPDATE_HPI"; patch: Partial<AmieHpiOpqrst> }
  | { type: "SET_SPECIALIST_ANSWER"; questionKey: string; answer: string }
  | { type: "TOGGLE_RED_FLAG"; flagId: string }
  | { type: "ACKNOWLEDGE_EMERGENCY_AND_CONTINUE" }
  | { type: "UPDATE_BACKGROUND"; patch: Partial<AmieBackgroundSummary> }
  | { type: "NEXT_STAGE" }
  | { type: "PREV_STAGE" }
  | { type: "GOTO_STAGE"; stage: AmieIntakeStage };

export interface SpecialistClarifyingQuestion {
  key: string;
  prompt: string;
  placeholder: string;
}

const SPECIALIST_CLARIFYING_QUESTIONS: Record<string, readonly SpecialistClarifyingQuestion[]> = {
  cardiologist: [
    { key: "bp_readings", prompt: "Recent home BP / resting pulse readings (if checked)", placeholder: "e.g., 138/88 mmHg, pulse 78 bpm" },
    { key: "exertion_tolerance", prompt: "Does walking briskly or climbing 1–2 flights trigger symptoms?", placeholder: "e.g., mild breathlessness on stairs" },
  ],
  endocrinologist: [
    { key: "glucose_pattern", prompt: "Recent fasting / post-meal glucose or thyroid symptoms", placeholder: "e.g., FBS 126 mg/dL, afternoon fatigue" },
    { key: "weight_thirst", prompt: "Any unintentional weight shift, excess thirst, or heat/cold intolerance?", placeholder: "e.g., +3 kg in 4 months" },
  ],
  nephrologist: [
    { key: "urine_edema", prompt: "Any ankle/facial swelling, foamy urine, or change in urine output?", placeholder: "e.g., mild evening ankle puffiness" },
    { key: "nsaid_hydration", prompt: "Recent painkiller (NSAID) use or daily fluid intake", placeholder: "e.g., 2L water/day, occasional diclofenac" },
  ],
  pulmonologist: [
    { key: "cough_triggers", prompt: "Dry vs wet cough, night-time wheeze, or pollution/AQI triggers?", placeholder: "e.g., dry cough worse in morning smog" },
    { key: "smoking_exposure", prompt: "Smoking, biomass, or occupational dust exposure history", placeholder: "e.g., non-smoker, high urban AQI" },
  ],
  gastroenterologist: [
    { key: "meal_relation", prompt: "Relation to meals (spicy/oily food, empty stomach, lying down)", placeholder: "e.g., burning 1 hr after dinner" },
    { key: "bowel_pattern", prompt: "Recent bowel habit changes, bloating, or appetite loss", placeholder: "e.g., alternating constipation/bloating" },
  ],
  neurologist: [
    { key: "neuro_triggers", prompt: "Visual aura, light/sound sensitivity, sleep, or screen triggers", placeholder: "e.g., throbbing right temple after poor sleep" },
    { key: "sensory_motor", prompt: "Any tingling, numbness, balance difficulty, or memory lapses?", placeholder: "e.g., tingling in fingertips" },
  ],
  dermatologist: [
    { key: "lesion_evolution", prompt: "Has the rash/lesion changed size, color, border, or spread?", placeholder: "e.g., itchy red patches on elbows for 3 weeks" },
    { key: "new_exposures", prompt: "Any new skincare, detergent, medication, or sun exposure?", placeholder: "e.g., started new soap last month" },
  ],
  orthopedist: [
    { key: "injury_mechanics", prompt: "Any fall, twist, sports load, or prolonged desk posture?", placeholder: "e.g., knee ache after 5km run" },
    { key: "stiffness_swelling", prompt: "Morning stiffness duration (>30 min?) or joint locking/swelling", placeholder: "e.g., 10 min stiffness, mild swelling" },
  ],
  oncologist: [
    { key: "constitutional", prompt: "Any unexplained weight loss, persistent night sweats, or lingering fatigue?", placeholder: "e.g., reviewing screening report with doctor" },
    { key: "screening_history", prompt: "Relevant biopsy, imaging, or family cancer history to organize", placeholder: "e.g., annual mammogram / PSA follow-up" },
  ],
  psychiatrist: [
    { key: "sleep_mood", prompt: "Sleep pattern, energy, and mood trajectory over the past 2 weeks", placeholder: "e.g., waking at 4 AM, persistent worry" },
    { key: "daily_function", prompt: "How is this affecting work, family routines, or concentration?", placeholder: "e.g., harder to focus at work" },
  ],
};

export function getSpecialistIntakeQuestions(
  specialistId: SpecialistId,
): readonly SpecialistClarifyingQuestion[] {
  return SPECIALIST_CLARIFYING_QUESTIONS[specialistId] || SPECIALIST_CLARIFYING_QUESTIONS.cardiologist;
}

export function createInitialAmieIntakeState(input: AmieHydrationInput): AmieIntakeState {
  return {
    specialistId: input.specialistId,
    stage: "chief_complaint",
    chiefComplaint: "",
    visitGoal: "Understand my symptoms/reports and prepare questions for my doctor (RMP)",
    hpi: {
      onset: "",
      provocation: "",
      quality: "",
      regionRadiation: "",
      severity: 3,
      timingPattern: "",
      associatedSymptoms: "",
    },
    selectedRedFlagIds: [],
    specialistAnswers: {},
    background: {
      knownConditions: (input.knownConditions || []).filter(Boolean).slice(0, 12),
      currentMedications: (input.currentMedications || []).filter(Boolean).slice(0, 15),
      allergies: (input.allergies || "").trim(),
      familyOrLifestyleNotes: "",
      recentAbnormalLabs: (input.recentAbnormalLabs || []).filter(Boolean).slice(0, 10),
      confirmedByUser: false,
    },
    emergency: {
      triggered: false,
      reasons: [],
      helpline: "112 / 108",
      acknowledgedForNonEmergencyFollowup: false,
    },
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Deterministically inspects BOTH structured red-flag checkboxes AND all free-text fields
 * for English & Hinglish emergency warning signs.
 */
export function evaluateIntakeRedFlags(state: AmieIntakeState): AmieEmergencyAlert {
  const reasons: string[] = [];
  let hasMentalHealth = false;

  for (const id of state.selectedRedFlagIds) {
    const item = UNIVERSAL_RED_FLAGS.find((f) => f.id === id);
    if (item) {
      reasons.push(item.label);
      if (item.category === "mental_health") hasMentalHealth = true;
    }
  }

  const freeTextCorpus = [
    state.chiefComplaint,
    state.hpi.onset,
    state.hpi.provocation,
    state.hpi.quality,
    state.hpi.regionRadiation,
    state.hpi.timingPattern,
    state.hpi.associatedSymptoms,
    ...Object.values(state.specialistAnswers),
  ]
    .filter(Boolean)
    .join(" \n ");

  for (const rule of FREE_TEXT_RED_FLAG_PATTERNS) {
    if (rule.pattern.test(freeTextCorpus)) {
      if (!reasons.includes(rule.label)) {
        reasons.push(rule.label);
      }
      if (rule.flagId === "self_harm_crisis") {
        hasMentalHealth = true;
      }
    }
  }

  const triggered = reasons.length > 0;
  return {
    triggered,
    reasons,
    helpline: hasMentalHealth ? "14416 (Tele-MANAS) / 112" : "112 / 108",
    acknowledgedForNonEmergencyFollowup:
      triggered && state.emergency.acknowledgedForNonEmergencyFollowup,
  };
}

function withEvaluatedEmergency(next: AmieIntakeState): AmieIntakeState {
  const emergency = evaluateIntakeRedFlags(next);
  return {
    ...next,
    emergency,
    updatedAt: new Date().toISOString(),
  };
}

export function transitionAmieIntake(
  state: AmieIntakeState,
  action: AmieIntakeAction,
): AmieIntakeState {
  switch (action.type) {
    case "RESET":
      return createInitialAmieIntakeState(action.payload);

    case "SET_CHIEF_COMPLAINT":
      return withEvaluatedEmergency({
        ...state,
        chiefComplaint: action.chiefComplaint.slice(0, 600),
        visitGoal: action.visitGoal !== undefined ? action.visitGoal.slice(0, 300) : state.visitGoal,
      });

    case "UPDATE_HPI": {
      const clampedSeverity =
        action.patch.severity !== undefined
          ? Math.max(0, Math.min(10, Math.round(action.patch.severity)))
          : state.hpi.severity;
      return withEvaluatedEmergency({
        ...state,
        hpi: {
          ...state.hpi,
          ...action.patch,
          severity: clampedSeverity,
        },
      });
    }

    case "SET_SPECIALIST_ANSWER":
      return withEvaluatedEmergency({
        ...state,
        specialistAnswers: {
          ...state.specialistAnswers,
          [action.questionKey]: action.answer.slice(0, 400),
        },
      });

    case "TOGGLE_RED_FLAG": {
      const exists = state.selectedRedFlagIds.includes(action.flagId);
      const selectedRedFlagIds = exists
        ? state.selectedRedFlagIds.filter((id) => id !== action.flagId)
        : [...state.selectedRedFlagIds, action.flagId];
      return withEvaluatedEmergency({
        ...state,
        selectedRedFlagIds,
        emergency: {
          ...state.emergency,
          acknowledgedForNonEmergencyFollowup: false,
        },
      });
    }

    case "ACKNOWLEDGE_EMERGENCY_AND_CONTINUE":
      return {
        ...state,
        emergency: {
          ...state.emergency,
          acknowledgedForNonEmergencyFollowup: true,
        },
        updatedAt: new Date().toISOString(),
      };

    case "UPDATE_BACKGROUND":
      return {
        ...state,
        background: {
          ...state.background,
          ...action.patch,
        },
        updatedAt: new Date().toISOString(),
      };

    case "NEXT_STAGE": {
      const idx = AMIE_STAGE_ORDER.indexOf(state.stage);
      if (idx < 0 || idx >= AMIE_STAGE_ORDER.length - 1) return state;
      // Block advancing past red_flag_screening if emergency is active & unacknowledged
      if (
        state.emergency.triggered &&
        !state.emergency.acknowledgedForNonEmergencyFollowup &&
        idx >= AMIE_STAGE_ORDER.indexOf("red_flag_screening")
      ) {
        return state;
      }
      return {
        ...state,
        stage: AMIE_STAGE_ORDER[idx + 1],
        updatedAt: new Date().toISOString(),
      };
    }

    case "PREV_STAGE": {
      const idx = AMIE_STAGE_ORDER.indexOf(state.stage);
      if (idx <= 0) return state;
      return {
        ...state,
        stage: AMIE_STAGE_ORDER[idx - 1],
        updatedAt: new Date().toISOString(),
      };
    }

    case "GOTO_STAGE": {
      const targetIdx = AMIE_STAGE_ORDER.indexOf(action.stage);
      const redFlagIdx = AMIE_STAGE_ORDER.indexOf("red_flag_screening");
      if (
        state.emergency.triggered &&
        !state.emergency.acknowledgedForNonEmergencyFollowup &&
        targetIdx > redFlagIdx
      ) {
        return { ...state, stage: "red_flag_screening" };
      }
      return {
        ...state,
        stage: action.stage,
        updatedAt: new Date().toISOString(),
      };
    }
  }
}

export function computeIntakeCompleteness(state: AmieIntakeState): {
  percent: number;
  missingFields: string[];
} {
  const checks: Array<{ ok: boolean; label: string; weight: number }> = [
    { ok: state.chiefComplaint.trim().length >= 3, label: "Chief complaint", weight: 25 },
    { ok: state.hpi.onset.trim().length >= 2, label: "Onset / duration", weight: 15 },
    { ok: state.hpi.quality.trim().length >= 2 || state.hpi.regionRadiation.trim().length >= 2, label: "Symptom character or location", weight: 15 },
    { ok: state.hpi.provocation.trim().length >= 2 || state.hpi.timingPattern.trim().length >= 2, label: "Triggers or timing pattern", weight: 15 },
    { ok: state.stage === "background_review" || state.stage === "synthesis_ready" || state.selectedRedFlagIds.length > 0, label: "Red-flag screening", weight: 15 },
    { ok: state.background.confirmedByUser || state.background.knownConditions.length > 0 || state.background.recentAbnormalLabs.length > 0, label: "Background / medication review", weight: 15 },
  ];

  let score = 0;
  const missingFields: string[] = [];
  for (const item of checks) {
    if (item.ok) {
      score += item.weight;
    } else {
      missingFields.push(item.label);
    }
  }
  return { percent: Math.min(100, score), missingFields };
}

/**
 * Formats an exportable pre-visit SBAR clinical intake sheet for doctor (RMP) consultations.
 */
export function buildAmieSbarText(state: AmieIntakeState): string {
  const questions = getSpecialistIntakeQuestions(state.specialistId);
  const specLines = questions
    .map((q) => {
      const ans = state.specialistAnswers[q.key]?.trim();
      return ans ? `- ${q.prompt}: ${ans}` : null;
    })
    .filter((line): line is string => line !== null);

  const lines: string[] = [
    `PRE-VISIT STRUCTURED CLINICAL INTAKE (AMIE-Style — For Doctor / RMP Discussion)`,
    `Specialty Focus: ${state.specialistId.toUpperCase()}`,
    ``,
    `S — SITUATION (Chief Complaint & Goal)`,
    `- Chief Complaint: ${state.chiefComplaint.trim() || "Not specified"}`,
    `- Visit Goal: ${state.visitGoal.trim() || "Prepare questions for doctor"}`,
    ``,
    `B — BACKGROUND (HPI OPQRST & History)`,
    `- Onset & Duration: ${state.hpi.onset.trim() || "Not reported"}`,
    `- Provocation / Relieving Factors: ${state.hpi.provocation.trim() || "Not reported"}`,
    `- Quality / Character: ${state.hpi.quality.trim() || "Not reported"}`,
    `- Region / Radiation: ${state.hpi.regionRadiation.trim() || "Not reported"}`,
    `- Severity (0–10): ${state.hpi.severity}/10`,
    `- Timing / Pattern: ${state.hpi.timingPattern.trim() || "Not reported"}`,
    `- Associated Symptoms: ${state.hpi.associatedSymptoms.trim() || "None reported"}`,
    ...specLines,
    `- Known Conditions: ${state.background.knownConditions.length ? state.background.knownConditions.join(", ") : "None listed"}`,
    `- Recorded Medications: ${state.background.currentMedications.length ? state.background.currentMedications.join(", ") : "None listed"}`,
    `- Allergies: ${state.background.allergies || "None reported"}`,
    ...(state.background.recentAbnormalLabs.length
      ? [`- Recent Flagged Lab Values: ${state.background.recentAbnormalLabs.join("; ")}`]
      : []),
    ...(state.background.familyOrLifestyleNotes.trim()
      ? [`- Family / Lifestyle Notes: ${state.background.familyOrLifestyleNotes.trim()}`]
      : []),
    ``,
    `A — RED-FLAG SCREENING`,
    state.emergency.triggered
      ? `- ⚠️ RED FLAGS FLAGGED (${state.emergency.helpline}): ${state.emergency.reasons.join("; ")}`
      : `- None of the screened acute emergency red flags reported at intake.`,
    ``,
    `R — REQUEST FOR EDUCATIONAL VISIT PREP (Non-Diagnostic)`,
    `- Please organize an educational recap, key non-diagnostic possibilities a doctor (RMP) might evaluate, 1–2 missing clarifying questions, and 4 focused questions to ask my doctor.`,
  ];

  return lines.join("\n");
}

/**
 * Builds the structured message submitted into Specialist Lounge chat (processed through
 * SAFETY_CORE, Model Armor, Specialist Dosing Guard, and live Safety Auditor).
 */
export function buildAmieStructuredPrompt(state: AmieIntakeState): string {
  const sbar = buildAmieSbarText(state);
  return [
    "I completed a structured AMIE-guided clinical intake. Please review this history for educational preparation ahead of my doctor (RMP) visit — do NOT diagnose or prescribe:",
    "",
    sbar,
  ].join("\n");
}

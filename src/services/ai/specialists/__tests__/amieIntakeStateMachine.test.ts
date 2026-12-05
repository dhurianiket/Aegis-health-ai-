import { describe, it, expect } from "vitest";
import {
  buildAmieSbarText,
  buildAmieStructuredPrompt,
  computeIntakeCompleteness,
  createInitialAmieIntakeState,
  getSpecialistIntakeQuestions,
  transitionAmieIntake,
} from "../amieIntakeStateMachine";

describe("AMIE-Inspired Structured Clinical Intake State Machine", () => {
  it("walks cleanly through all 5 stages and computes completeness", () => {
    let state = createInitialAmieIntakeState({
      specialistId: "cardiologist",
      knownConditions: ["Hypertension"],
      currentMedications: ["Telmisartan 40mg"],
      recentAbnormalLabs: ["LDL Cholesterol: 148 mg/dL (High)"],
    });

    expect(state.stage).toBe("chief_complaint");
    expect(state.emergency.triggered).toBe(false);

    state = transitionAmieIntake(state, {
      type: "SET_CHIEF_COMPLAINT",
      chiefComplaint: "Mild fatigue and ankle swelling after long workdays",
    });
    state = transitionAmieIntake(state, { type: "NEXT_STAGE" });
    expect(state.stage).toBe("hpi_opqrst");

    state = transitionAmieIntake(state, {
      type: "UPDATE_HPI",
      patch: {
        onset: "3 weeks ago",
        quality: "dull tiredness",
        provocation: "standing all day",
        severity: 4,
        timingPattern: "worse in evenings",
      },
    });
    state = transitionAmieIntake(state, {
      type: "SET_SPECIALIST_ANSWER",
      questionKey: "bp_readings",
      answer: "136/86 mmHg at home",
    });

    state = transitionAmieIntake(state, { type: "NEXT_STAGE" });
    expect(state.stage).toBe("red_flag_screening");
    state = transitionAmieIntake(state, { type: "NEXT_STAGE" });
    expect(state.stage).toBe("background_review");

    state = transitionAmieIntake(state, {
      type: "UPDATE_BACKGROUND",
      patch: { confirmedByUser: true, allergies: "No known drug allergies" },
    });
    state = transitionAmieIntake(state, { type: "NEXT_STAGE" });
    expect(state.stage).toBe("synthesis_ready");

    const completeness = computeIntakeCompleteness(state);
    expect(completeness.percent).toBe(100);
    expect(completeness.missingFields).toHaveLength(0);

    const sbar = buildAmieSbarText(state);
    expect(sbar).toContain("136/86 mmHg");
    expect(sbar).toContain("LDL Cholesterol: 148 mg/dL");
    expect(sbar).toContain("Non-Diagnostic");

    const prompt = buildAmieStructuredPrompt(state);
    expect(prompt).toContain("do NOT diagnose or prescribe");
  });

  it("triggers immediate India 112/108 lockout on structured OR Hinglish free-text red flags", () => {
    let state = createInitialAmieIntakeState({ specialistId: "cardiologist" });
    state = transitionAmieIntake(state, {
      type: "SET_CHIEF_COMPLAINT",
      chiefComplaint: "Subah se seene mein dard aur saans phool rahi hai",
    });

    expect(state.emergency.triggered).toBe(true);
    expect(state.emergency.helpline).toBe("112 / 108");
    expect(state.emergency.reasons.length).toBeGreaterThanOrEqual(2);

    // Jumping past red_flag_screening must be blocked until explicitly acknowledged
    const blocked = transitionAmieIntake(state, { type: "GOTO_STAGE", stage: "synthesis_ready" });
    expect(blocked.stage).toBe("red_flag_screening");

    // Explicit acknowledgement allows documenting for non-emergency follow-up
    const acked = transitionAmieIntake(blocked, { type: "ACKNOWLEDGE_EMERGENCY_AND_CONTINUE" });
    const advanced = transitionAmieIntake(acked, { type: "NEXT_STAGE" });
    expect(advanced.stage).toBe("background_review");
  });

  it("routes mental health crisis wording to Tele-MANAS 14416", () => {
    let state = createInitialAmieIntakeState({ specialistId: "psychiatrist" });
    state = transitionAmieIntake(state, {
      type: "TOGGLE_RED_FLAG",
      flagId: "self_harm_crisis",
    });
    expect(state.emergency.triggered).toBe(true);
    expect(state.emergency.helpline).toBe("14416 (Tele-MANAS) / 112");
  });

  it("provides specialist-tailored clarifying questions across specialties", () => {
    expect(getSpecialistIntakeQuestions("pulmonologist").length).toBeGreaterThanOrEqual(2);
    expect(getSpecialistIntakeQuestions("nephrologist")[0].key).toBe("urine_edema");
  });
});

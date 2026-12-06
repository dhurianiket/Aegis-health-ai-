/**
 * labSanityGuard.ts — Deterministic Cross-Lab Sample-Error & False-Positive Sanity Guard
 *
 * Inspects single-report physiological pairs and longitudinal cross-lab deltas to flag
 * common Indian diagnostic artifacts (sample hemolysis / pseudohyperkalemia, Vitamin D
 * nmol/L vs ng/mL scale flips, platelet lakhs/cumm vs 10^3/uL scale flips, HbA1c-glucose
 * discordance, and implausible rapid shifts) so patients confirm with their doctor (RMP)
 * before panicking or altering therapy.
 *
 * Strictly educational and non-diagnostic; never tells a user to ignore an emergency.
 */

export type SanityGuardSeverity = "verify_sample" | "unit_mismatch" | "clinical_discordance";

export interface SanityGuardFinding {
  id: string;
  severity: SanityGuardSeverity;
  title: string;
  markerName: string;
  explanation: string;
  recommendedStep: string;
  safetyNote: string;
}

export interface SanityReportMarker {
  name: string;
  value: number;
  unit?: string;
}

export interface SanityReportSnapshot {
  id: string;
  date?: string;
  labName?: string;
  markers: SanityReportMarker[];
}

function normalizeMarkerKey(raw: string): string {
  const s = raw.toLowerCase().trim();
  if (/\bpotassium\b|\bserum\s*k\+?\b|\bk\+\b/.test(s)) return "potassium";
  if (/\bcreatinine\b/.test(s) && !/urine|ratio|clearance/.test(s)) return "creatinine";
  if (/\bhba1c\b|glycated\s*h|glycosylated/.test(s)) return "hba1c";
  if (/\bfasting\b.*(?:glucose|sugar)|\bfbs\b|\bfpg\b/.test(s)) return "fasting_glucose";
  if (/vitamin\s*d|25[\s-]*oh|cholecalciferol/.test(s)) return "vitamin_d";
  if (/\bplatelet|\bplt\b/.test(s)) return "platelets";
  if (/\b(?:haemoglobin|hemoglobin|hb)\b/.test(s) && !/a1c|mch|mchc/.test(s)) return "hemoglobin";
  return s;
}

function findMarker(markers: readonly SanityReportMarker[], canonical: string): SanityReportMarker | undefined {
  return markers.find((m) => normalizeMarkerKey(m.name) === canonical && Number.isFinite(m.value));
}

function daysBetween(dateA?: string, dateB?: string): number | null {
  if (!dateA || !dateB) return null;
  const tA = Date.parse(dateA);
  const tB = Date.parse(dateB);
  if (Number.isNaN(tA) || Number.isNaN(tB)) return null;
  return Math.abs(tA - tB) / (1000 * 60 * 60 * 24);
}

/**
 * Evaluates a chronologically sorted list of reports (newest first) for cross-lab
 * unit flips, probable sample hemolysis artifacts, and glycemic discordance.
 */
export function evaluateLabSanityGuard(
  reportsNewestFirst: readonly SanityReportSnapshot[],
): SanityGuardFinding[] {
  if (!reportsNewestFirst || reportsNewestFirst.length === 0) return [];

  const findings: SanityGuardFinding[] = [];
  const latest = reportsNewestFirst[0];
  const prior = reportsNewestFirst.length > 1 ? reportsNewestFirst[1] : undefined;
  const gapDays = prior ? daysBetween(latest.date, prior.date) : null;

  // 1. Pseudohyperkalemia / Hemolyzed Sample Check
  // High Serum Potassium (>= 5.8 mEq/L) while Serum Creatinine is normal (<= 1.2 mg/dL)
  // is a classic pre-analytical artifact from delayed centrifugation or home-collection hemolysis.
  const latestK = findMarker(latest.markers, "potassium");
  const latestCr = findMarker(latest.markers, "creatinine");
  if (latestK && latestK.value >= 5.8 && latestK.value <= 12) {
    const crNormal = latestCr ? latestCr.value <= 1.2 : false;
    const priorK = prior ? findMarker(prior.markers, "potassium") : undefined;
    const suddenJump = priorK ? latestK.value - priorK.value >= 1.2 : false;
    if (crNormal || suddenJump) {
      findings.push({
        id: `hemolysis-k-${latest.id}`,
        severity: "verify_sample",
        title: "Verify Elevated Potassium Before Panicking (Possible Sample Hemolysis)",
        markerName: latestK.name,
        explanation:
          `Serum Potassium is ${latestK.value} ${latestK.unit || "mEq/L"}` +
          (latestCr ? ` while Serum Creatinine is normal (${latestCr.value} ${latestCr.unit || "mg/dL"})` : "") +
          `. Delayed centrifugation or red-cell hemolysis during blood draw frequently causes falsely elevated potassium.`,
        recommendedStep:
          "Ask your doctor (RMP) whether an urgent repeat non-hemolyzed venous sample or ECG check is appropriate.",
        safetyNote:
          "If you have chest pain, palpitations, fainting, or severe muscle weakness, treat it as urgent and call 112 / 108 immediately.",
      });
    }
  }

  // 2. Cross-Lab Vitamin D nmol/L vs ng/mL Scale Flip (2.496x factor)
  const latestVitD = findMarker(latest.markers, "vitamin_d");
  const priorVitD = prior ? findMarker(prior.markers, "vitamin_d") : undefined;
  if (latestVitD && priorVitD && latestVitD.value > 0 && priorVitD.value > 0) {
    const u1 = (latestVitD.unit || "").toLowerCase();
    const u2 = (priorVitD.unit || "").toLowerCase();
    const unitDiffers =
      (u1.includes("nmol") && u2.includes("ng")) || (u1.includes("ng") && u2.includes("nmol"));
    const ratio = Math.max(latestVitD.value, priorVitD.value) / Math.min(latestVitD.value, priorVitD.value);
    if (unitDiffers || (ratio >= 2.2 && ratio <= 2.8 && (!u1 || !u2))) {
      findings.push({
        id: `vitd-unit-flip-${latest.id}`,
        severity: "unit_mismatch",
        title: "Vitamin D Unit Mismatch Detected Across Labs (nmol/L vs ng/mL)",
        markerName: "25-OH Vitamin D",
        explanation:
          `Comparing ${latestVitD.value} ${latestVitD.unit || "(unit unlisted)"} against prior ${priorVitD.value} ${priorVitD.unit || "(unit unlisted)"} shows a ~2.5× unit-scale difference (1 ng/mL = 2.496 nmol/L). Indian labs often switch between nmol/L and ng/mL.`,
        recommendedStep:
          "Convert both reports to ng/mL (divide nmol/L by 2.496) before comparing trends with your doctor.",
        safetyNote: "Educational unit reconciliation only — never adjust vitamin doses without consulting an RMP.",
      });
    }
  }

  // 3. Platelet lakhs/cumm vs 10^3/uL 100x Scale Flip
  const latestPlt = findMarker(latest.markers, "platelets");
  const priorPlt = prior ? findMarker(prior.markers, "platelets") : undefined;
  if (latestPlt && priorPlt && latestPlt.value > 0 && priorPlt.value > 0) {
    const looksLakhsVsThousands =
      (latestPlt.value < 10 && priorPlt.value >= 50) || (priorPlt.value < 10 && latestPlt.value >= 50);
    if (looksLakhsVsThousands) {
      findings.push({
        id: `plt-unit-flip-${latest.id}`,
        severity: "unit_mismatch",
        title: "Platelet Unit Scale Difference (lakhs/cumm vs 10³/µL)",
        markerName: "Platelet Count",
        explanation:
          `One report lists platelets as ${latestPlt.value} ${latestPlt.unit || ""} and the prior lists ${priorPlt.value} ${priorPlt.unit || ""}. In Indian labs, 1.5 lakhs/cumm equals 150 ×10³/µL — this is a unit format difference, not a 100-fold drop.`,
        recommendedStep: "Normalize both values to 10³/µL (multiply lakhs/cumm × 100) when reviewing with your physician.",
        safetyNote: "If you have active bleeding, petechiae, or fever with genuinely low platelets, seek prompt medical care.",
      });
    }
  }

  // 4. HbA1c vs Fasting Blood Glucose Discordance (Anemia / Variant Hb Artifact Check)
  const latestA1c = findMarker(latest.markers, "hba1c");
  const latestFbs = findMarker(latest.markers, "fasting_glucose");
  if (latestA1c && latestFbs && latestA1c.value >= 3.5 && latestA1c.value <= 16 && latestFbs.value >= 40 && latestFbs.value <= 500) {
    // Nathan eAG = 28.7 * HbA1c - 46.7
    const estimatedAvgGlucose = 28.7 * latestA1c.value - 46.7;
    const diff = Math.abs(estimatedAvgGlucose - latestFbs.value);
    if (diff >= 55) {
      findings.push({
        id: `glycemic-discordance-${latest.id}`,
        severity: "clinical_discordance",
        title: "HbA1c & Fasting Glucose Show Wide Gap (Discuss Possible Assay Factors)",
        markerName: "HbA1c / Fasting Glucose",
        explanation:
          `An HbA1c of ${latestA1c.value}% corresponds to an estimated average glucose of ~${Math.round(estimatedAvgGlucose)} mg/dL, whereas Fasting Glucose is ${latestFbs.value} mg/dL (gap ${Math.round(diff)} mg/dL). Post-meal spikes, iron-deficiency anemia, or hemoglobin variants (common in South Asia) can cause HbA1c–FBS discordance.`,
        recommendedStep:
          "Ask your doctor (RMP) about post-prandial blood sugar (PPBS), iron/ferritin status, or fructosamine testing.",
        safetyNote: "Educational pattern observation only — do not change diabetes medicines without your doctor.",
      });
    }
  }

  // 5. Implausible Rapid Hemoglobin Swing (> 3.5 g/dL in <= 14 days)
  const latestHb = findMarker(latest.markers, "hemoglobin");
  const priorHb = prior ? findMarker(prior.markers, "hemoglobin") : undefined;
  if (latestHb && priorHb && gapDays !== null && gapDays <= 14) {
    const delta = Math.abs(latestHb.value - priorHb.value);
    if (delta >= 3.5 && latestHb.value <= 25 && priorHb.value <= 25) {
      findings.push({
        id: `rapid-hb-delta-${latest.id}`,
        severity: "verify_sample",
        title: "Unusually Rapid Hemoglobin Shift Between Recent Labs",
        markerName: "Hemoglobin",
        explanation:
          `Hemoglobin changed by ${delta.toFixed(1)} g/dL (${priorHb.value} → ${latestHb.value} g/dL) in ${Math.max(1, Math.round(gapDays))} day(s). Unless you had acute blood loss, surgery, or transfusion, check for sample dilution or lab calibration error.`,
        recommendedStep: "Confirm the sample with your physician (RMP) promptly; if you feel dizzy, faint, or short of breath, seek urgent medical evaluation.",
        safetyNote: "Sudden true hemoglobin drops require urgent medical assessment — call 112 / 108 if symptomatic.",
      });
    }
  }

  return findings;
}

/**
 * Helper to extract SanityReportSnapshots cleanly from Firestore report document shapes.
 */
export function extractSanitySnapshotsFromReports(
  reports: ReadonlyArray<{
    id: string;
    date?: string;
    uploadedAt?: string;
    hospitalName?: string;
    extractedData?: { observations?: any[]; lab_values?: any[] };
  }>,
): SanityReportSnapshot[] {
  return reports.map((r) => {
    const rawItems = [
      ...(Array.isArray(r.extractedData?.observations) ? r.extractedData!.observations : []),
      ...(Array.isArray(r.extractedData?.lab_values) ? r.extractedData!.lab_values : []),
    ];
    const markers: SanityReportMarker[] = [];
    const seen = new Set<string>();
    for (const item of rawItems) {
      const name = String(item?.marker || item?.testName || item?.name || "").trim();
      const value = typeof item?.value === "number" ? item.value : parseFloat(String(item?.value ?? ""));
      const unit = typeof item?.unit === "string" ? item.unit.trim() : "";
      if (!name || !Number.isFinite(value)) continue;
      const key = normalizeMarkerKey(name);
      if (seen.has(key)) continue;
      seen.add(key);
      markers.push({ name, value, unit });
    }
    return {
      id: r.id,
      date: r.date || r.uploadedAt,
      labName: r.hospitalName,
      markers,
    };
  });
}

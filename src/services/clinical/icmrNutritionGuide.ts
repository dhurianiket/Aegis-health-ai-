/**
 * icmrNutritionGuide.ts — Deterministic ICMR-NIN 2024 Indian Dietary & Lifestyle Reference Guide
 *
 * Maps common flagged Indian laboratory patterns to practical, culturally grounded Indian
 * kitchen & lifestyle habits derived from the ICMR-NIN "Dietary Guidelines for Indians (2024)".
 *
 * Strictly educational and non-prescriptive: NEVER prescribes supplements, dosages, or
 * medication adjustments; always recommends discussing medical nutrition therapy with an RMP
 * or registered clinical dietitian.
 */

export interface IndianNutritionGuidanceCard {
  id: string;
  triggerLabel: string;
  headline: string;
  icmrReference: string;
  indianKitchenSwaps: readonly string[];
  practicalHabits: readonly string[];
  cautionNote: string;
}

export interface FlaggedBiomarkerInput {
  name: string;
  value: number;
  unit?: string;
  status?: string;
}

const NUTRITION_CATALOG: Record<string, IndianNutritionGuidanceCard> = {
  glycemic_high: {
    id: "glycemic_high",
    triggerLabel: "Elevated HbA1c / Fasting Glucose",
    headline: "South Asian Low-Glycemic Thali & Post-Meal Movement",
    icmrReference: "ICMR-NIN Dietary Guidelines for Indians (2024) & RSSDI",
    indianKitchenSwaps: [
      "Follow the ICMR My Plate for the Day: fill half the plate with non-starchy sabzi/salad (lauki, bhindi, palak, koshimbir), one-quarter with protein (moong/masoor dal, paneer, curd, eggs, fish), and limit refined white rice/maida to one-quarter.",
      "Swap refined flour or polished white rice for whole millets (jowar, bajra, ragi rotis) or hand-pounded/brown rice with fiber-rich dal.",
      "Replace sweetened chai, packaged juices, and bakery rusks with unsweetened buttermilk (chaas), roasted chana, or soaked almonds.",
    ],
    practicalHabits: [
      "Take a gentle 15-minute walk 15–30 minutes after lunch and dinner to blunt post-prandial glucose spikes.",
      "Eat salad/dal before the carbohydrate portion of the meal (food sequencing).",
    ],
    cautionNote:
      "Educational ICMR-NIN lifestyle guide only — if you take insulin or glucose-lowering medicines, consult your doctor (RMP) before major carbohydrate changes to avoid hypoglycemia.",
  },
  iron_low: {
    id: "iron_low",
    triggerLabel: "Low Hemoglobin / Ferritin",
    headline: "Iron-Rich Indian Foods & Absorption Pairing",
    icmrReference: "ICMR-NIN Dietary Guidelines for Indians (2024) — Anemia Prevention",
    indianKitchenSwaps: [
      "Include dark green leafy vegetables (palak, methi, amaranth/chaulai), ragi, black chana, rajma, garden cress seeds (halim), sesame (til), or lean eggs/fish.",
      "Pair plant iron sources with Vitamin C (squeeze fresh nimbu/lemon over dal or poha, add amla or guava) to meaningfully boost non-heme iron absorption.",
    ],
    practicalHabits: [
      "Keep tea (chai) and coffee at least 60 minutes away from iron-rich meals — tannins significantly inhibit iron absorption.",
      "Avoid taking high-calcium dairy at the exact same meal if working on dietary iron uptake.",
    ],
    cautionNote:
      "Never self-prescribe iron tablets without confirming the underlying cause of anemia (e.g., iron deficiency vs. thalassemia minor or B12 deficiency) with your physician (RMP).",
  },
  lipids_high: {
    id: "lipids_high",
    triggerLabel: "Elevated LDL / Triglycerides",
    headline: "Heart-Healthy Indian Cooking Oils & Soluble Fiber",
    icmrReference: "ICMR-NIN (2024) & Cardiological Society of India (CSI)",
    indianKitchenSwaps: [
      "Rotate cold-pressed mustard, groundnut, or rice-bran oils and avoid repeatedly reheating frying oil (which creates trans fats).",
      "Increase soluble fiber via oats, whole dals with skin, flaxseeds (alsi), walnuts, and seasonal vegetables to support healthy LDL clearance.",
      "For elevated triglycerides, cut back on added sugar, sweets (mithai), refined white rice portions, and sugary drinks.",
    ],
    practicalHabits: [
      "Aim for 150+ minutes/week of brisk walking plus 2 sessions of light resistance exercise if cleared by your doctor.",
    ],
    cautionNote:
      "Dietary changes complement — never replace — cardiovascular risk review or prescribed therapy from your physician (RMP).",
  },
  fatty_liver_high: {
    id: "fatty_liver_high",
    triggerLabel: "Elevated SGPT (ALT) / SGOT (AST)",
    headline: "Liver-Friendly Metabolic Routine (MASLD / Fatty Liver)",
    icmrReference: "ISG / INASL MASLD Guidance & ICMR-NIN (2024)",
    indianKitchenSwaps: [
      "Eliminate fructose-heavy colas, packaged fruit juices, ultra-processed namkeen, and excess refined starches that drive hepatic fat accumulation.",
      "Prioritize adequate lean protein (dal, sprouts, curd, paneer, tofu, eggs) and bitter/cruciferous vegetables.",
    ],
    practicalHabits: [
      "Gradual, sustainable weight reduction (5–7% over months if overweight by ICMR BMI >= 23) and strict avoidance of alcohol strongly support liver enzyme recovery.",
      "Review all over-the-counter painkillers and herbal/ayurvedic powders with your doctor to rule out drug-induced liver injury.",
    ],
    cautionNote:
      "Persistent SGPT/SGOT elevations require evaluation by a physician (RMP) to rule out viral hepatitis, medications, or advanced fibrosis.",
  },
  vitamin_d_low: {
    id: "vitamin_d_low",
    triggerLabel: "Low 25-OH Vitamin D",
    headline: "Sunlight Timing & Calcium-Balanced Indian Diet",
    icmrReference: "ICMR-NIN (2024) Micronutrient Guidelines",
    indianKitchenSwaps: [
      "Include calcium-rich Indian foods (curd/dahi, paneer, ragi, sesame seeds, fortified milk) alongside doctor-guided Vitamin D evaluation.",
      "Fatty fish (rohu/mackerel/sardines) and egg yolks provide modest natural dietary Vitamin D.",
    ],
    practicalHabits: [
      "Get 15–20 minutes of direct midday sunlight (between 11 AM and 2 PM when UVB angle is effective in India) on forearms/face several days a week when practical.",
    ],
    cautionNote:
      "High-dose Vitamin D regimens should always be guided by a registered medical practitioner to avoid vitamin D toxicity or hypercalcemia.",
  },
  vitamin_b12_low: {
    id: "vitamin_b12_low",
    triggerLabel: "Low Vitamin B12",
    headline: "Indian Vegetarian & Omnivore B12 Awareness",
    icmrReference: "ICMR-NIN (2024) Micronutrient Guidelines",
    indianKitchenSwaps: [
      "For lacto-vegetarians, regular curd/dahi, paneer, milk, and B12-fortified foods help maintain baseline intake; omnivores can include eggs, fish, and poultry.",
      "Note that strictly plant-based diets naturally contain negligible bioavailable B12 — discuss testing and replacement options with your doctor.",
    ],
    practicalHabits: [
      "Long-term Metformin or acid-suppressing (PPI) use can lower B12 absorption — mention these medicines when reviewing B12 with your doctor.",
    ],
    cautionNote:
      "Consult your physician (RMP) before starting oral or injectable B12 therapy, especially if experiencing numbness or tingling.",
  },
  uric_acid_high: {
    id: "uric_acid_high",
    triggerLabel: "Elevated Uric Acid",
    headline: "Hydration & Purine-Mindful Indian Meals",
    icmrReference: "ICMR-NIN (2024) & Indian Rheumatology Guidance",
    indianKitchenSwaps: [
      "Limit sugary soft drinks, high-fructose syrups, organ meats, excessive red meat, and beer/alcohol.",
      "Low-fat curd/buttermilk, citrus fruits, cherries/amla, and adequate water intake support healthy uric acid excretion.",
    ],
    practicalHabits: [
      "Stay consistently hydrated across Indian summers (unless your doctor has set a fluid restriction for kidney or heart conditions).",
    ],
    cautionNote:
      "Never start or stop urate-lowering medicines without your doctor (RMP); sudden joint swelling needs clinical evaluation.",
  },
  renal_attention: {
    id: "renal_attention",
    triggerLabel: "Elevated Creatinine / Reduced eGFR",
    headline: "Kidney-Protective Sodium & Medication Awareness",
    icmrReference: "KDIGO 2024 & ICMR-NIN (2024) Sodium Guidelines",
    indianKitchenSwaps: [
      "Keep daily salt intake under 5 g/day (1 tsp total) by limiting papads, pickles (achaar), packaged chaat masala, and instant noodles.",
      "Favor freshly cooked home meals over processed foods containing hidden phosphate and sodium preservatives.",
    ],
    practicalHabits: [
      "Avoid self-medicating with over-the-counter NSAID painkillers (ibuprofen, diclofenac, aceclofenac) and unverified herbal/bhasma remedies without nephrologist/RMP clearance.",
    ],
    cautionNote:
      "Protein, potassium, and fluid targets vary sharply by CKD stage — always follow an individualized plan from your doctor (RMP) or renal dietitian.",
  },
};

export const ICMR_NUTRITION_DISCLAIMER =
  "Educational dietary information aligned with ICMR-NIN Dietary Guidelines for Indians (2024). Does not prescribe supplements, dosages, or medical nutrition therapy. Consult a registered medical practitioner (RMP) or clinical dietitian before making health or diet changes.";

/**
 * Deterministically maps flagged biomarkers from a user's lab reports to relevant
 * ICMR-NIN 2024 Indian kitchen & lifestyle cards (deduplicated, max 4 cards).
 */
export function getIcmrNutritionGuidanceForMarkers(
  markers: readonly FlaggedBiomarkerInput[],
): IndianNutritionGuidanceCard[] {
  const matchedIds = new Set<string>();

  for (const m of markers) {
    const name = m.name.toLowerCase();
    const val = m.value;
    const status = (m.status || "").toLowerCase();
    const isHigh = status === "high" || status === "abnormal" || status === "critical";
    const isLow = status === "low";

    if ((name.includes("hba1c") && val >= 5.7) || ((name.includes("fasting") && (name.includes("glucose") || name.includes("sugar"))) && val >= 100)) {
      matchedIds.add("glycemic_high");
    }
    if ((name.includes("hemoglobin") || name.includes("haemoglobin") || name === "hb" || name.includes("ferritin")) && (isLow || (name.includes("hemoglobin") && val < 12) || (name.includes("ferritin") && val < 20))) {
      matchedIds.add("iron_low");
    }
    if ((name.includes("ldl") && val >= 100) || (name.includes("triglyceride") && val >= 150) || (name.includes("cholesterol") && !name.includes("hdl") && isHigh)) {
      matchedIds.add("lipids_high");
    }
    if ((name.includes("sgpt") || name.includes("alt") || name.includes("sgot") || name.includes("ast")) && (isHigh || val > 40)) {
      matchedIds.add("fatty_liver_high");
    }
    if ((name.includes("vitamin d") || name.includes("25-oh")) && (isLow || val < 30)) {
      matchedIds.add("vitamin_d_low");
    }
    if ((name.includes("b12") || name.includes("cobalamin")) && (isLow || val < 250)) {
      matchedIds.add("vitamin_b12_low");
    }
    if (name.includes("uric acid") && (isHigh || val > 7.0)) {
      matchedIds.add("uric_acid_high");
    }
    if ((name.includes("creatinine") && !name.includes("urine") && (isHigh || val > 1.3)) || (name.includes("egfr") && val < 60)) {
      matchedIds.add("renal_attention");
    }
  }

  return Array.from(matchedIds)
    .slice(0, 4)
    .map((id) => NUTRITION_CATALOG[id])
    .filter(Boolean);
}

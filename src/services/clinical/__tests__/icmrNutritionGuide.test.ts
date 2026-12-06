import { describe, it, expect } from "vitest";
import {
  getIcmrNutritionGuidanceForMarkers,
  ICMR_NUTRITION_DISCLAIMER,
} from "../icmrNutritionGuide";

describe("ICMR-NIN 2024 Indian Nutrition & Lifestyle Mapper", () => {
  it("maps flagged South Asian metabolic and micronutrient biomarkers accurately", () => {
    const cards = getIcmrNutritionGuidanceForMarkers([
      { name: "HbA1c", value: 6.4, unit: "%", status: "high" },
      { name: "25-OH Vitamin D", value: 16, unit: "ng/mL", status: "low" },
      { name: "SGPT (ALT)", value: 68, unit: "U/L", status: "high" },
      { name: "Hemoglobin", value: 10.2, unit: "g/dL", status: "low" },
    ]);

    expect(cards).toHaveLength(4);
    expect(cards.map((c) => c.id)).toEqual([
      "glycemic_high",
      "vitamin_d_low",
      "fatty_liver_high",
      "iron_low",
    ]);
    // Verify Indian kitchen grounding & strict non-prescriptive medical compliance
    const allText = cards
      .map((c) => [...c.indianKitchenSwaps, ...c.practicalHabits, c.cautionNote].join(" "))
      .join(" ");
    expect(allText).toMatch(/jowar|ragi|dal|chai|nimbu/i);
    expect(allText).not.toMatch(/\b(?:take|prescribe)\s+\d+\s*(?:mg|iu|mcg)\b/i);
    expect(ICMR_NUTRITION_DISCLAIMER).toContain("ICMR-NIN");
  });

  it("returns empty array when all markers are optimal", () => {
    const cards = getIcmrNutritionGuidanceForMarkers([
      { name: "HbA1c", value: 5.2, unit: "%", status: "normal" },
      { name: "Hemoglobin", value: 14.5, unit: "g/dL", status: "normal" },
      { name: "Serum Creatinine", value: 0.9, unit: "mg/dL", status: "normal" },
    ]);
    expect(cards).toHaveLength(0);
  });
});

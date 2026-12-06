export type ClinicalBlogCategory =
  | "Metabolic & Diabetes"
  | "Vitamins & Thyroid"
  | "Liver & Kidney"
  | "Blood Counts";

export interface ClinicalBlogArticleData {
  slug: string;
  path: string;
  title: string;
  shortTitle: string;
  description: string;
  category: ClinicalBlogCategory;
  loincBadge: string;
  publishedDate: string;
  modifiedDate: string;
  readTime: string;
  guidelineSources: string;
  relatedToolPath: string;
  relatedToolLabel: string;
  keyTakeaways: readonly string[];
  referenceTable: ReadonlyArray<{
    band: string;
    conventional: string;
    siUnit?: string;
    meaning: string;
  }>;
  sections: ReadonlyArray<{
    heading: string;
    body: string;
  }>;
  doctorQuestions: readonly string[];
  faqs: ReadonlyArray<{ q: string; a: string }>;
}

export const CLINICAL_BLOG_CATALOG: readonly ClinicalBlogArticleData[] = [
  {
    slug: "blog-vitamin-d-india",
    path: "/blog-vitamin-d-india",
    title: "Vitamin D nmol/L vs ng/mL on Indian Lab Reports (Thyrocare vs Metropolis Explained)",
    shortTitle: "Vitamin D (nmol/L vs ng/mL)",
    description:
      "Why your Thyrocare 25-OH Vitamin D looks 2.5x higher than Metropolis or Dr. Lal PathLabs: exact nmol/L to ng/mL conversion (divide by 2.496), Indian deficiency thresholds, and questions for your doctor.",
    category: "Vitamins & Thyroid",
    loincBadge: "LOINC 1989-3 · 25-OH VITAMIN D",
    publishedDate: "2026-12-06",
    modifiedDate: "2026-12-06",
    readTime: "6 Min Read",
    guidelineSources: "Endocrine Society, ICMR-NIN 2024 & IFCC",
    relatedToolPath: "/tools/indian-lab-unit-converter",
    relatedToolLabel: "Open Vitamin D nmol/L ↔ ng/mL Converter",
    keyTakeaways: [
      "1 ng/mL of 25-OH Vitamin D equals 2.496 nmol/L — a reading of 50 nmol/L is only 20.0 ng/mL (insufficient/deficient).",
      "Major Indian diagnostic chains vary between ng/mL (Metropolis, Dr. Lal) and nmol/L (some Thyrocare/hospital assays), breaking raw side-by-side comparisons.",
      "Always pair Vitamin D evaluation with Serum Calcium and doctor guidance — avoid self-prescribing high-dose cholecalciferol without an RMP.",
    ],
    referenceTable: [
      { band: "Deficient", conventional: "< 20 ng/mL", siUnit: "< 50 nmol/L", meaning: "Very common in urban India; associated with fatigue, bone aches, and secondary parathyroid rise." },
      { band: "Insufficient", conventional: "20 – 29.9 ng/mL", siUnit: "50 – 74.9 nmol/L", meaning: "Borderline level; doctors often discuss sunlight habits, calcium intake, and targeted replacement." },
      { band: "Sufficient / Optimal", conventional: "30 – 100 ng/mL", siUnit: "75 – 250 nmol/L", meaning: "Adequate circulating 25-OH Vitamin D for skeletal and metabolic health." },
      { band: "Potential Toxicity", conventional: "> 100 ng/mL", siUnit: "> 250 nmol/L", meaning: "Risk of hypercalcemia and kidney strain — frequently caused by unmonitored high-dose weekly sachets." },
    ],
    sections: [
      {
        heading: "Why Indian Lab Reports Confuse nmol/L and ng/mL",
        body: "Across India, patients frequently book a preventive Aarogyam package at one diagnostic chain and a follow-up test at a neighborhood hospital lab. Because 1 ng/mL equals 2.496 nmol/L, a Vitamin D value of 60 nmol/L looks 'healthy' at first glance even though it equals 24.0 ng/mL (insufficient). Plotting both numbers on the same chart without unit normalization creates an artificial 2.5x spike or drop.",
      },
      {
        heading: "Why Vitamin D Deficiency Is So Common in Sunny India",
        body: "Despite abundant sunshine, ICMR-NIN 2024 notes widespread Vitamin D insufficiency across Indian metros due to indoor work schedules, air pollution attenuating UVB rays, higher skin melanin requiring longer midday exposure, and limited food fortification. Practical habits such as 15–20 minutes of direct midday sun on forearms plus calcium-rich curd, ragi, and sesame support overall bone health alongside medical care.",
      },
      {
        heading: "Why You Should Never Self-Mega-Dose Vitamin D",
        body: "Over-the-counter 60,000 IU weekly granules are widely available in India, but taking them indefinitely without re-checking blood levels can push 25-OH Vitamin D above 100 ng/mL, raising serum calcium and stressing kidney function. Always confirm duration and maintenance schedule with a registered medical practitioner (RMP).",
      },
    ],
    doctorQuestions: [
      "My two labs reported Vitamin D in different units (nmol/L vs ng/mL) — after converting to ng/mL, am I improving?",
      "Should we also check Albumin-Corrected Calcium or PTH alongside my Vitamin D level?",
      "When should I re-test 25-OH Vitamin D so we avoid both under-treatment and toxicity?",
    ],
    faqs: [
      { q: "How do I convert Vitamin D from nmol/L to ng/mL?", a: "Divide the nmol/L value by 2.496. For example, 75 nmol/L ÷ 2.496 = 30.0 ng/mL." },
      { q: "Is 22 ng/mL Vitamin D dangerously low?", a: "22 ng/mL falls in the Insufficient (20–29.9 ng/mL) bracket rather than severe deficiency. Share it with your doctor alongside your calcium and symptoms." },
    ],
  },
  {
    slug: "blog-fatty-liver-sgpt-fib4",
    path: "/blog-fatty-liver-sgpt-fib4",
    title: "High SGPT (ALT) & SGOT (AST) in India: Fatty Liver (MASLD) & FIB-4 Score Explained",
    shortTitle: "Fatty Liver, SGPT & FIB-4",
    description:
      "Understand elevated SGPT (ALT) and SGOT (AST) on Indian LFT reports, why MASLD (fatty liver) affects urban Indians even at normal Western BMI, and how doctors use the deterministic FIB-4 score.",
    category: "Liver & Kidney",
    loincBadge: "LOINC 1742-6 / 1920-8 · LFT & FIB-4",
    publishedDate: "2026-12-06",
    modifiedDate: "2026-12-06",
    readTime: "7 Min Read",
    guidelineSources: "ISG / INASL MASLD Guidance & AASLD",
    relatedToolPath: "/tools/fib4-fatty-liver-calculator",
    relatedToolLabel: "Calculate Your FIB-4 Fibrosis Score",
    keyTakeaways: [
      "SGPT (ALT) is more liver-specific than SGOT (AST); mild elevations (45–120 U/L) in urban India are most frequently linked to Metabolic Dysfunction-Associated Steatotic Liver Disease (MASLD / fatty liver).",
      "Doctors combine Age, AST, ALT, and Platelets into the FIB-4 index to screen for advanced liver scarring — platelets in lakhs/cumm must be multiplied by 100 first.",
      "Normal SGPT does not always rule out fatty liver, and herbal powders or painkillers can also transiently spike liver enzymes.",
    ],
    referenceTable: [
      { band: "FIB-4 < 1.30 (< 2.0 if age ≥ 65)", conventional: "Low Fibrosis Risk", meaning: "High negative predictive value against advanced liver fibrosis; focus on metabolic health with your physician." },
      { band: "FIB-4 1.30 – 2.67", conventional: "Indeterminate Zone", meaning: "Physicians frequently consider FibroScan (transient elastography) or specialist hepatology review." },
      { band: "FIB-4 > 2.67", conventional: "High Fibrosis Risk", meaning: "Warrants prompt gastroenterology/hepatology evaluation and elastography imaging." },
    ],
    sections: [
      {
        heading: "Decoding SGPT (ALT), SGOT (AST), and GGT on Indian LFTs",
        body: "Indian pathology labs commonly print 'SGPT (ALT)' and 'SGOT (AST)' on Liver Function Tests. When SGPT is higher than SGOT in someone with elevated triglycerides, HbA1c >= 5.7%, or ICMR BMI >= 23 kg/m², MASLD (formerly NAFLD) is a common pattern doctors evaluate. Conversely, an SGOT:SGPT ratio > 2 with elevated GGT often prompts review of alcohol intake or muscle/cardiac sources.",
      },
      {
        heading: "Why FIB-4 Matters More Than a Single Ultrasound Grade",
        body: "Many Indians see 'Grade 1 Fatty Liver' on routine ultrasound without knowing whether scar tissue (fibrosis) is present. Both Indian (INASL/ISG) and global guidelines recommend the non-invasive FIB-4 score — (Age × AST) ÷ (Platelets × √ALT) — as a first-line triage step to decide who needs a FibroScan.",
      },
      {
        heading: "Evidence-Backed Lifestyle Factors (ICMR-NIN 2024)",
        body: "Eliminating sugar-sweetened drinks and packaged juices, moderating refined starches, achieving gradual 5–7% weight reduction when overweight, avoiding alcohol, and reviewing all over-the-counter painkillers or unregulated herbal mixtures with an RMP are the cornerstone liver-protective steps discussed in hepatology clinics.",
      },
    ],
    doctorQuestions: [
      "Based on my FIB-4 score and ultrasound, do I need a FibroScan (elastography) or viral hepatitis (HBsAg / Anti-HCV) screening?",
      "Could any of my current medicines, gym supplements, or herbal remedies be raising SGPT/SGOT?",
      "How closely should we track my HbA1c, triglycerides, and waist circumference alongside my LFT?",
    ],
    faqs: [
      { q: "My platelets are printed as 1.9 lakhs/cumm — what do I enter for FIB-4?", a: "1.9 lakhs/cumm equals 190 × 10³/µL (10⁹/L). Aegis's free FIB-4 calculator converts lakhs/cumm automatically." },
      { q: "Can thin Indians get fatty liver?", a: "Yes — 'lean MASLD' is well documented in South Asians due to higher visceral fat at BMI 23–24.9 kg/m²." },
    ],
  },
  {
    slug: "blog-thyroid-tsh-india",
    path: "/blog-thyroid-tsh-india",
    title: "Thyroid Profile (TSH, Free T3, Free T4) in Indian Labs: Subclinical vs Overt Patterns",
    shortTitle: "Thyroid Profile (TSH / FT3 / FT4)",
    description:
      "How to read TSH, Free T4, and Anti-TPO antibodies on Indian lab reports, why fasting and biotin affect results, and key pregnancy vs adult reference differences.",
    category: "Vitamins & Thyroid",
    loincBadge: "LOINC 3016-3 · THYROID PANEL",
    publishedDate: "2026-12-06",
    modifiedDate: "2026-12-06",
    readTime: "6 Min Read",
    guidelineSources: "Indian Thyroid Society & ATA Guidelines",
    relatedToolPath: "/tools/icmr-south-asian-bmi",
    relatedToolLabel: "Check ICMR South Asian BMI & Metabolic Risk",
    keyTakeaways: [
      "TSH moves inversely to thyroid hormones: high TSH typically signals an underactive thyroid (hypothyroidism), while suppressed TSH signals an overactive thyroid.",
      "Mildly elevated TSH (4.5–10 µIU/mL) with normal Free T4 is called subclinical hypothyroidism — doctors evaluate Anti-TPO antibodies, symptoms, and pregnancy plans before deciding on therapy.",
      "High-dose Biotin (hair/nail supplements) and inconsistent draw timing can distort thyroid assays; tell your lab and doctor before blood collection.",
    ],
    referenceTable: [
      { band: "Euthyroid (Typical Adult)", conventional: "TSH 0.4 – 4.5 µIU/mL", meaning: "Generally normal thyroid axis when Free T4 is also within reference range (pregnancy targets are tighter)." },
      { band: "Subclinical Hypothyroid Pattern", conventional: "TSH 4.5 – 10 µIU/mL + Normal FT4", meaning: "Mild pituitary push; physicians often repeat in 6–8 weeks and check Anti-TPO before starting medication." },
      { band: "Overt Hypothyroid Pattern", conventional: "TSH > 10 µIU/mL or Low FT4", meaning: "Clear hormone underproduction requiring medical consultation with an RMP/endocrinologist." },
      { band: "Hyperthyroid Pattern", conventional: "TSH < 0.1 µIU/mL + High FT4/FT3", meaning: "Excess thyroid hormone activity; prompt physician review advised, especially with palpitations." },
    ],
    sections: [
      {
        heading: "Total T3/T4 vs Free T3/T4 on Indian Diagnostic Packages",
        body: "Budget full-body packages often include Total T3 and Total T4, which can fluctuate with pregnancy, oral contraceptives, or low serum albumin. Free T4 (FT4) and Free T3 (FT3) measure the unbound active hormone and give endocrinologists much clearer diagnostic accuracy when TSH is borderline.",
      },
      {
        heading: "Why Timing, Illness, and Biotin Skew Thyroid Results",
        body: "TSH follows a natural circadian rhythm (highest early morning) and can briefly dip or spike during viral fever or major stress ('non-thyroidal illness'). Additionally, popular hair-fall supplements containing high-dose Biotin (Vitamin B7) interfere with streptavidin-biotin immunoassays used by many Indian labs, producing false hyperthyroid or hypothyroid numbers.",
      },
    ],
    doctorQuestions: [
      "Since my TSH is mildly elevated with normal Free T4, should we repeat the test in 6–8 weeks or check Anti-TPO antibodies?",
      "Are any of my hair/multivitamin supplements (like Biotin) interfering with this thyroid assay?",
      "If I am planning pregnancy, what trimester-specific TSH target should we track?",
    ],
    faqs: [
      { q: "Should I take my thyroid medicine before a morning blood test?", a: "Follow your prescribing doctor's instruction — many physicians ask patients to draw morning blood before taking their daily dose for consistent longitudinal tracking." },
      { q: "Can thyroid imbalance raise LDL cholesterol?", a: "Yes — hypothyroidism slows LDL receptor clearance, often elevating total and LDL cholesterol until thyroid balance is restored." },
    ],
  },
  {
    slug: "blog-creatinine-egfr-kidney",
    path: "/blog-creatinine-egfr-kidney",
    title: "Serum Creatinine, eGFR (CKD-EPI 2021) & Urine Microalbumin: Early Kidney Guide",
    shortTitle: "Creatinine, eGFR & Kidney Health",
    description:
      "Why 'normal' Serum Creatinine can still miss early kidney strain, how the race-free CKD-EPI 2021 eGFR equation works, and why uACR microalbumin matters for Indian diabetics and hypertensives.",
    category: "Liver & Kidney",
    loincBadge: "LOINC 2160-0 / 98979-8 · RENAL PANEL",
    publishedDate: "2026-12-06",
    modifiedDate: "2026-12-06",
    readTime: "7 Min Read",
    guidelineSources: "KDIGO 2024 & Indian Society of Nephrology",
    relatedToolPath: "/tools/egfr-calculator-india",
    relatedToolLabel: "Calculate Your Race-Free CKD-EPI 2021 eGFR",
    keyTakeaways: [
      "Serum Creatinine alone depends heavily on age, sex, and muscle mass — a creatinine of 1.2 mg/dL reflects very different filtration in a 28-year-old athlete vs. a 68-year-old parent.",
      "KDIGO 2024 recommends the race-free CKD-EPI 2021 equation paired with Urine Albumin-to-Creatinine Ratio (uACR) to detect silent diabetic or hypertensive kidney strain years earlier.",
      "Frequent over-the-counter NSAID painkillers (diclofenac, ibuprofen) and unverified herbal/heavy-metal mixtures are major avoidable kidney stressors in India.",
    ],
    referenceTable: [
      { band: "G1 (Normal / High)", conventional: "eGFR ≥ 90 mL/min/1.73m²", meaning: "Normal filtration; check uACR (< 30 mg/g) if diabetic or hypertensive." },
      { band: "G2 (Mildly Decreased)", conventional: "eGFR 60 – 89 mL/min/1.73m²", meaning: "Often age-appropriate unless persistent albuminuria (uACR ≥ 30 mg/g) is present." },
      { band: "G3a – G3b (Moderate Decrease)", conventional: "eGFR 30 – 59 mL/min/1.73m²", meaning: "Requires physician/nephrologist follow-up, blood pressure control, and medication dose review." },
      { band: "G4 – G5 (Severe / Kidney Failure)", conventional: "eGFR < 30 mL/min/1.73m²", meaning: "Urgent specialist nephrology care required." },
    ],
    sections: [
      {
        heading: "Why Creatinine Alone Can Mislead Indian Families",
        body: "Older adults with lower muscle mass can have a 'within-range' creatinine of 1.1 mg/dL even while their true kidney filtration (eGFR) has declined into KDIGO G3a (< 60). Conversely, someone lifting weights or taking creatine supplements may show a mildly higher creatinine with healthy kidneys — in those cases, doctors sometimes use Cystatin C.",
      },
      {
        heading: "The Missing Test on Most Indian Checkups: Urine ACR (uACR)",
        body: "Kidney damage from diabetes and high blood pressure often leaks tiny traces of albumin into urine years before serum creatinine rises. Checking a simple spot Urine Albumin-to-Creatinine Ratio (uACR) once a year alongside eGFR gives doctors the complete KDIGO risk heatmap.",
      },
    ],
    doctorQuestions: [
      "What is my KDIGO stage combining both my CKD-EPI 2021 eGFR and a Urine Albumin-to-Creatinine Ratio (uACR)?",
      "Do any of my current medicines (such as diabetes or pain medications) require kidney-function monitoring or adjustments?",
      "Could dehydration or protein/creatine supplements have temporarily nudged my serum creatinine?",
    ],
    faqs: [
      { q: "Does one elevated creatinine reading mean Chronic Kidney Disease (CKD)?", a: "No. KDIGO defines CKD only when reduced eGFR (< 60) or kidney damage persists for more than 3 months. Dehydration or temporary medicines can cause reversible rises." },
      { q: "How do I convert Creatinine from µmol/L to mg/dL?", a: "Divide µmol/L by 88.4. For example, 106 µmol/L ÷ 88.4 = 1.20 mg/dL." },
    ],
  },
];

/** Summary directory entries combining the 2 dedicated interactive blogs + 4 catalog guides */
export interface BlogDirectoryEntry {
  slug: string;
  path: string;
  title: string;
  description: string;
  category: ClinicalBlogCategory;
  readTime: string;
  loincBadge: string;
  publishedDate: string;
  relatedToolPath: string;
  relatedToolLabel: string;
}

export const ALL_CLINICAL_BLOG_ENTRIES: readonly BlogDirectoryEntry[] = [
  {
    slug: "blog-hba1c",
    path: "/blog-hba1c.html",
    title: "What Does Your HbA1c Blood Report Mean? (ICMR & RSSDI Guide)",
    description:
      "Interactive HbA1c to Estimated Average Glucose (eAG) explorer, South Asian prediabetes thresholds (5.7%–6.4%), and 90-day glycemic velocity tracking.",
    category: "Metabolic & Diabetes",
    readTime: "6 Min Read",
    loincBadge: "LOINC 4548-4 · HbA1c",
    publishedDate: "2026-10-15",
    relatedToolPath: "/tools/hba1c-calculator-india",
    relatedToolLabel: "HbA1c ↔ eAG Calculator",
  },
  {
    slug: "blog-cbc",
    path: "/blog-cbc.html",
    title: "Complete Blood Count (CBC) Explained: Hemoglobin, Platelets, MCV & NLR",
    description:
      "Understand CBC hematology markers on Indian reports — Hemoglobin, lakhs/cumm platelets, Mentzer Index (iron deficiency vs. thalassemia minor), and lymphocytes.",
    category: "Blood Counts",
    readTime: "7 Min Read",
    loincBadge: "LOINC 58410-2 · CBC",
    publishedDate: "2026-10-18",
    relatedToolPath: "/tools/indian-lab-unit-converter",
    relatedToolLabel: "Platelet lakhs/cumm Converter",
  },
  ...CLINICAL_BLOG_CATALOG.map((b) => ({
    slug: b.slug,
    path: b.path,
    title: b.title,
    description: b.description,
    category: b.category,
    readTime: b.readTime,
    loincBadge: b.loincBadge,
    publishedDate: b.publishedDate,
    relatedToolPath: b.relatedToolPath,
    relatedToolLabel: b.relatedToolLabel,
  })),
];

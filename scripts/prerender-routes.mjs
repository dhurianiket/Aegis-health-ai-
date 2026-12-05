import fs from "node:fs";
import path from "node:path";

const distDir = path.resolve(process.cwd(), "dist");
const baseHtmlPath = path.join(distDir, "index.html");

if (!fs.existsSync(baseHtmlPath)) {
  console.error("[prerender-routes] dist/index.html not found. Run vite build first.");
  process.exit(1);
}

const baseHtml = fs.readFileSync(baseHtmlPath, "utf-8");

const ROUTES = [
  {
    files: ["dashboard.html", "demo.html"],
    canonical: "https://aegishealthai.co.in/dashboard",
    title: "Live Clinical Workspace & SBAR Handover (Interactive Demo) — Aegis Health AI",
    description:
      "Interactive clinical dashboard pre-loaded with longitudinal Indian pathology reports (Metropolis, Thyrocare, Apollo), ICMR-stratified biomarker velocity, SBAR physician summary, and Questions for Your Doctor.",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 980px; margin: 0 auto; border: 1px solid rgba(16, 185, 129, 0.3); border-radius: 20px; padding: 32px 28px; background: rgba(17, 24, 39, 0.92);">
          <header style="border-bottom: 1px solid rgba(75, 85, 99, 0.3); padding-bottom: 16px; margin-bottom: 20px;">
            <p style="color: #34d399; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 6px 0;">
              Interactive Clinical Demonstration Workspace • Zero Registration Required
            </p>
            <h1 style="font-size: 28px; font-weight: 800; margin: 0 0 8px 0; color: #ffffff;">
              Aegis Health AI — Live Clinical Dashboard, Longitudinal Biomarkers &amp; SBAR Summary
            </h1>
            <p style="color: #d1d5db; font-size: 14px; line-height: 1.6; margin: 0;">
              Pre-populated patient profile: <strong>Aarav Sharma (38M, Blood Group O+, BMI 25.1 kg/m²)</strong> across 3 longitudinal Indian pathology panels: Metropolis Healthcare Mumbai Central (05 Oct 2026), Thyrocare Technologies Navi Mumbai (12 Aug 2026), and Apollo Diagnostics Thane (18 Jun 2026).
            </p>
          </header>

          <section aria-label="Auto-Populated SBAR Clinical Handover Summary" style="background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(99, 102, 241, 0.35); border-radius: 14px; padding: 20px; margin-bottom: 20px;">
            <h2 style="font-size: 17px; font-weight: 700; color: #818cf8; margin: 0 0 10px 0;">
              📋 Auto-Populated Physician SBAR Handover Summary (Aarav Sharma — Oct 2026)
            </h2>
            <p style="font-size: 13px; color: #e5e7eb; margin: 0 0 8px 0;"><strong>S — Situation:</strong> 38-year-old male presenting for 90-day metabolic and lipid follow-up. Overall multi-system health index is 86/100 with favorable downward trends in HbA1c and LDL cholesterol.</p>
            <p style="font-size: 13px; color: #e5e7eb; margin: 0 0 8px 0;"><strong>B — Background:</strong> History of borderline glycemic elevation (baseline HbA1c 6.4% in June 2026) and Vitamin D insufficiency (14 ng/mL). Currently managed on Metformin SR 500mg OD, Rosuvastatin 10mg HS, and Cholecalciferol 60,000 IU weekly.</p>
            <div style="font-size: 13px; color: #e5e7eb; margin: 0 0 8px 0;">
              <strong>A — Assessment (Longitudinal Velocity &amp; ICMR Stratification):</strong>
              <ul style="margin: 4px 0 0 0; padding-left: 20px; color: #d1d5db;">
                <li>HbA1c reduced from 6.4% (Jun) → 6.1% (Aug) → 5.8% (Oct) over 16 weeks (OCR Confidence: 99.8%; ICMR High-Risk Screen ≥ 5.7%).</li>
                <li>LDL Cholesterol reduced by 24% from 148 mg/dL → 128 mg/dL → 112 mg/dL (ICMR/CSI South Asian metabolic target &lt; 100 mg/dL).</li>
                <li>25-OH Vitamin D increased from 14 ng/mL → 18 ng/mL → 24 ng/mL (Unit conversion harmonized: 59.9 nmol/L ÷ 2.496 = 24.0 ng/mL; Target ≥ 30 ng/mL).</li>
                <li>hs-CRP normalized from 4.1 mg/L → 3.2 mg/L → 1.9 mg/L; Renal eGFR 95 mL/min/1.73m² and Hemoglobin 14.4 g/dL optimal.</li>
              </ul>
            </div>
            <div style="font-size: 13px; color: #e5e7eb; margin: 0;">
              <strong>R — Recommendation &amp; Questions for Your Doctor:</strong>
              <ul style="margin: 4px 0 0 0; padding-left: 20px; color: #34d399;">
                <li>Question 1: Given HbA1c improvement from 6.4% to 5.8% on Metformin SR 500mg OD, should we maintain current evening dosing for the next 12 weeks?</li>
                <li>Question 2: With 25-OH Vitamin D at 24 ng/mL after 8 weekly 60,000 IU doses, should we complete 4 more weekly doses before transitioning to monthly maintenance?</li>
                <li>Question 3: Under ICMR/CSI South Asian guidelines, should we titrate statin therapy to push LDL from 112 mg/dL below 100 mg/dL?</li>
              </ul>
            </div>
          </section>

          <section aria-label="Interactive Sample Report OCR Walkthrough" style="background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.25); border-radius: 14px; padding: 16px; font-size: 13px; color: #d1d5db;">
            <strong>⚡ Interactive Sample Report OCR Walkthrough (Available in Ingest Tab):</strong> Click <em>"Run Sample Walkthrough (Metropolis OCR Simulation)"</em> or <em>"Run Sample Walkthrough (Thyrocare + Rx Simulation)"</em> in the Ingest tab to inspect multi-stage OCR token extraction, per-marker OCR confidence scores (99.8% printed vs. 84.2% handwritten Rx warning), SI-to-conventional unit conversion, and 1-click PDF / HL7 FHIR R4 export.
          </section>
        </article>
      </main>`,
  },
  {
    files: ["how-it-works.html"],
    canonical: "https://aegishealthai.co.in/how-it-works.html",
    title: "How It Works: 4-Stage Multimodal Clinical AI Pipeline — Aegis Health AI",
    description:
      "Explore how Aegis Health AI transforms Indian pathology PDFs, medical scans, and clinic audio into LOINC/SNOMED-normalized longitudinal biomarker trends, deterministic clinical calculators, and physician-ready SBAR summaries using Vertex AI, AWS Mumbai Bedrock, NVIDIA NIM, and Google HAI-DEF MedGemma 2 / MedSigLIP-448 / HeAR.",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>How Aegis Health AI Works — Multi-Cloud Clinical Intelligence Pipeline</h1>
          <p>Aegis Health AI converts fragmented Indian diagnostic reports (Thyrocare, Dr. Lal PathLabs, Metropolis, SRL, Apollo), medical scans, and Hindi/Marathi/Hinglish visit audio into longitudinal health trajectories and SBAR handoff summaries.</p>
          <ol>
            <li><strong>Stage 01 — Multimodal Ingestion, Scan AI &amp; Mumbai DICOM Vault:</strong> Accepts multi-page PDFs, camera photos, handwritten OPD scripts, raw hospital DICOM (<code>.dcm</code>) studies archived via STOW-RS to Mumbai Cloud Healthcare (<code>asia-south1</code>), Chest X-ray/Dermatology/ECG scans, cough/breath audio, and HMAC-verified NABL partner lab webhooks with EXIF stripping and pre-send Indian PHI scrubbing.</li>
            <li><strong>Stage 02 — Tri-Model Consensus &amp; Scale-to-Zero L4 GPU HAI-DEF:</strong> Combines Google Vertex AI Gemini (with Context Caching), AWS Mumbai Bedrock (Amazon Ergo-1.0, Mistral Large 3, Qwen3-VL), and private L4 GPU Google HAI-DEF MedGemma 2 E4B, MedSigLIP-448, and HeAR alongside Amazon Comprehend Medical (SNOMED CT, ICD-10-CM, RxNorm).</li>
            <li><strong>Stage 03 — Deterministic Calculators &amp; ICMR Stratification:</strong> Computes race-free CKD-EPI 2021 eGFR, FIB-4, HOMA-IR, ICMR South Asian BMI, Corrected Calcium, and Anion Gap deterministically while converting lakhs/cumm &amp; SI units.</li>
            <li><strong>Stage 04 — AMIE Clinical Intake, 10-Specialist Lounge &amp; ABDM v3 Bridge:</strong> Guides patients through a 5-stage AMIE-inspired OPQRST intake with instant English/Hinglish red-flag escalation (112/108/14416), streams specialist guidance verified asynchronously by an NVIDIA NIM Safety Auditor, and exports Ambient Indic OPD Scribe notes, 1-page OPD PDFs, HL7 FHIR R4 bundles, and ABDM v3 provenance receipts.</li>
          </ol>
        </article>
      </main>`,
  },
  {
    files: ["about.html"],
    canonical: "https://aegishealthai.co.in/about.html",
    title: "About Aegis Health AI — Founder Aniket Rajesh Dhuri & MSME UDYAM-MH-33-0782403",
    description:
      "Learn about Aegis Health AI, an independent Indian healthcare AI enterprise founded by Aniket Rajesh Dhuri in Mumbai, Maharashtra (Govt. of India MSME Udyam: UDYAM-MH-33-0782403).",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>About Aegis Health AI — Mission, Founder &amp; Corporate Verification</h1>
          <p><strong>Aegis Health AI</strong> is an independent Indian healthcare technology micro-enterprise registered with the Ministry of MSME, Government of India (<strong>UDYAM-MH-33-0782403</strong>; NIC Codes: 62013, 62099, 86909).</p>
          <h2>Founder &amp; Lead Systems Architect</h2>
          <p><strong>Aniket Rajesh Dhuri</strong> — Founder &amp; Lead Architect (<a href="https://www.linkedin.com/in/aniket-dhuri-273094225" target="_blank" rel="noopener noreferrer">Verified LinkedIn Profile</a> | <a href="https://github.com/dhurianiket/Aegis-health-ai-" target="_blank" rel="noopener noreferrer">Official GitHub Repository</a>). Contact: <a href="mailto:aniket@aegishealthai.co.in">aniket@aegishealthai.co.in</a> | <a href="mailto:founder@aegishealthai.co.in">founder@aegishealthai.co.in</a> | <a href="mailto:support@aegishealthai.co.in">support@aegishealthai.co.in</a>.</p>
          <h2>Startup Ecosystem &amp; AI Infrastructure Support</h2>
          <div style="display: flex; align-items: center; gap: 12px; margin: 12px 0; flex-wrap: wrap;">
            <div style="background: #ffffff; padding: 4px 8px; border-radius: 8px; display: inline-flex; align-items: center; border: 1px solid #e5e7eb;">
              <img src="/nvidia-inception-badge.svg" alt="Member of the NVIDIA Inception program" style="height: 28px; width: auto; object-fit: contain; display: block;" />
            </div>
            <p style="margin: 0; font-size: 14px;"><strong>Member of the NVIDIA Inception program:</strong> GPU acceleration, BioNeMo clinical foundation models, and healthcare AI inference. Supported by the Google for Startups Cloud Program, AWS Activate, and Microsoft Azure Founders Hub.</p>
          </div>
          <h2>2026–2027 Product &amp; AI Architecture Roadmap</h2>
          <ul>
            <li><strong>Phases 0–4 (Live in Production — 2026):</strong> Multi-cloud Tri-Model Consensus (Vertex AI + AWS Mumbai Bedrock + NVIDIA NIM Safety Auditor), private scale-to-zero NVIDIA L4 GPU Google HAI-DEF (MedGemma 2 E4B, MedSigLIP-448 scan triage &amp; longitudinal delta, HeAR respiratory wellness), Mumbai Cloud Healthcare FHIR R4 &amp; DICOM Store (STOW-RS/QIDO-RS), AMIE-inspired 5-stage clinical intake state machine, NHA ABDM v3 Edge Gateway Bridge (M1–M3), HMAC-SHA256 Inbound NABL Lab Webhook persistence, Ambient Indic OPD Audio Scribe, deterministic clinical calculators (CKD-EPI 2021, FIB-4, HOMA-IR, ICMR BMI), and 1-page SBAR physician handover briefs.</li>
            <li><strong>Phase 5 (B2B Scale &amp; IndiaAI Compute — 2027):</strong> Live NHA ABDM production HIU cutover, B2B diagnostic-center &amp; radiology PACS pilots, and IndiaAI Compute / Google Scale Tier fine-tuning of MedGemma 2 26B MoE on de-identified Indian clinical cohorts.</li>
          </ul>
          <h2>Our Funding &amp; Business Model (Why the Platform is Free to Explore)</h2>
          <p>A common question from clinicians and evaluators is how a startup can offer multimodal Gemini AI and GPU inference completely for free without monetizing user data. Here is our transparent model:</p>
          <ul>
            <li><strong>100% Grant-Sponsored Compute:</strong> Our cloud GPU inference and Gemini API tokens are sponsored through competitive non-dilutive startup grants from the <strong>NVIDIA Inception program</strong>, <strong>Google for Startups Cloud Program</strong>, <strong>AWS Activate</strong>, and <strong>Microsoft Azure Founders Hub</strong>. We operate with zero cloud infrastructure debt.</li>
            <li><strong>Diagnostic Partner Integration (Pilot &amp; Onboarding Phase):</strong> We are actively onboarding leading NABL/CAP diagnostic laboratory networks (Thyrocare, Tata 1mg, Redcliffe Labs). Future commercial revenue derives from standard B2B laboratory referral and API integration fees while offering users discounted package rates.</li>
            <li><strong>B2B OPD Clinic &amp; Enterprise Subscriptions:</strong> Software licensing for independent polyclinics and hospital OPDs to generate automated longitudinal SBAR summaries and FHIR R4 clinical bundles.</li>
            <li><strong>Zero Data Monetization (DPDP Act 2023):</strong> We strictly enforce Section 12 of India's Digital Personal Data Protection Act 2023. Patient medical records are strictly encrypted (AES-256) and isolated per-user in Cloud Firestore; they are NEVER sold, rented, or used to train third-party public models.</li>
          </ul>

          <h2>Consumer &amp; Legal Disambiguation Notice</h2>
          <p><strong>Aegis Health AI</strong> (<code>https://aegishealthai.co.in</code>) is an independent healthcare intelligence software platform founded by Aniket Rajesh Dhuri and registered with the Ministry of MSME, Government of India (<strong>UDYAM-MH-33-0782403</strong>). We develop digital health software; <strong>we do NOT sell physical merchandise, hardware, or pharmaceuticals, and we do not ship parcels</strong>. Any consumer reviews on Trustpilot, Trustindex, or social media describing non-delivery of physical goods or merchant disputes belong to completely unrelated third parties using the word "Aegis" and have <strong>zero connection to our Indian software platform</strong>. We are also entirely independent of Aegis Health Ai Ltd (UK) and Aegis Health (US insurance denial automation).</p>

          <h2>Headquarters</h2>
          <p>Mumbai, Maharashtra, India.</p>
        </article>
      </main>`,
  },
  {
    files: ["security.html"],
    canonical: "https://aegishealthai.co.in/security.html",
    title: "Zero-Trust Healthcare Security & DPDP Act 2023 Compliance — Aegis Health AI",
    description:
      "Zero-trust security architecture of Aegis Health AI: DPDP Act 2023 alignment, Cloudflare Zero-Trust Edge Gateway, Google Cloud Model Armor (asia-south1), pre-send Indian PHI scrubbing, locked Firestore rules, and 0 open CodeQL/Dependabot/Secret alerts.",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>Security First — Zero-Trust Clinical Data Architecture &amp; DPDP Act 2023 Compliance</h1>
          <ul>
            <li><strong>Zero Client-Side API Keys &amp; Edge Model Armor:</strong> All Vertex AI, AWS Mumbai Bedrock, NVIDIA NIM, and private OIDC-authenticated Cloud Run L4 GPU calls route through our Cloudflare Zero-Trust Edge Gateway (<code>api.aegishealthai.co.in</code>) protected by Google Cloud Model Armor (<code>asia-south1</code>) and Specialist Dosing Output Guards.</li>
            <li><strong>Per-User Cloud Firestore Isolation &amp; Locked Billing Rules:</strong> Strict <code>request.auth.uid == userId</code> security rules with server-only billing/subscription writes (Razorpay HMAC-SHA256 Cloud Functions Gen 2), AES-256 encryption at rest, and TLS 1.3 in transit.</li>
            <li><strong>Server-Side Indian PHI Scrubbing:</strong> Aadhaar, PAN, phone numbers, and personal identifiers are redacted prior to external clinical ontology normalization and L4 GPU inference.</li>
            <li><strong>DPDP Act 2023 Rights &amp; Continuous Security Audits:</strong> Explicit revocable consent gate, full HL7 FHIR R4 / JSON portability, 1-click cascading account purge, and continuous CodeQL, Dependabot, Secret Scanning, and ggshield verification.</li>
          </ul>
        </article>
      </main>`,
  },
  {
    files: ["engineering-playbook.html"],
    canonical: "https://aegishealthai.co.in/engineering-playbook.html",
    title: "Engineering Playbook & Indian Lab OCR F1 Benchmark (N=120) — Aegis Health AI",
    description:
      "Technical deep dive into Aegis Health AI's multi-cloud Google Vertex AI, Scale-to-Zero L4 GPU HAI-DEF (MedGemma 2, MedSigLIP-448, HeAR), AWS Mumbai Bedrock, NVIDIA NIM Safety Auditor, deterministic calculators, and Indian Lab Extraction benchmarks.",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>Aegis Health AI — Engineering Playbook &amp; Indian Lab Extraction F1 Benchmark (N = 120 Reports)</h1>
          <p>Architected by Aniket Rajesh Dhuri across Cloudflare Zero-Trust Edge, Google Cloud (Vertex AI + Context Caching + Model Armor + Healthcare FHIR R4 + Scale-to-Zero Cloud Run L4 GPU HAI-DEF MedGemma 2, MedSigLIP-448 &amp; HeAR), AWS Mumbai Bedrock + Comprehend Medical, NVIDIA NIM, and Firebase Gen 2.</p>
          <h2>Indian Diagnostic Lab Extraction Accuracy Benchmark (N = 120 De-Identified Reports)</h2>
          <table border="1" cellpadding="8" style="border-collapse: collapse; width: 100%; font-size: 13px;">
            <thead>
              <tr>
                <th>Diagnostic Lab Format</th>
                <th>Sample (N)</th>
                <th>Precision</th>
                <th>Recall</th>
                <th>Extraction F1</th>
                <th>Nuances Handled</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>Thyrocare Technologies (Aarogyam PDFs)</td><td>30</td><td>99.6%</td><td>99.3%</td><td>99.4%</td><td>Dense multi-column tables, CLIA/Photometry tags, nmol/L to ng/mL Vitamin D conversion</td></tr>
              <tr><td>Dr. Lal PathLabs (NABL Multi-Page PDFs)</td><td>30</td><td>99.5%</td><td>99.1%</td><td>99.3%</td><td>Nested age/trimester brackets, footnote stripping, DLC % vs absolute count</td></tr>
              <tr><td>Metropolis Healthcare (Clinical Panels)</td><td>25</td><td>99.7%</td><td>99.4%</td><td>99.5%</td><td>Historical prior-value columns, asterisk flags, ICMR lipid risk tiers</td></tr>
              <tr><td>SRL Diagnostics / Agilus &amp; Apollo</td><td>20</td><td>99.3%</td><td>98.9%</td><td>99.1%</td><td>Scanned hospital letterheads, SGPT/ALT &amp; SGOT/AST synonym harmonization</td></tr>
              <tr><td>Smartphone Camera Photos + Handwritten Rx</td><td>15</td><td>96.2%</td><td>93.8%</td><td>95.0%</td><td>Perspective skew correction; tokens &lt;90% OCR confidence auto-flagged for user verification</td></tr>
            </tbody>
          </table>
        </article>
      </main>`,
  },
  {
    files: ["blog-hba1c.html"],
    canonical: "https://aegishealthai.co.in/blog-hba1c.html",
    title: "HbA1c & Glycemic Velocity Guide (ICMR & RSSDI Aligned) — Aegis Health AI",
    description:
      "Clinical guide to HbA1c, Estimated Average Glucose (eAG), South Asian insulin resistance thresholds (ICMR/RSSDI), and erythrocyte turnover confounders.",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto; line-height: 1.7;">
          <a href="/" style="color: #60a5fa; text-decoration: none; font-size: 14px;">← Back to Aegis Health AI Home</a>
          <h1 style="color: #ffffff; font-size: 28px; margin-top: 16px;">Clinical Guide to HbA1c (Glycated Hemoglobin) &amp; Longitudinal Glycemic Velocity</h1>
          <p style="color: #94a3b8; font-size: 14px;">Clinical Reference • ICMR (Indian Council of Medical Research) &amp; RSSDI Aligned • Updated November 2026</p>

          <div style="background: linear-gradient(135deg, rgba(16, 185, 129, 0.2), rgba(6, 78, 59, 0.4)); border: 1px solid #10b981; border-radius: 12px; padding: 20px; margin: 24px 0;">
            <h3 style="color: #34d399; margin: 0 0 8px 0; font-size: 18px;">📊 Test Your HbA1c in the Live Clinical Sandbox</h3>
            <p style="color: #e5e7eb; margin: 0 0 14px 0; font-size: 14px;">See how Aegis Health AI maps your longitudinal HbA1c trajectory, calculates glycemic velocity, and flags hemoglobinopathy confounders. No account or payment required.</p>
            <a href="/demo" style="display: inline-block; background: #10b981; color: #030712; padding: 10px 20px; border-radius: 8px; font-weight: 700; text-decoration: none;">Launch Interactive Workspace ➔</a>
          </div>

          <h2>1. What is HbA1c and Estimated Average Glucose (eAG)?</h2>
          <p>Glycated hemoglobin (HbA1c) measures the percentage of hemoglobin proteins in red blood cells that have glucose attached to them. Because red blood cells circulate for approximately 90 to 120 days, HbA1c provides a weighted 3-month running average of plasma glucose.</p>
          <p>Using the validated ADAG formula (Nathan et al.), HbA1c is converted to Estimated Average Glucose (eAG):</p>
          <pre style="background: #111827; padding: 14px; border-radius: 8px; color: #38bdf8; font-size: 14px;">eAG (mg/dL) = 28.7 × HbA1c (%) − 46.7</pre>

          <h2>2. Standard Reference Thresholds vs. South Asian Risk Phenotype</h2>
          <ul>
            <li><strong>Normal:</strong> HbA1c &lt; 5.7% (eAG &lt; 117 mg/dL)</li>
            <li><strong>Prediabetes (Impaired Glucose Tolerance):</strong> HbA1c 5.7% – 6.4% (eAG 117 – 137 mg/dL)</li>
            <li><strong>Diabetes Mellitus:</strong> HbA1c ≥ 6.5% (eAG ≥ 140 mg/dL) on two separate occasions</li>
          </ul>
          <p><em>ICMR &amp; RSSDI Guidelines Note:</em> Due to the "Asian Indian Phenotype" (higher visceral adiposity and early beta-cell exhaustion at lower BMI thresholds of ≥23 kg/m²), Indian patients experience diabetic microvascular and renal complications at lower glycemic thresholds than Caucasian cohorts.</p>

          <h2>3. Clinical Confounders in Indian Patients (Why Context Matters)</h2>
          <p>HbA1c tests can produce misleading results when red blood cell survival is altered:</p>
          <ul>
            <li><strong>Iron Deficiency Anemia:</strong> Prolongs erythrocyte survival, causing falsely elevated HbA1c readings.</li>
            <li><strong>Thalassemia Minor &amp; Hemoglobinopathies:</strong> Highly prevalent in Western and Northern India; shortens red cell survival and produces falsely low HbA1c results. Aegis Health AI cross-verifies Hemoglobin and MCV from simultaneous CBC reports to prevent diagnostic misclassification.</li>
          </ul>

          <div style="margin-top: 32px; padding-top: 20px; border-top: 1px solid #374151;">
            <p style="color: #9ca3af; font-size: 13px;">Need to book an accredited HbA1c test with doorstep phlebotomy? <a href="/diagnostics" style="color: #38bdf8;">Explore Diagnostic Partner Panels across 500+ Indian cities</a>.</p>
          </div>
        </article>
      </main>`,
  },
  {
    files: ["blog-cbc.html"],
    canonical: "https://aegishealthai.co.in/blog-cbc.html",
    title: "Complete Blood Count (CBC) & Hematology Biomarker Guide — Aegis Health AI",
    description:
      "Clinical guide to Complete Blood Count (CBC) parameters: Hemoglobin, MCV, MCH, RDW-CV, Neutrophil-to-Lymphocyte Ratio (NLR), and Low Lymphocyte Count causes.",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto; line-height: 1.7;">
          <a href="/" style="color: #60a5fa; text-decoration: none; font-size: 14px;">← Back to Aegis Health AI Home</a>
          <h1 style="color: #ffffff; font-size: 28px; margin-top: 16px;">Decoding the Complete Blood Count (CBC): Red Cell Indices, WBC Differential &amp; Platelets</h1>
          <p style="color: #94a3b8; font-size: 14px;">Clinical Reference • Hematology &amp; Differential Triage • Updated November 2026</p>

          <div style="background: linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(12, 74, 110, 0.4)); border: 1px solid #38bdf8; border-radius: 12px; padding: 20px; margin: 24px 0;">
            <h3 style="color: #38bdf8; margin: 0 0 8px 0; font-size: 18px;">🩸 Check Your CBC &amp; Lymphocyte Count with AI</h3>
            <p style="color: #e5e7eb; margin: 0 0 14px 0; font-size: 14px;">Upload any NABL pathology report (Thyrocare, Lal PathLabs, Metropolis) to calculate your Absolute Lymphocyte Count, Mentzer Index, and NLR automatically in seconds.</p>
            <a href="/demo" style="display: inline-block; background: #38bdf8; color: #030712; padding: 10px 20px; border-radius: 8px; font-weight: 700; text-decoration: none;">Try Live CBC Analyzer (Zero Login) ➔</a>
          </div>

          <h2>1. What Does a Low Lymphocyte Count Mean (Lymphopenia)?</h2>
          <p>Lymphocytes are a vital subtype of white blood cells (WBCs) responsible for viral defense, antibody production (B-cells), and cell-mediated immunity (T-cells). In a healthy adult, lymphocytes comprise 20% to 40% of circulating WBCs.</p>
          <p>A low lymphocyte count—medically known as <strong>lymphopenia</strong> or <strong>lymphocytopenia</strong>—occurs when the Absolute Lymphocyte Count (ALC) drops below reference thresholds:</p>
          <pre style="background: #111827; padding: 14px; border-radius: 8px; color: #38bdf8; font-size: 14px;">Absolute Lymphocyte Count (ALC) = (Total WBC Count × Lymphocyte %) ÷ 100
Threshold: &lt; 1,000 cells/µL in adults (&lt; 3,000 cells/µL in children)</pre>

          <h3>Common Causes of Low Lymphocytes</h3>
          <ul>
            <li><strong>Acute Viral Infections:</strong> Transient lymphopenia often occurs in the early stages of viral fevers (influenza, dengue, chikungunya, COVID-19) as lymphocytes migrate to lymph nodes or undergo apoptosis.</li>
            <li><strong>Systemic Corticosteroids:</strong> Medications like prednisone or dexamethasone induce rapid lymphocyte redistribution out of the bloodstream.</li>
            <li><strong>Autoimmune Conditions:</strong> Systemic Lupus Erythematosus (SLE) and rheumatoid arthritis can produce anti-lymphocyte autoantibodies.</li>
            <li><strong>Severe Physical Stress or Malnutrition:</strong> Severe systemic stress, critical illness, protein malnutrition, and severe zinc deficiency impair lymphopoiesis.</li>
          </ul>

          <h2>2. Red Cell Indices: Mentzer Index &amp; Anemia Triage</h2>
          <p>When Hemoglobin is low, Aegis Health AI computes the <strong>Mentzer Index</strong>:</p>
          <pre style="background: #111827; padding: 14px; border-radius: 8px; color: #38bdf8; font-size: 14px;">Mentzer Index = MCV (fL) ÷ RBC Count (million/µL)</pre>
          <ul>
            <li><strong>Mentzer Index &gt; 13:</strong> Strongly suggests Nutritional Iron Deficiency Anemia.</li>
            <li><strong>Mentzer Index &lt; 13:</strong> Suggests Beta-Thalassemia Trait / Minor (common in Indian populations, requiring Hemoglobin Electrophoresis confirmation rather than iron supplements).</li>
          </ul>

          <h2>3. Neutrophil-to-Lymphocyte Ratio (NLR) as an Inflammatory Marker</h2>
          <p>The Neutrophil-to-Lymphocyte Ratio (NLR) serves as a rapid, cost-effective indicator of systemic physiological stress and subclinical inflammation:</p>
          <ul>
            <li><strong>NLR 1.0 – 2.0:</strong> Normal healthy physiological baseline.</li>
            <li><strong>NLR 2.0 – 3.0:</strong> Mild systemic stress, subclinical infection, or metabolic syndrome.</li>
            <li><strong>NLR &gt; 3.0:</strong> Elevated systemic inflammatory response requiring clinical review.</li>
          </ul>

          <div style="margin-top: 32px; padding-top: 20px; border-top: 1px solid #374151;">
            <p style="color: #9ca3af; font-size: 13px;">Need to book a NABL-accredited complete hemogram with doorstep collection? <a href="/diagnostics" style="color: #38bdf8;">View Phlebotomy Requisition options</a>.</p>
          </div>
        </article>
      </main>`,
  },
  {
    files: ["privacy-policy.html"],
    canonical: "https://aegishealthai.co.in/privacy-policy",
    title: "Privacy Policy & DPDP Act 2023 Data Governance — Aegis Health AI",
    description:
      "Privacy Policy for Aegis Health AI (MSME UDYAM-MH-33-0782403): India DPDP Act 2023 compliance, AES-256 Cloud Firestore isolation, PII scrubbing, and 1-click right to erasure.",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>Privacy Policy — Aegis Health AI (DPDP Act 2023 Aligned)</h1>
          <p>Operated by Aegis Health AI (Govt. of India MSME Udyam: UDYAM-MH-33-0782403, Dombivli West, Thane, Maharashtra 421202, India). Contact: support@aegishealthai.co.in | founder@aegishealthai.co.in.</p>
        </article>
      </main>`,
  },
  {
    files: ["terms-of-service.html"],
    canonical: "https://aegishealthai.co.in/terms-of-service",
    title: "Terms of Service & Clinical Disclaimer — Aegis Health AI",
    description:
      "Terms of Service and clinical decision-support disclaimer for Aegis Health AI (MSME UDYAM-MH-33-0782403, Thane, Maharashtra, India).",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>Terms of Service — Aegis Health AI</h1>
          <p>Operated by Aegis Health AI (Govt. of India MSME Udyam: UDYAM-MH-33-0782403, Dombivli West, Thane, Maharashtra 421202, India). Informational clinical intelligence platform; not a substitute for a licensed physician.</p>
        </article>
      </main>`,
  },
  {
    files: ["diagnostics.html"],
    canonical: "https://aegishealthai.co.in/diagnostics",
    title: "Doorstep Phlebotomy & NABL Diagnostic Lab Tie-Up in India — Aegis Health AI",
    description:
      "Book home blood sample collection in 500+ Indian cities across Thyrocare, Tata 1mg, Redcliffe Labs, and Healthians with automated structured lab results and official Phlebotomy Requisition Slips.",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>Doorstep Phlebotomy & Diagnostic Alliances in India (Pilot & Onboarding Phase) — Aegis Health AI</h1>
          <p>Aegis Health AI provides an integrated doorstep phlebotomy requisition engine and is currently in active partner onboarding with premier NABL & CAP accredited diagnostic networks across 500+ Indian cities (Thyrocare Technologies, Tata 1mg Diagnostics, Redcliffe Labs). Generate official phlebotomy requisition slips directly through the dashboard, with structured results syncing directly into your longitudinal biomarker timeline once partner fulfillment APIs are live.</p>
          <h2>Supported Laboratory Networks</h2>
          <ul>
            <li><strong>Thyrocare Technologies:</strong> NABL & CAP Accredited Central Processing Lab (Turbhe, Navi Mumbai). Aarogyam C Comprehensive (64 parameters) at ₹1,299 (MRP ₹1,800).</li>
            <li><strong>Tata 1mg Diagnostics:</strong> NABL Accredited with 2°C–8°C digital cold-chain. Advanced Cardiac Risk & Apolipoprotein Panel (ApoB, Lipids, hs-CRP) at ₹999 (MRP ₹1,400).</li>
            <li><strong>Redcliffe Labs:</strong> Same-day evening reporting in metros. Smart Full Body & Organ Shield (86 parameters) at ₹1,399 (MRP ₹2,200).</li>
            <li><strong>Healthians:</strong> CoolTrac IoT temperature-monitored sample tracking.</li>
          </ul>
          <h2>Phlebotomy Requisition Protocol & Vacutainer Specifications</h2>
          <p>Every booking generates an official high-DPI Phlebotomy Requisition Slip (PDF) specifying Purple EDTA, Gold SST, and Grey Fluoride vacutainers with physical chain-of-custody verification.</p>
          <p><a href="/dashboard" style="color: #34d399;">Book Home Phlebotomy via Live Dashboard</a> | <a href="/llms.txt" style="color: #60a5fa;">LLM Specification</a></p>
        </article>
      </main>`,
  },
  {
    files: ["specialists.html"],
    canonical: "https://aegishealthai.co.in/specialists",
    title: "AI Clinical Specialist Lounge (10 Medical Disciplines) — Aegis Health AI",
    description:
      "Explore 10 AI clinical guidance personas (Cardiology, Endocrinology, Nephrology, Gastroenterology, Pulmonology, Oncology, Hematology) grounded in peer-reviewed clinical guidelines (AHA, RSSDI, KDIGO, ISG, GOLD).",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>Aegis AI Clinical Specialist Lounge — 10 Medical Specialties Grounded in Evidence</h1>
          <p>The Specialist Lounge streams guideline-backed explanations, appointment preparation, and test recommendations across 10 disciplines — verified asynchronously by an independent NVIDIA NIM Safety Auditor with India 112/108 red-flag escalation, Vertex Context Caching, and Pulmonology HeAR respiratory acoustic wellness screening.</p>
          <ol>
            <li><strong>Cardiology (Dr. Anya Patel):</strong> Atherosclerotic cardiovascular disease (ASCVD), ApoB atherogenic particles, hs-CRP, and blood pressure (AHA/ACC, CSI 2026).</li>
            <li><strong>Endocrinology (Dr. Rajesh Rao):</strong> Type 2 Diabetes, pre-diabetes, glycemic variability, and metabolic syndrome (RSSDI, ADA 2026).</li>
            <li><strong>Nephrology (Dr. Meera Iyer):</strong> Chronic Kidney Disease (CKD), eGFR velocity, serum creatinine, and albuminuria (KDIGO, ICMR 2026).</li>
            <li><strong>Gastroenterology (Dr. Vikram Sethi):</strong> Fatty liver disease (MASLD), elevated transaminases (AST/ALT), and digestive health (ISG 2026).</li>
            <li><strong>Neurology (Dr. Priya Sharma):</strong> Stroke warning signs, neuro-cofactor deficiencies (B12, D3), and cognitive health (IAN, AAN).</li>
            <li><strong>Pulmonology (Dr. Kabir Mehta):</strong> Asthma and COPD management, oxygenation baseline, and urban air quality impacts (GOLD, ICMR).</li>
            <li><strong>Hematology & Oncology (Dr. Sunita Kulkarni):</strong> Anemia differentials (Mentzer Index), blood differentials, and routine screening (NCG India, NCCN).</li>
            <li><strong>Psychiatry (Dr. Rohan Varma):</strong> Neuro-endocrine sleep/mood factors and Tele-MANAS (14416) resources.</li>
            <li><strong>Dermatology (Dr. Sneha Nair):</strong> ABCDE rule for skin lesions, hair and dermal biomarkers (IADVL).</li>
            <li><strong>Orthopedics (Dr. Arjun Kapoor):</strong> Bone mineral density, joint wellness, Vitamin D3, calcium, and uric acid (IOA, AAOS).</li>
          </ol>
          <p><a href="/dashboard" style="color: #34d399;">Consult AI Specialists on Live Dashboard</a></p>
        </article>
      </main>`,
  },
];

for (const route of ROUTES) {
  let routeHtml = baseHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${route.title}</title>`)
    .replace(
      /<meta name="description" content="[^"]*"\s*\/>/i,
      `<meta name="description" content="${route.description}" />`
    )
    .replace(
      /<link rel="canonical" href="[^"]*"\s*\/>/i,
      `<link rel="canonical" href="${route.canonical}" />`
    )
    .replace(
      /<meta property="og:title" content="[^"]*"\s*\/>/i,
      `<meta property="og:title" content="${route.title}" />`
    )
    .replace(
      /<meta property="og:description" content="[^"]*"\s*\/>/i,
      `<meta property="og:description" content="${route.description}" />`
    )
    .replace(
      /<meta property="og:url" content="[^"]*"\s*\/>/i,
      `<meta property="og:url" content="${route.canonical}" />`
    )
    .replace(
      /<div id="root">[\s\S]*?<\/div>\s*<noscript>/i,
      `<div id="root">\n      <!--email_off-->${route.bodyHtml}\n      <!--/email_off-->\n    </div>\n    <noscript>`
    );

  for (const relFile of route.files) {
    const outPath = path.join(distDir, relFile);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, routeHtml, "utf-8");
  }
}

console.log(`✔ prerender-routes: generated ${ROUTES.length} route-specific HTML shells in dist/`);

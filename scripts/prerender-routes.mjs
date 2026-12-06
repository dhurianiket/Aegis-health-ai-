import fs from "node:fs";
import path from "node:path";

const SITE_URL = "https://aegishealthai.co.in";
const DISCOVER_IMAGE_URL = `${SITE_URL}/aegis-launch-poster-landscape.png`;
const DISCOVER_IMAGE_WIDTH = 1200;
const DISCOVER_IMAGE_HEIGHT = 630;
const LASTMOD = "2026-12-06";
const AUTHOR_NAME = "Aniket Rajesh Dhuri";
const AUTHOR_URL = "https://www.linkedin.com/in/aniket-dhuri-273094225";
const ORG_ID = `${SITE_URL}/#organization`;

const distDir = path.resolve(process.cwd(), "dist");
const publicDir = path.resolve(process.cwd(), "public");
const baseHtmlPath = path.join(distDir, "index.html");
const feedsOnly = process.argv.includes("--feeds-only");

function escapeAttr(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildBreadcrumbJsonLd(items) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

function buildArticleJsonLd({
  canonical,
  headline,
  description,
  datePublished,
  dateModified,
  breadcrumbName,
  faqs = [],
}) {
  const graph = [
    {
      "@type": ["BlogPosting", "MedicalWebPage"],
      "@id": `${canonical}#article`,
      mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
      headline,
      description,
      inLanguage: "en-IN",
      datePublished,
      dateModified,
      author: {
        "@type": "Person",
        name: AUTHOR_NAME,
        url: AUTHOR_URL,
      },
      publisher: {
        "@type": "Organization",
        "@id": ORG_ID,
        name: "Aegis Health AI",
        logo: {
          "@type": "ImageObject",
          url: `${SITE_URL}/icon-512.png`,
        },
      },
      image: {
        "@type": "ImageObject",
        url: DISCOVER_IMAGE_URL,
        width: DISCOVER_IMAGE_WIDTH,
        height: DISCOVER_IMAGE_HEIGHT,
      },
      medicalAudience: {
        "@type": "MedicalAudience",
        audienceType: "Patient",
      },
    },
    buildBreadcrumbJsonLd([
      { name: "Home", url: `${SITE_URL}/` },
      { name: "Clinical Guides", url: `${SITE_URL}/blogs` },
      { name: breadcrumbName, url: canonical },
    ]),
  ];

  if (faqs.length > 0) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: f.a,
        },
      })),
    });
  }

  return { "@context": "https://schema.org", "@graph": graph };
}

function buildToolJsonLd({ canonical, name, description, breadcrumbName }) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["MedicalWebPage", "SoftwareApplication"],
        "@id": `${canonical}#tool`,
        name,
        description,
        url: canonical,
        applicationCategory: "HealthApplication",
        operatingSystem: "Web",
        inLanguage: "en-IN",
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "INR",
        },
        publisher: { "@id": ORG_ID },
        image: {
          "@type": "ImageObject",
          url: DISCOVER_IMAGE_URL,
          width: DISCOVER_IMAGE_WIDTH,
          height: DISCOVER_IMAGE_HEIGHT,
        },
      },
      buildBreadcrumbJsonLd([
        { name: "Home", url: `${SITE_URL}/` },
        { name: "Free Clinical Tools", url: `${SITE_URL}/tools` },
        { name: breadcrumbName, url: canonical },
      ]),
    ],
  };
}

function buildToolBodyHtml({
  shortTitle,
  badge,
  guideline,
  summary,
  formulaText,
  relatedBlogPath,
  relatedBlogLabel,
}) {
  return `
      <main style="min-height: 100vh; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto; line-height: 1.7;">
          <nav aria-label="Breadcrumb" style="font-size: 13px; color: #94a3b8; margin-bottom: 12px;">
            <a href="/" style="color: #60a5fa; text-decoration: none;">Home</a> /
            <a href="/tools" style="color: #60a5fa; text-decoration: none;">Free Clinical Tools</a> /
            <span style="color: #e2e8f0;">${shortTitle}</span>
          </nav>
          <p style="color: #2dd4bf; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em;">${badge} · Zero-Login Deterministic Math</p>
          <h1 style="color: #ffffff; font-size: 30px; margin-top: 8px;">${shortTitle} — Aegis Health AI</h1>
          <p style="color: #cbd5e1; font-size: 15px;">${summary}</p>
          <section style="background: #0f172a; border: 1px solid rgba(45, 212, 191, 0.3); border-radius: 12px; padding: 18px; margin: 20px 0;">
            <h2 style="font-size: 16px; color: #5eead4; margin: 0 0 8px 0;">Validated Clinical Formula (${guideline})</h2>
            <p style="margin: 0; font-size: 14px; color: #e2e8f0;">${formulaText}</p>
          </section>
          <p style="font-size: 13px; color: #94a3b8;">100% browser-local TypeScript math — zero PHI leaves your device. Educational reference only; consult a Registered Medical Practitioner (RMP) for clinical decisions.</p>
          <p style="margin-top: 16px;">
            <a href="/dashboard" style="display: inline-block; background: #14b8a6; color: #030712; padding: 10px 18px; border-radius: 8px; font-weight: 700; text-decoration: none; margin-right: 12px;">Auto-Calculate From Your Lab PDF</a>
            <a href="${relatedBlogPath}" style="color: #38bdf8; text-decoration: underline;">${relatedBlogLabel}</a>
          </p>
        </article>
      </main>`;
}

const ROUTES = [
  {
    files: ["dashboard.html", "demo.html"],
    canonical: `${SITE_URL}/dashboard`,
    title: "Live Clinical Workspace & SBAR Handover (Interactive Demo) — Aegis Health AI",
    description:
      "Interactive clinical dashboard pre-loaded with longitudinal Indian pathology reports (Metropolis, Thyrocare, Apollo), ICMR-stratified biomarker velocity, SBAR physician summary, and Questions for Your Doctor.",
    ogType: "website",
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
              Auto-Populated Physician SBAR Handover Summary (Aarav Sharma — Oct 2026)
            </h2>
            <p style="font-size: 13px; color: #e5e7eb; margin: 0 0 8px 0;"><strong>S — Situation:</strong> 38-year-old male presenting for 90-day metabolic and lipid follow-up. Overall multi-system health index is 86/100 with favorable downward trends in HbA1c and LDL cholesterol.</p>
            <p style="font-size: 13px; color: #e5e7eb; margin: 0 0 8px 0;"><strong>B — Background:</strong> History of borderline glycemic elevation (baseline HbA1c 6.4% in June 2026) and Vitamin D insufficiency (14 ng/mL).</p>
            <div style="font-size: 13px; color: #e5e7eb; margin: 0 0 8px 0;">
              <strong>A — Assessment (Longitudinal Velocity &amp; ICMR Stratification):</strong>
              <ul style="margin: 4px 0 0 0; padding-left: 20px; color: #d1d5db;">
                <li>HbA1c reduced from 6.4% (Jun) → 6.1% (Aug) → 5.8% (Oct) over 16 weeks (ICMR High-Risk Screen ≥ 5.7%).</li>
                <li>LDL Cholesterol reduced by 24% from 148 mg/dL → 128 mg/dL → 112 mg/dL (ICMR/CSI South Asian metabolic target &lt; 100 mg/dL).</li>
                <li>25-OH Vitamin D increased from 14 ng/mL → 18 ng/mL → 24 ng/mL (Unit conversion harmonized: 59.9 nmol/L ÷ 2.496 = 24.0 ng/mL; Target ≥ 30 ng/mL).</li>
                <li>hs-CRP normalized from 4.1 mg/L → 3.2 mg/L → 1.9 mg/L; Renal eGFR 95 mL/min/1.73m² and Hemoglobin 14.4 g/dL optimal.</li>
              </ul>
            </div>
          </section>

          <section aria-label="Interactive Sample Report OCR Walkthrough" style="background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.25); border-radius: 14px; padding: 16px; font-size: 13px; color: #d1d5db;">
            <strong>Interactive Sample Report Walkthrough + 15-Second Home Vitals + Vernacular Audio MP3 Briefings:</strong> Explore longitudinal cross-lab sanity checks, ICMR-NIN 2024 Indian kitchen tips, 3D Digital Twin highlights, and 1-click PDF / HL7 FHIR R4 export.
          </section>
        </article>
      </main>`,
  },
  {
    files: ["how-it-works.html"],
    canonical: `${SITE_URL}/how-it-works.html`,
    title: "How Aegis Health AI Reads Indian Blood Reports in 30 Seconds (Free)",
    description:
      "Upload Thyrocare, Metropolis, or Dr. Lal PathLabs PDFs or clinic audio. Get plain-English, Hindi & Marathi explanations, 3D organ views & SBAR doctor briefs.",
    ogType: "website",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>How Aegis Health AI Works — Multi-Cloud Clinical Intelligence Pipeline</h1>
          <p>Aegis Health AI converts fragmented Indian diagnostic reports (Thyrocare, Dr. Lal PathLabs, Metropolis, SRL, Apollo), medical scans, and Hindi/Marathi/Hinglish visit audio into longitudinal health trajectories and SBAR handoff summaries.</p>
          <ol>
            <li><strong>Stage 01 — Multimodal Ingestion, Scan AI &amp; Mumbai DICOM Vault:</strong> Accepts multi-page PDFs, camera photos, handwritten OPD scripts, raw hospital DICOM (<code>.dcm</code>) studies archived via STOW-RS to Mumbai Cloud Healthcare (<code>asia-south1</code>), Chest X-ray/Dermatology/ECG scans, cough/breath audio, and HMAC-verified NABL partner lab webhooks with EXIF stripping and pre-send Indian PHI scrubbing.</li>
            <li><strong>Stage 02 — Tri-Model Consensus &amp; Scale-to-Zero L4 GPU HAI-DEF:</strong> Combines Google Vertex AI Gemini (with Context Caching), AWS Mumbai Bedrock (Claude Sonnet 4.6, Amazon Ergo-1.0, Mistral Large 3, Qwen3-VL, Voxtral), and private L4 GPU Google HAI-DEF MedGemma 2 26B-A4B, TxGemma 9B pharmacology/ADME, MedSigLIP-448, and HeAR alongside Amazon Comprehend Medical (SNOMED CT, ICD-10-CM, RxNorm).</li>
            <li><strong>Stage 03 — Deterministic Calculators, Cross-Lab Sanity Guard &amp; ICMR-NIN 2024 Guide:</strong> Computes race-free CKD-EPI 2021 eGFR, FIB-4, HOMA-IR, ICMR South Asian BMI, Corrected Calcium, and Anion Gap deterministically, detects hemolysis/unit-mismatch anomalies, and pairs biomarkers with regional Indian dietary pointers.</li>
            <li><strong>Stage 04 — AMIE Clinical Intake, 10-Domain Specialist Lounge, Vernacular Audio MP3 &amp; ABDM v3 Bridge:</strong> Guides patients through a 5-stage AMIE-inspired OPQRST intake with instant English/Hinglish red-flag escalation (112/108/14416), generates 60-second Hindi/Marathi/Tamil/Telugu/Bengali audio MP3 summaries, logs 15-second Home Vitals with urgent thresholds, and exports 1-page OPD PDFs and HL7 FHIR R4 bundles.</li>
          </ol>
        </article>
      </main>`,
  },
  {
    files: ["about.html"],
    canonical: `${SITE_URL}/about.html`,
    title: "About Aegis Health AI India — Free Blood Report AI & Founder Story",
    description:
      "Built in Mumbai by Aniket Rajesh Dhuri (MSME UDYAM-MH-33-0782403). Free DPDP-compliant Indian blood report analyzer, 3D digital twin & deterministic lab calculators.",
    ogType: "website",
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
            <li><strong>Phases 0–5 (Live in Production — 2026):</strong> Multi-cloud Tri-Model Consensus (Vertex AI + AWS Mumbai Bedrock + NVIDIA NIM Safety Auditor), private scale-to-zero NVIDIA L4 GPU Google HAI-DEF (MedGemma 2 26B-A4B, TxGemma 9B pharmacology, MedSigLIP-448, HeAR), Mumbai Cloud Healthcare FHIR R4 &amp; DICOM Store (STOW-RS/QIDO-RS), AMIE 5-stage intake, NHA ABDM v3 Edge Gateway Bridge, HMAC-SHA256 NABL Lab Webhook persistence, Ambient Indic OPD Audio Scribe, zero-login Clinical Calculators Hub (<code>/tools</code>), Searchable Indian Clinical Guides (<code>/blogs</code> + <code>/rss.xml</code>), Cross-Lab Sanity Guard, ICMR-NIN 2024 Kitchen Guide, Vernacular Audio MP3 Briefings, 15-Second Home Vitals Micro-Log, and Caregiver Parents Health Pulse.</li>
            <li><strong>Phase 6 (B2B Scale &amp; IndiaAI Compute — 2027):</strong> Live NHA ABDM production HIU cutover, B2B diagnostic-center &amp; radiology PACS pilots, and IndiaAI Compute fine-tuning of MedGemma 2 26B MoE on de-identified Indian clinical cohorts.</li>
          </ul>
          <h2>Consumer &amp; Legal Disambiguation Notice</h2>
          <p><strong>Aegis Health AI</strong> (<code>https://aegishealthai.co.in</code>) is an independent healthcare intelligence software platform registered with the Ministry of MSME, Government of India (<strong>UDYAM-MH-33-0782403</strong>). We develop digital health software; <strong>we do NOT sell physical merchandise, hardware, or pharmaceuticals</strong>. We are completely independent of Aegis Health Ai Ltd (UK) and Aegis Health (US).</p>
          <h2>Headquarters</h2>
          <p>Mumbai, Maharashtra, India.</p>
        </article>
      </main>`,
  },
  {
    files: ["security.html"],
    canonical: `${SITE_URL}/security.html`,
    title: "Zero-Trust Healthcare Security & DPDP Act 2023 Compliance — Aegis Health AI",
    description:
      "Zero-trust security architecture of Aegis Health AI: DPDP Act 2023 alignment, Cloudflare Zero-Trust Edge Gateway, Google Cloud Model Armor (asia-south1), pre-send Indian PHI scrubbing, locked Firestore rules, and 0 open CodeQL/Dependabot/Secret alerts.",
    ogType: "website",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>Security First — Zero-Trust Clinical Data Architecture &amp; DPDP Act 2023 Compliance</h1>
          <ul>
            <li><strong>Zero Client-Side API Keys &amp; Edge Model Armor:</strong> All Vertex AI, AWS Mumbai Bedrock, NVIDIA NIM, and private OIDC-authenticated Cloud Run L4 GPU calls route through our Cloudflare Zero-Trust Edge Gateway (<code>api.aegishealthai.co.in</code>) protected by Google Cloud Model Armor (<code>asia-south1</code>), Specialist Dosing Output Guards, <code>Cache-Control: no-store</code>, and <code>Cross-Origin-Resource-Policy</code>.</li>
            <li><strong>Per-User Cloud Firestore Isolation &amp; Locked Append-Only Rules:</strong> Strict <code>request.auth.uid == userId</code> isolation covering clinical reports, home vitals micro-logs (server-enforced timestamps and physiological bounds), and server-only Razorpay billing writes, backed by 25 automated Firestore Emulator rules tests.</li>
            <li><strong>Server-Side Indian PHI Scrubbing &amp; Zero-PHI Analytics:</strong> Aadhaar, PAN, emails, and Indian phone numbers are scrubbed before external clinical ontology normalization and stripped from GA4 Consent Mode v2 telemetry.</li>
            <li><strong>DPDP Act 2023 Rights &amp; Continuous Security Audits:</strong> Explicit revocable consent gate, full HL7 FHIR R4 / JSON portability, 1-click cascading account purge, and continuous CodeQL, Dependabot, Secret Scanning, and ggshield verification.</li>
          </ul>
        </article>
      </main>`,
  },
  {
    files: ["engineering-playbook.html"],
    canonical: `${SITE_URL}/engineering-playbook.html`,
    title: "Engineering Playbook & Indian Lab OCR F1 Benchmark (N=120) — Aegis Health AI",
    description:
      "Technical deep dive into Aegis Health AI's multi-cloud Google Vertex AI, Scale-to-Zero L4 GPU HAI-DEF (MedGemma 2 26B-A4B, TxGemma 9B, MedSigLIP-448, HeAR), AWS Mumbai Bedrock, NVIDIA NIM Safety Auditor, deterministic calculators, and Indian Lab Extraction benchmarks.",
    ogType: "website",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>Aegis Health AI — Engineering Playbook &amp; Indian Lab Extraction F1 Benchmark (N = 120 Reports)</h1>
          <p>Architected by Aniket Rajesh Dhuri across Cloudflare Zero-Trust Edge, Google Cloud (Vertex AI + Context Caching + Model Armor + Healthcare FHIR R4 &amp; DICOM Store + Scale-to-Zero Cloud Run L4 GPU HAI-DEF MedGemma 2 26B-A4B, TxGemma 9B, MedSigLIP-448 &amp; HeAR), AWS Mumbai Bedrock + Comprehend Medical, NVIDIA NIM, and Firebase Gen 2.</p>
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
    files: ["blogs.html"],
    canonical: `${SITE_URL}/blogs`,
    title: "Indian Clinical Lab Guides & Biomarker Reference Library — Aegis Health AI",
    description:
      "Plain-language Indian pathology guides grounded in ICMR, RSSDI, KDIGO 2024, and ISG standards: HbA1c, CBC, Vitamin D (nmol/L vs ng/mL), Fatty Liver SGPT & FIB-4, Thyroid TSH, and Creatinine/eGFR.",
    ogType: "website",
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CollectionPage",
          "@id": `${SITE_URL}/blogs#collection`,
          name: "Aegis Health AI — Indian Clinical Lab Guides",
          url: `${SITE_URL}/blogs`,
          description:
            "Searchable library of Indian clinical lab reference guides grounded in ICMR, RSSDI, KDIGO 2024, and Indian Thyroid Society guidelines.",
          inLanguage: "en-IN",
          publisher: { "@id": ORG_ID },
        },
        buildBreadcrumbJsonLd([
          { name: "Home", url: `${SITE_URL}/` },
          { name: "Clinical Guides", url: `${SITE_URL}/blogs` },
        ]),
      ],
    },
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto; line-height: 1.7;">
          <h1>Indian Clinical Lab Guides &amp; Biomarker Explanations</h1>
          <p>Plain-language, evidence-grounded reference guides built specifically for Thyrocare, Dr. Lal PathLabs, Metropolis, Apollo, and SRL reports across India.</p>
          <ul>
            <li><a href="/blog-vitamin-d-india" style="color: #38bdf8;">Vitamin D nmol/L vs ng/mL on Indian Lab Reports (Thyrocare vs Metropolis Explained)</a></li>
            <li><a href="/blog-fatty-liver-sgpt-fib4" style="color: #38bdf8;">High SGPT (ALT) &amp; SGOT (AST) in India: Fatty Liver (MASLD) &amp; FIB-4 Score Explained</a></li>
            <li><a href="/blog-thyroid-tsh-india" style="color: #38bdf8;">Thyroid Profile (TSH, Free T3, Free T4) in Indian Labs: Subclinical vs Overt Patterns</a></li>
            <li><a href="/blog-creatinine-egfr-kidney" style="color: #38bdf8;">Serum Creatinine, eGFR (CKD-EPI 2021) &amp; Urine Microalbumin: Early Kidney Guide</a></li>
            <li><a href="/blog-hba1c.html" style="color: #38bdf8;">What Does Your HbA1c Blood Report Mean? (ICMR &amp; RSSDI Guide)</a></li>
            <li><a href="/blog-cbc.html" style="color: #38bdf8;">Complete Blood Count (CBC) Explained: Hemoglobin, Platelets, MCV &amp; NLR</a></li>
          </ul>
          <p><a href="/tools" style="color: #34d399;">Open Free Indian Clinical Calculators</a> | <a href="/rss.xml" style="color: #60a5fa;">Subscribe via RSS Feed</a></p>
        </article>
      </main>`,
  },
  {
    files: ["blog-hba1c.html"],
    canonical: `${SITE_URL}/blog-hba1c.html`,
    title: "Is HbA1c 5.7% or 5.8% Normal? Indian HbA1c Chart & Calculator (ICMR)",
    description:
      "HbA1c 5.8% equals 120 mg/dL average blood sugar (borderline prediabetes under ICMR/RSSDI). Check normal HbA1c (<5.7%), full chart & free eAG calculator.",
    ogType: "article",
    jsonLd: buildArticleJsonLd({
      canonical: `${SITE_URL}/blog-hba1c.html`,
      headline: "Is HbA1c 5.7% or 5.8% Normal? Indian HbA1c Chart & eAG Calculator (ICMR / RSSDI)",
      description:
        "HbA1c 5.8% equals 120 mg/dL average blood sugar (borderline prediabetes under ICMR/RSSDI). Check normal HbA1c (<5.7%), full chart & free eAG calculator.",
      datePublished: "2026-10-15",
      dateModified: LASTMOD,
      breadcrumbName: "HbA1c & eAG Guide",
      faqs: [
        {
          q: "Is HbA1c 5.8% normal or prediabetes?",
          a: "Under ICMR and RSSDI guidelines, an HbA1c of 5.8% falls in the early prediabetes range (5.7%–6.4%) and corresponds to an Estimated Average Glucose (eAG) of about 120 mg/dL over the past 90 days. Normal HbA1c is below 5.7%.",
        },
        {
          q: "What is a normal HbA1c level in India?",
          a: "Normal HbA1c is below 5.7% (eAG < 117 mg/dL). Prediabetes is 5.7% to 6.4% (eAG 117–137 mg/dL), and 6.5% or higher indicates diabetes on confirmatory testing.",
        },
        {
          q: "How do I convert HbA1c to Estimated Average Glucose (eAG)?",
          a: "Use the validated ADAG Nathan formula: eAG (mg/dL) = 28.7 × HbA1c (%) − 46.7. For example, 28.7 × 5.8 − 46.7 = 120 mg/dL.",
        },
      ],
    }),
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto; line-height: 1.7;">
          <nav aria-label="Breadcrumb" style="font-size: 13px; color: #94a3b8;">
            <a href="/" style="color: #60a5fa; text-decoration: none;">Home</a> /
            <a href="/blogs" style="color: #60a5fa; text-decoration: none;">Clinical Guides</a> /
            <a href="/tools/hba1c-calculator-india" style="color: #2dd4bf; text-decoration: none;">HbA1c Calculator</a>
          </nav>
          <h1 style="color: #ffffff; font-size: 28px; margin-top: 16px;">Is HbA1c 5.7% or 5.8% Normal? Indian HbA1c Chart &amp; Estimated Average Glucose (eAG)</h1>
          <p style="color: #94a3b8; font-size: 14px;">Author: Aniket Rajesh Dhuri • ICMR &amp; RSSDI Aligned • Updated ${LASTMOD}</p>
          <p style="background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.35); padding: 14px; border-radius: 10px;"><strong>Quick Answer:</strong> Normal HbA1c is <strong>below 5.7%</strong>. An <strong>HbA1c of 5.7% or 5.8%</strong> falls in the <strong>early prediabetes range (5.7%–6.4%)</strong> under ICMR/RSSDI guidelines, with <strong>HbA1c 5.8% = ~120 mg/dL</strong> 90-day average blood sugar.</p>
          <img src="/aegis-launch-poster-landscape.png" alt="HbA1c Clinical Guide — Aegis Health AI" width="1200" height="630" style="width: 100%; height: auto; border-radius: 12px; margin: 16px 0;" />
          <h2>1. What is HbA1c and Estimated Average Glucose (eAG)?</h2>
          <p>Glycated hemoglobin (HbA1c) provides a weighted 3-month running average of plasma glucose. Using the validated ADAG formula (Nathan et al.): <code>eAG (mg/dL) = 28.7 × HbA1c (%) − 46.7</code>.</p>
          <h2>2. Standard Reference Thresholds vs. South Asian Risk Phenotype</h2>
          <ul>
            <li><strong>Normal:</strong> HbA1c &lt; 5.7% (eAG &lt; 117 mg/dL)</li>
            <li><strong>Prediabetes:</strong> HbA1c 5.7% – 6.4% (eAG 117 – 137 mg/dL; HbA1c 5.8% = 120 mg/dL)</li>
            <li><strong>Diabetes Mellitus:</strong> HbA1c ≥ 6.5% (eAG ≥ 140 mg/dL) on confirmatory testing</li>
          </ul>
          <h2>3. Clinical Confounders in Indian Patients</h2>
          <p>Iron deficiency anemia can falsely elevate HbA1c, whereas beta-thalassemia minor or hemolytic anemias can falsely lower HbA1c. Always review alongside CBC Hemoglobin and MCV with a Registered Medical Practitioner (RMP).</p>
          <p><a href="/tools/hba1c-calculator-india" style="color: #34d399;">Open Free HbA1c ↔ eAG Calculator</a></p>
        </article>
      </main>`,
  },
  {
    files: ["blog-cbc.html"],
    canonical: `${SITE_URL}/blog-cbc.html`,
    title: "CBC Report Explained: Low Lymphocytes, Platelets & Hemoglobin Chart",
    description:
      "What does a low lymphocyte count (<1,000/µL) mean? Understand CBC Hemoglobin, Platelets (lakhs/cumm), MCV & iron deficiency vs thalassemia on Indian reports.",
    ogType: "article",
    jsonLd: buildArticleJsonLd({
      canonical: `${SITE_URL}/blog-cbc.html`,
      headline: "CBC Report Explained: Low Lymphocytes, Platelets, Hemoglobin & MCV Chart (India)",
      description:
        "What does a low lymphocyte count (<1,000/µL) mean? Understand CBC Hemoglobin, Platelets (lakhs/cumm), MCV & iron deficiency vs thalassemia on Indian reports.",
      datePublished: "2026-10-18",
      dateModified: LASTMOD,
      breadcrumbName: "CBC Hematology Guide",
      faqs: [
        {
          q: "What does a low lymphocyte count mean on a CBC blood test?",
          a: "A low lymphocyte count (lymphopenia, Absolute Lymphocyte Count < 1,000 cells/µL in adults) most commonly reflects a temporary viral infection (dengue, influenza, COVID-19), steroid medication, acute physical stress, or nutritional deficiency. Discuss persistent drops with a Registered Medical Practitioner (RMP).",
        },
        {
          q: "How does the Mentzer Index distinguish Iron Deficiency from Thalassemia Minor?",
          a: "Mentzer Index = MCV (fL) ÷ RBC count (million/µL). Values > 13 suggest iron deficiency anemia, while < 13 suggest beta-thalassemia trait requiring doctor-ordered Hb electrophoresis.",
        },
        {
          q: "How do I convert platelets from lakhs/cumm to 10³/µL?",
          a: "Multiply lakhs/cumm by 100. For example, 2.1 lakhs/cumm equals 210 × 10³/µL (210,000 /µL).",
        },
      ],
    }),
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto; line-height: 1.7;">
          <nav aria-label="Breadcrumb" style="font-size: 13px; color: #94a3b8;">
            <a href="/" style="color: #60a5fa; text-decoration: none;">Home</a> /
            <a href="/blogs" style="color: #60a5fa; text-decoration: none;">Clinical Guides</a> /
            <a href="/tools/indian-lab-unit-converter" style="color: #2dd4bf; text-decoration: none;">Platelet Unit Converter</a>
          </nav>
          <h1 style="color: #ffffff; font-size: 28px; margin-top: 16px;">Decoding the Complete Blood Count (CBC): Red Cell Indices, WBC Differential &amp; Platelets</h1>
          <p style="color: #94a3b8; font-size: 14px;">Author: Aniket Rajesh Dhuri • ICMR Hematology Reference • Updated ${LASTMOD}</p>
          <img src="/aegis-launch-poster-landscape.png" alt="CBC Hematology Clinical Guide — Aegis Health AI" width="1200" height="630" style="width: 100%; height: auto; border-radius: 12px; margin: 16px 0;" />
          <h2>1. Absolute Lymphocyte Count (ALC) &amp; Lymphopenia</h2>
          <p><code>ALC = (Total WBC Count × Lymphocyte %) ÷ 100</code>. Transient lymphopenia (&lt; 1,000 cells/µL in adults) frequently occurs during viral fevers such as dengue, influenza, or COVID-19.</p>
          <h2>2. Mentzer Index: Iron Deficiency vs. Beta-Thalassemia Trait</h2>
          <p><code>Mentzer Index = MCV (fL) ÷ RBC Count (million/µL)</code>. Above 13 favors iron deficiency; below 13 suggests beta-thalassemia minor requiring clinician review and Hb electrophoresis.</p>
          <h2>3. Platelets in Indian Labs (lakhs/cumm vs 10³/µL)</h2>
          <p>Normal adult platelets range from 1.5 to 4.5 lakhs/cumm (150–450 × 10³/µL). Tracking 24–48 hour serial velocity alongside Hematocrit is vital during monsoon viral fevers.</p>
          <p><a href="/tools/indian-lab-unit-converter" style="color: #34d399;">Convert Platelets (lakhs/cumm ↔ 10³/µL)</a></p>
        </article>
      </main>`,
  },
  {
    files: ["blog-vitamin-d-india.html"],
    canonical: `${SITE_URL}/blog-vitamin-d-india`,
    title: "Vitamin D nmol/L vs ng/mL on Indian Lab Reports (Thyrocare vs Metropolis) — Aegis Health AI",
    description:
      "Why your Thyrocare 25-OH Vitamin D looks 2.5x higher than Metropolis or Dr. Lal PathLabs: exact nmol/L to ng/mL conversion (divide by 2.496), Indian deficiency thresholds, and doctor questions.",
    ogType: "article",
    jsonLd: buildArticleJsonLd({
      canonical: `${SITE_URL}/blog-vitamin-d-india`,
      headline: "Vitamin D nmol/L vs ng/mL on Indian Lab Reports (Thyrocare vs Metropolis Explained)",
      description:
        "Why your Thyrocare 25-OH Vitamin D looks 2.5x higher than Metropolis or Dr. Lal PathLabs: exact nmol/L to ng/mL conversion (divide by 2.496), Indian deficiency thresholds, and questions for your doctor.",
      datePublished: LASTMOD,
      dateModified: LASTMOD,
      breadcrumbName: "Vitamin D (nmol/L vs ng/mL)",
      faqs: [
        {
          q: "How do I convert Vitamin D from nmol/L to ng/mL?",
          a: "Divide the nmol/L value by 2.496. For example, 75 nmol/L ÷ 2.496 = 30.0 ng/mL.",
        },
        {
          q: "Is 22 ng/mL Vitamin D dangerously low?",
          a: "22 ng/mL falls in the Insufficient (20–29.9 ng/mL) bracket rather than severe deficiency. Review with your doctor alongside calcium and symptoms.",
        },
      ],
    }),
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto; line-height: 1.7;">
          <nav aria-label="Breadcrumb" style="font-size: 13px; color: #94a3b8;">
            <a href="/" style="color: #60a5fa; text-decoration: none;">Home</a> /
            <a href="/blogs" style="color: #60a5fa; text-decoration: none;">Clinical Guides</a> /
            <span style="color: #e2e8f0;">Vitamin D (nmol/L vs ng/mL)</span>
          </nav>
          <h1 style="color: #ffffff; font-size: 28px; margin-top: 16px;">Vitamin D nmol/L vs ng/mL on Indian Lab Reports (Thyrocare vs Metropolis Explained)</h1>
          <p style="color: #94a3b8; font-size: 14px;">Author: Aniket Rajesh Dhuri • Endocrine Society &amp; ICMR-NIN 2024 • Updated ${LASTMOD}</p>
          <img src="/aegis-launch-poster-landscape.png" alt="Vitamin D nmol/L vs ng/mL Indian Lab Guide — Aegis Health AI" width="1200" height="630" style="width: 100%; height: auto; border-radius: 12px; margin: 16px 0;" />
          <p><strong>Key Conversion:</strong> 1 ng/mL of 25-OH Vitamin D equals <strong>2.496 nmol/L</strong>. A reading of 50 nmol/L is only 20.0 ng/mL (insufficient/deficient). Always pair Vitamin D review with Serum Calcium and Registered Medical Practitioner (RMP) guidance rather than self-mega-dosing weekly 60,000 IU sachets.</p>
          <ul>
            <li><strong>Deficient:</strong> &lt; 20 ng/mL (&lt; 50 nmol/L)</li>
            <li><strong>Insufficient:</strong> 20 – 29.9 ng/mL (50 – 74.9 nmol/L)</li>
            <li><strong>Sufficient:</strong> 30 – 100 ng/mL (75 – 250 nmol/L)</li>
            <li><strong>Potential Toxicity:</strong> &gt; 100 ng/mL (&gt; 250 nmol/L)</li>
          </ul>
          <p><a href="/tools/indian-lab-unit-converter" style="color: #34d399;">Open Vitamin D nmol/L ↔ ng/mL Converter</a></p>
        </article>
      </main>`,
  },
  {
    files: ["blog-fatty-liver-sgpt-fib4.html"],
    canonical: `${SITE_URL}/blog-fatty-liver-sgpt-fib4`,
    title: "High SGPT (ALT) & SGOT (AST) in India: Fatty Liver (MASLD) & FIB-4 Guide — Aegis Health AI",
    description:
      "Understand elevated SGPT (ALT) and SGOT (AST) on Indian LFT reports, why MASLD (fatty liver) affects urban Indians even at normal Western BMI, and how doctors use the deterministic FIB-4 score.",
    ogType: "article",
    jsonLd: buildArticleJsonLd({
      canonical: `${SITE_URL}/blog-fatty-liver-sgpt-fib4`,
      headline: "High SGPT (ALT) & SGOT (AST) in India: Fatty Liver (MASLD) & FIB-4 Score Explained",
      description:
        "Understand elevated SGPT (ALT) and SGOT (AST) on Indian LFT reports, why MASLD (fatty liver) affects urban Indians even at normal Western BMI, and how doctors use the deterministic FIB-4 score.",
      datePublished: LASTMOD,
      dateModified: LASTMOD,
      breadcrumbName: "Fatty Liver, SGPT & FIB-4",
      faqs: [
        {
          q: "My platelets are printed as 1.9 lakhs/cumm — what do I enter for FIB-4?",
          a: "1.9 lakhs/cumm equals 190 × 10³/µL (10⁹/L). Aegis's free FIB-4 calculator converts lakhs/cumm automatically.",
        },
        {
          q: "Can thin Indians get fatty liver?",
          a: "Yes — lean MASLD is well documented in South Asians due to higher visceral fat at ICMR BMI 23–24.9 kg/m².",
        },
      ],
    }),
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto; line-height: 1.7;">
          <nav aria-label="Breadcrumb" style="font-size: 13px; color: #94a3b8;">
            <a href="/" style="color: #60a5fa; text-decoration: none;">Home</a> /
            <a href="/blogs" style="color: #60a5fa; text-decoration: none;">Clinical Guides</a> /
            <span style="color: #e2e8f0;">Fatty Liver, SGPT &amp; FIB-4</span>
          </nav>
          <h1 style="color: #ffffff; font-size: 28px; margin-top: 16px;">High SGPT (ALT) &amp; SGOT (AST) in India: Fatty Liver (MASLD) &amp; FIB-4 Score Explained</h1>
          <p style="color: #94a3b8; font-size: 14px;">Author: Aniket Rajesh Dhuri • ISG / INASL MASLD Guidance • Updated ${LASTMOD}</p>
          <img src="/aegis-launch-poster-landscape.png" alt="Fatty Liver SGPT and FIB-4 Guide — Aegis Health AI" width="1200" height="630" style="width: 100%; height: auto; border-radius: 12px; margin: 16px 0;" />
          <p>Mild SGPT (ALT) elevations on Indian Liver Function Tests are frequently associated with Metabolic Dysfunction-Associated Steatotic Liver Disease (MASLD). Doctors compute the non-invasive <strong>FIB-4 score</strong> = <code>(Age × AST) ÷ (Platelets × √ALT)</code> to decide who needs a FibroScan.</p>
          <ul>
            <li><strong>FIB-4 &lt; 1.30 (&lt; 2.0 if age ≥ 65):</strong> Low risk of advanced liver fibrosis.</li>
            <li><strong>FIB-4 1.30 – 2.67:</strong> Indeterminate zone — discuss FibroScan with your doctor.</li>
            <li><strong>FIB-4 &gt; 2.67:</strong> High risk — warrants prompt gastroenterology/hepatology evaluation.</li>
          </ul>
          <p><a href="/tools/fib4-fatty-liver-calculator" style="color: #34d399;">Calculate Your FIB-4 Fibrosis Score (Free)</a></p>
        </article>
      </main>`,
  },
  {
    files: ["blog-thyroid-tsh-india.html"],
    canonical: `${SITE_URL}/blog-thyroid-tsh-india`,
    title: "Thyroid Profile (TSH, Free T3, Free T4) in Indian Labs Explained — Aegis Health AI",
    description:
      "How to read TSH, Free T4, and Anti-TPO antibodies on Indian lab reports, why fasting and biotin affect results, and key pregnancy vs adult reference differences.",
    ogType: "article",
    jsonLd: buildArticleJsonLd({
      canonical: `${SITE_URL}/blog-thyroid-tsh-india`,
      headline: "Thyroid Profile (TSH, Free T3, Free T4) in Indian Labs: Subclinical vs Overt Patterns",
      description:
        "How to read TSH, Free T4, and Anti-TPO antibodies on Indian lab reports, why fasting and biotin affect results, and key pregnancy vs adult reference differences.",
      datePublished: LASTMOD,
      dateModified: LASTMOD,
      breadcrumbName: "Thyroid Profile (TSH / FT3 / FT4)",
      faqs: [
        {
          q: "Should I take my thyroid medicine before a morning blood test?",
          a: "Follow your prescribing doctor's instruction — many physicians ask patients to draw morning blood before taking their daily dose for consistent longitudinal tracking.",
        },
        {
          q: "Can thyroid imbalance raise LDL cholesterol?",
          a: "Yes — hypothyroidism slows LDL receptor clearance, often elevating total and LDL cholesterol until thyroid balance is restored.",
        },
      ],
    }),
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto; line-height: 1.7;">
          <nav aria-label="Breadcrumb" style="font-size: 13px; color: #94a3b8;">
            <a href="/" style="color: #60a5fa; text-decoration: none;">Home</a> /
            <a href="/blogs" style="color: #60a5fa; text-decoration: none;">Clinical Guides</a> /
            <span style="color: #e2e8f0;">Thyroid Profile (TSH / FT3 / FT4)</span>
          </nav>
          <h1 style="color: #ffffff; font-size: 28px; margin-top: 16px;">Thyroid Profile (TSH, Free T3, Free T4) in Indian Labs: Subclinical vs Overt Patterns</h1>
          <p style="color: #94a3b8; font-size: 14px;">Author: Aniket Rajesh Dhuri • Indian Thyroid Society &amp; ATA Guidelines • Updated ${LASTMOD}</p>
          <img src="/aegis-launch-poster-landscape.png" alt="Thyroid TSH Free T3 Free T4 Guide — Aegis Health AI" width="1200" height="630" style="width: 100%; height: auto; border-radius: 12px; margin: 16px 0;" />
          <p>TSH moves inversely to thyroid hormones. Mildly elevated TSH (4.5–10 µIU/mL) with normal Free T4 indicates subclinical hypothyroidism, which doctors often confirm with repeat testing and Anti-TPO antibodies. Beware high-dose Biotin hair/nail supplements distorting immunoassays.</p>
          <p><a href="/tools/icmr-south-asian-bmi" style="color: #34d399;">Check ICMR South Asian BMI &amp; Metabolic Risk</a></p>
        </article>
      </main>`,
  },
  {
    files: ["blog-creatinine-egfr-kidney.html"],
    canonical: `${SITE_URL}/blog-creatinine-egfr-kidney`,
    title: "Serum Creatinine, eGFR (CKD-EPI 2021) & Urine Microalbumin Guide — Aegis Health AI",
    description:
      "Why 'normal' Serum Creatinine can still miss early kidney strain, how the race-free CKD-EPI 2021 eGFR equation works, and why uACR microalbumin matters for Indian diabetics and hypertensives.",
    ogType: "article",
    jsonLd: buildArticleJsonLd({
      canonical: `${SITE_URL}/blog-creatinine-egfr-kidney`,
      headline: "Serum Creatinine, eGFR (CKD-EPI 2021) & Urine Microalbumin: Early Kidney Guide",
      description:
        "Why 'normal' Serum Creatinine can still miss early kidney strain, how the race-free CKD-EPI 2021 eGFR equation works, and why uACR microalbumin matters for Indian diabetics and hypertensives.",
      datePublished: LASTMOD,
      dateModified: LASTMOD,
      breadcrumbName: "Creatinine, eGFR & Kidney Health",
      faqs: [
        {
          q: "Does one elevated creatinine reading mean Chronic Kidney Disease (CKD)?",
          a: "No. KDIGO defines CKD only when reduced eGFR (< 60) or kidney damage persists for more than 3 months.",
        },
        {
          q: "How do I convert Creatinine from µmol/L to mg/dL?",
          a: "Divide µmol/L by 88.4. For example, 106 µmol/L ÷ 88.4 = 1.20 mg/dL.",
        },
      ],
    }),
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto; line-height: 1.7;">
          <nav aria-label="Breadcrumb" style="font-size: 13px; color: #94a3b8;">
            <a href="/" style="color: #60a5fa; text-decoration: none;">Home</a> /
            <a href="/blogs" style="color: #60a5fa; text-decoration: none;">Clinical Guides</a> /
            <span style="color: #e2e8f0;">Creatinine, eGFR &amp; Kidney Health</span>
          </nav>
          <h1 style="color: #ffffff; font-size: 28px; margin-top: 16px;">Serum Creatinine, eGFR (CKD-EPI 2021) &amp; Urine Microalbumin: Early Kidney Guide</h1>
          <p style="color: #94a3b8; font-size: 14px;">Author: Aniket Rajesh Dhuri • KDIGO 2024 &amp; Indian Society of Nephrology • Updated ${LASTMOD}</p>
          <img src="/aegis-launch-poster-landscape.png" alt="Creatinine and CKD-EPI 2021 eGFR Guide — Aegis Health AI" width="1200" height="630" style="width: 100%; height: auto; border-radius: 12px; margin: 16px 0;" />
          <p>Serum Creatinine alone depends heavily on age, sex, and muscle mass. KDIGO 2024 recommends the race-free <strong>CKD-EPI 2021 eGFR</strong> equation paired with a spot <strong>Urine Albumin-to-Creatinine Ratio (uACR)</strong> to detect silent diabetic or hypertensive kidney strain years earlier.</p>
          <p><a href="/tools/egfr-calculator-india" style="color: #34d399;">Calculate Your Race-Free CKD-EPI 2021 eGFR (Free)</a></p>
        </article>
      </main>`,
  },
  {
    files: ["tools.html"],
    canonical: `${SITE_URL}/tools`,
    title: "Free Indian Clinical Calculators & Lab Unit Converters (Zero Login) — Aegis Health AI",
    description:
      "6 deterministic browser-local Indian medical calculators: CKD-EPI 2021 eGFR, HbA1c to eAG, FIB-4 Fatty Liver Index, HOMA-IR, ICMR South Asian BMI, and Thyrocare/Metropolis Unit Converter.",
    ogType: "website",
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CollectionPage",
          "@id": `${SITE_URL}/tools#collection`,
          name: "Free Indian Clinical Calculators & Lab Unit Converters",
          url: `${SITE_URL}/tools`,
          description:
            "Zero-login deterministic clinical calculators built for Indian lab report formats (KDIGO 2024, ICMR, RSSDI, ISG).",
          inLanguage: "en-IN",
          publisher: { "@id": ORG_ID },
        },
        buildBreadcrumbJsonLd([
          { name: "Home", url: `${SITE_URL}/` },
          { name: "Free Clinical Tools", url: `${SITE_URL}/tools` },
        ]),
      ],
    },
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto; line-height: 1.7;">
          <h1>Free Clinical Calculators &amp; Indian Lab Unit Converters (Zero Login)</h1>
          <p>Deterministic TypeScript clinical formulas running 100% locally in your browser with zero signup and zero PHI transmitted.</p>
          <ul>
            <li><a href="/tools/egfr-calculator-india" style="color: #2dd4bf;">CKD-EPI 2021 eGFR Kidney Function Calculator (mg/dL or µmol/L)</a></li>
            <li><a href="/tools/hba1c-calculator-india" style="color: #2dd4bf;">HbA1c to Average Blood Sugar (eAG) Calculator (ICMR / RSSDI)</a></li>
            <li><a href="/tools/fib4-fatty-liver-calculator" style="color: #2dd4bf;">FIB-4 Fatty Liver (MASLD / NAFLD) Score Calculator (supports lakhs/cumm)</a></li>
            <li><a href="/tools/homa-ir-calculator" style="color: #2dd4bf;">HOMA-IR Insulin Resistance Calculator (India &amp; PCOS)</a></li>
            <li><a href="/tools/icmr-south-asian-bmi" style="color: #2dd4bf;">ICMR South Asian BMI &amp; Waist-to-Height Calculator</a></li>
            <li><a href="/tools/indian-lab-unit-converter" style="color: #2dd4bf;">Indian Lab Report Unit Converter (Vitamin D nmol/L, Platelets lakhs/cumm, mmol/L)</a></li>
          </ul>
        </article>
      </main>`,
  },
  {
    files: ["tools/egfr-calculator-india.html"],
    canonical: `${SITE_URL}/tools/egfr-calculator-india`,
    title: "CKD-EPI 2021 eGFR Kidney Function Calculator (India) — Aegis Health AI",
    description:
      "Compute race-free CKD-EPI 2021 eGFR from Serum Creatinine (mg/dL or µmol/L), age, and sex with KDIGO 2024 G1–G5 staging. Zero login, 100% private.",
    ogType: "website",
    jsonLd: buildToolJsonLd({
      canonical: `${SITE_URL}/tools/egfr-calculator-india`,
      name: "CKD-EPI 2021 eGFR Kidney Function Calculator (India)",
      description:
        "Race-free CKD-EPI 2021 estimated Glomerular Filtration Rate calculator with KDIGO 2024 G1–G5 staging.",
      breadcrumbName: "eGFR Calculator",
    }),
    bodyHtml: buildToolBodyHtml({
      shortTitle: "CKD-EPI 2021 eGFR Kidney Function Calculator (India)",
      badge: "KDIGO 2024 · Race-Free",
      guideline: "KDIGO 2024 / Indian Society of Nephrology",
      summary:
        "Compute exact race-free estimated Glomerular Filtration Rate (eGFR) from Serum Creatinine (mg/dL or µmol/L), age, and sex with KDIGO G1–G5 staging.",
      formulaText:
        "eGFR = 142 × min(Scr/κ, 1)^α × max(Scr/κ, 1)^(-1.200) × 0.9938^Age × (1.012 if Female). Supports automatic µmol/L ÷ 88.4 conversion.",
      relatedBlogPath: "/blog-creatinine-egfr-kidney",
      relatedBlogLabel: "Read Creatinine, eGFR & uACR Guide",
    }),
  },
  {
    files: ["tools/hba1c-calculator-india.html"],
    canonical: `${SITE_URL}/tools/hba1c-calculator-india`,
    title: "HbA1c to Average Blood Sugar (eAG) Calculator (ICMR / RSSDI) — Aegis Health AI",
    description:
      "Convert 90-day HbA1c % into Estimated Average Glucose (mg/dL & mmol/L) with ICMR and RSSDI South Asian prediabetes and diabetes thresholds. Free & private.",
    ogType: "website",
    jsonLd: buildToolJsonLd({
      canonical: `${SITE_URL}/tools/hba1c-calculator-india`,
      name: "HbA1c to Average Blood Sugar (eAG) Calculator (ICMR / RSSDI)",
      description:
        "Convert HbA1c percentage into Estimated Average Glucose (eAG) in mg/dL and mmol/L using the ADAG Nathan equation.",
      breadcrumbName: "HbA1c ↔ eAG Calculator",
    }),
    bodyHtml: buildToolBodyHtml({
      shortTitle: "HbA1c to Average Blood Sugar (eAG) Calculator (ICMR / RSSDI)",
      badge: "ICMR / RSSDI · LOINC 4548-4",
      guideline: "ICMR-INDIAB & RSSDI / Nathan ADAG Formula",
      summary:
        "Convert your 90-day HbA1c percentage into Estimated Average Glucose in mg/dL & mmol/L with South Asian prediabetes (5.7%–6.4%) and diabetes (≥ 6.5%) brackets.",
      formulaText: "eAG (mg/dL) = 28.7 × HbA1c (%) − 46.7; eAG (mmol/L) = eAG (mg/dL) ÷ 18.018.",
      relatedBlogPath: "/blog-hba1c.html",
      relatedBlogLabel: "Read HbA1c Clinical Guide",
    }),
  },
  {
    files: ["tools/fib4-fatty-liver-calculator.html"],
    canonical: `${SITE_URL}/tools/fib4-fatty-liver-calculator`,
    title: "FIB-4 Fatty Liver (MASLD / NAFLD) Fibrosis Score Calculator — Aegis Health AI",
    description:
      "Calculate non-invasive FIB-4 liver fibrosis score from Age, SGOT (AST), SGPT (ALT), and Platelets (supports Indian lakhs/cumm or 10³/µL). Free & private.",
    ogType: "website",
    jsonLd: buildToolJsonLd({
      canonical: `${SITE_URL}/tools/fib4-fatty-liver-calculator`,
      name: "FIB-4 Fatty Liver (MASLD / NAFLD) Fibrosis Score Calculator",
      description:
        "Non-invasive FIB-4 fibrosis risk calculator supporting Indian lakhs/cumm and 10³/µL platelet counts.",
      breadcrumbName: "FIB-4 Fatty Liver Calculator",
    }),
    bodyHtml: buildToolBodyHtml({
      shortTitle: "FIB-4 Fatty Liver (MASLD / NAFLD) Fibrosis Score Calculator",
      badge: "ISG / AASLD MASLD",
      guideline: "Indian Society of Gastroenterology & AASLD",
      summary:
        "Estimate non-invasive liver fibrosis risk from Age, SGOT (AST), SGPT (ALT), and Platelets — supports Indian lakhs/cumm or 10³/µL lab units.",
      formulaText:
        "FIB-4 = (Age × AST [U/L]) ÷ (Platelets [10⁹/L] × √ALT [U/L]). Platelets in lakhs/cumm are automatically multiplied by 100.",
      relatedBlogPath: "/blog-fatty-liver-sgpt-fib4",
      relatedBlogLabel: "Read Fatty Liver & SGPT Guide",
    }),
  },
  {
    files: ["tools/homa-ir-calculator.html"],
    canonical: `${SITE_URL}/tools/homa-ir-calculator`,
    title: "HOMA-IR Insulin Resistance Calculator (India & PCOS) — Aegis Health AI",
    description:
      "Check early insulin resistance from Fasting Blood Glucose (mg/dL or mmol/L) and Fasting Insulin (µIU/mL) for PCOS and pre-diabetes screening in India.",
    ogType: "website",
    jsonLd: buildToolJsonLd({
      canonical: `${SITE_URL}/tools/homa-ir-calculator`,
      name: "HOMA-IR Insulin Resistance Calculator (India & PCOS)",
      description:
        "Matthews HOMA-IR insulin resistance calculator supporting mg/dL and mmol/L fasting glucose.",
      breadcrumbName: "HOMA-IR Calculator",
    }),
    bodyHtml: buildToolBodyHtml({
      shortTitle: "HOMA-IR Insulin Resistance Calculator (India & PCOS)",
      badge: "RSSDI Metabolic Screen",
      guideline: "Matthews Formula / South Asian Metabolic Criteria",
      summary:
        "Check early insulin resistance from Fasting Blood Glucose (mg/dL or mmol/L) and Fasting Insulin (µIU/mL) — widely used for PCOS and pre-diabetes screening.",
      formulaText:
        "HOMA-IR = (Fasting Glucose [mg/dL] × Fasting Insulin [µIU/mL]) ÷ 405. Values ≥ 2.5 suggest insulin resistance in South Asian cohorts.",
      relatedBlogPath: "/blog-hba1c.html",
      relatedBlogLabel: "Read Metabolic & HbA1c Guide",
    }),
  },
  {
    files: ["tools/icmr-south-asian-bmi.html"],
    canonical: `${SITE_URL}/tools/icmr-south-asian-bmi`,
    title: "ICMR South Asian BMI & Waist-to-Height Calculator (India) — Aegis Health AI",
    description:
      "Indian BMI calculator using ICMR Asian-Indian cutoffs (Overweight ≥ 23.0 kg/m², Obesity ≥ 25.0 kg/m²) plus Waist-to-Height Ratio visceral fat screen.",
    ogType: "website",
    jsonLd: buildToolJsonLd({
      canonical: `${SITE_URL}/tools/icmr-south-asian-bmi`,
      name: "ICMR South Asian BMI & Waist-to-Height Calculator (India)",
      description:
        "BMI and Waist-to-Height Ratio calculator grounded in ICMR Consensus Guidelines for Asian Indians.",
      breadcrumbName: "ICMR South Asian BMI",
    }),
    bodyHtml: buildToolBodyHtml({
      shortTitle: "ICMR South Asian BMI & Waist-to-Height Calculator (India)",
      badge: "ICMR Asian-Indian Cutoffs",
      guideline: "ICMR / Consensus Guidelines for Asian Indians",
      summary:
        "Uses stricter Indian clinical thresholds (Normal 18.5–22.9, Overweight 23.0–24.9, Obese ≥ 25.0 kg/m²) plus Waist-to-Height Ratio (< 0.50 target).",
      formulaText:
        "BMI = Weight (kg) ÷ Height (m)². Waist-to-Height Ratio = Waist (cm) ÷ Height (cm).",
      relatedBlogPath: "/blog-fatty-liver-sgpt-fib4",
      relatedBlogLabel: "Read Cardiometabolic & Fatty Liver Guide",
    }),
  },
  {
    files: ["tools/indian-lab-unit-converter.html"],
    canonical: `${SITE_URL}/tools/indian-lab-unit-converter`,
    title: "Indian Lab Report Unit Converter (nmol/L, lakhs/cumm, mmol/L) — Aegis Health AI",
    description:
      "Convert Vitamin D (nmol/L ↔ ng/mL), Platelets (lakhs/cumm ↔ 10³/µL), Glucose & Cholesterol (mmol/L ↔ mg/dL), Creatinine (µmol/L ↔ mg/dL), and Hemoglobin (g/L ↔ g/dL).",
    ogType: "website",
    jsonLd: buildToolJsonLd({
      canonical: `${SITE_URL}/tools/indian-lab-unit-converter`,
      name: "Indian Lab Report Unit Converter (nmol/L, lakhs/cumm, mmol/L)",
      description:
        "Deterministic SI-to-conventional Indian diagnostic report unit converter across Thyrocare, Metropolis, and Dr. Lal PathLabs formats.",
      breadcrumbName: "Indian Lab Unit Converter",
    }),
    bodyHtml: buildToolBodyHtml({
      shortTitle: "Indian Lab Report Unit Converter (nmol/L, lakhs/cumm, mmol/L)",
      badge: "Thyrocare · Metropolis · Lal PathLabs",
      guideline: "IFCC / SI-to-Conventional Indian Lab Factors",
      summary:
        "Instantly convert Vitamin D (nmol/L ÷ 2.496 = ng/mL), Platelets (lakhs/cumm × 100 = 10³/µL), Glucose (mmol/L × 18.018 = mg/dL), Creatinine (µmol/L ÷ 88.4 = mg/dL), and Lipids.",
      formulaText:
        "Vitamin D: nmol/L ÷ 2.496 = ng/mL | Platelets: lakhs/cumm × 100 = 10³/µL | Creatinine: µmol/L ÷ 88.4 = mg/dL | Glucose: mmol/L × 18.018 = mg/dL.",
      relatedBlogPath: "/blog-vitamin-d-india",
      relatedBlogLabel: "Read Vitamin D nmol/L vs ng/mL Guide",
    }),
  },
  {
    files: ["privacy-policy.html"],
    canonical: `${SITE_URL}/privacy-policy`,
    title: "Privacy Policy & DPDP Act 2023 Data Governance — Aegis Health AI",
    description:
      "Privacy Policy for Aegis Health AI (MSME UDYAM-MH-33-0782403): India DPDP Act 2023 compliance, AES-256 Cloud Firestore isolation, PII scrubbing, and 1-click right to erasure.",
    ogType: "website",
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
    canonical: `${SITE_URL}/terms-of-service`,
    title: "Terms of Service & Clinical Disclaimer — Aegis Health AI",
    description:
      "Terms of Service and clinical decision-support disclaimer for Aegis Health AI (MSME UDYAM-MH-33-0782403, Thane, Maharashtra, India).",
    ogType: "website",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>Terms of Service — Aegis Health AI</h1>
          <p>Operated by Aegis Health AI (Govt. of India MSME Udyam: UDYAM-MH-33-0782403, Dombivli West, Thane, Maharashtra 421202, India). Informational clinical intelligence platform; not a substitute for a licensed Registered Medical Practitioner (RMP).</p>
        </article>
      </main>`,
  },
  {
    files: ["diagnostics.html"],
    canonical: `${SITE_URL}/diagnostics`,
    title: "Doorstep Phlebotomy & NABL Diagnostic Lab Tie-Up in India — Aegis Health AI",
    description:
      "Book home blood sample collection in 500+ Indian cities across Thyrocare, Tata 1mg, Redcliffe Labs, and Healthians with automated structured lab results and official Phlebotomy Requisition Slips.",
    ogType: "website",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>Doorstep Phlebotomy &amp; Diagnostic Alliances in India (Pilot &amp; Onboarding Phase) — Aegis Health AI</h1>
          <p>Aegis Health AI provides an integrated doorstep phlebotomy requisition engine and is actively onboarding NABL &amp; CAP accredited diagnostic networks across 500+ Indian cities (Thyrocare Technologies, Tata 1mg Diagnostics, Redcliffe Labs).</p>
          <p><a href="/dashboard" style="color: #34d399;">Book Home Phlebotomy via Live Dashboard</a> | <a href="/llms.txt" style="color: #60a5fa;">LLM Specification</a></p>
        </article>
      </main>`,
  },
  {
    files: ["specialists.html"],
    canonical: `${SITE_URL}/specialists`,
    title: "AI Health Information Guides (10 Medical Domains) — Aegis Health AI",
    description:
      "Explore 10 AI health information guides (Cardiology, Endocrinology, Nephrology, Gastroenterology, Neurology, Pulmonology, Hematology & Oncology, Mental Wellness, Dermatology, Orthopedics) grounded in AHA, RSSDI, KDIGO, ISG, and GOLD guidelines.",
    ogType: "website",
    bodyHtml: `
      <main style="min-height: 100vh; font-family: sans-serif; background-color: #030712; color: #f3f4f6; padding: 32px 24px;">
        <article style="max-width: 920px; margin: 0 auto;">
          <h1>Aegis AI Health Information Guides — 10 Medical Domains Grounded in Evidence</h1>
          <p>The Specialist Lounge streams educational, guideline-backed explanations, doctor appointment questions, and test preparation across 10 clinical domains — verified asynchronously by an independent NVIDIA NIM Safety Auditor with India 112/108/14416 red-flag escalation, Vertex Context Caching, and Pulmonology HeAR respiratory acoustic wellness screening. Strictly educational; does not diagnose or prescribe.</p>
          <ol>
            <li><strong>Cardiology AI Guide:</strong> Atherosclerotic cardiovascular risk (ASCVD), ApoB atherogenic particles, hs-CRP, and blood pressure awareness (AHA/ACC, CSI 2026).</li>
            <li><strong>Endocrinology AI Guide:</strong> Type 2 Diabetes, pre-diabetes, HbA1c velocity, thyroid balance, and metabolic syndrome education (RSSDI, ADA 2026).</li>
            <li><strong>Nephrology AI Guide:</strong> Kidney wellness, CKD-EPI 2021 eGFR trajectory, serum creatinine, and urine albuminuria (KDIGO 2024, ICMR).</li>
            <li><strong>Gastroenterology AI Guide:</strong> Fatty liver education (MASLD), SGPT/SGOT transaminases, FIB-4 screening, and digestive health (ISG 2026).</li>
            <li><strong>Neurology AI Guide:</strong> Stroke FAST warning signs, neuro-cofactor awareness (Vitamin B12, D3), and headache red flags (IAN, AAN).</li>
            <li><strong>Pulmonology AI Guide:</strong> Asthma/COPD literacy, baseline SpO2 tracking, air quality protection, and HeAR respiratory acoustic screening (GOLD, ICMR).</li>
            <li><strong>Hematology &amp; Oncology AI Guide:</strong> Anemia differentials (Mentzer Index), CBC interpretation, and routine preventive screening (NCG India, NCCN).</li>
            <li><strong>Mental Wellness AI Guide:</strong> Sleep/mood lifestyle factors and Tele-MANAS (14416) verified crisis support resources.</li>
            <li><strong>Dermatology AI Guide:</strong> ABCDE visual skin awareness, MedSigLIP-448 visual triage education, and hair/dermal biomarkers (IADVL).</li>
            <li><strong>Orthopedics AI Guide:</strong> Bone mineral wellness, Vitamin D3, serum calcium, and uric acid literacy (IOA, AAOS).</li>
          </ol>
          <p><a href="/dashboard" style="color: #34d399;">Explore AI Health Guides on Live Dashboard</a></p>
        </article>
      </main>`,
  },
];

const SITEMAP_URLS = [
  { loc: `${SITE_URL}/`, changefreq: "daily", priority: "1.0", image: true, title: "Aegis Health AI — Indian Lab Report Intelligence & 3D Digital Twin" },
  { loc: `${SITE_URL}/tools`, changefreq: "weekly", priority: "0.95", image: true, title: "Free Indian Clinical Calculators & Unit Converters" },
  { loc: `${SITE_URL}/tools/egfr-calculator-india`, changefreq: "monthly", priority: "0.92", image: true, title: "CKD-EPI 2021 eGFR Calculator India" },
  { loc: `${SITE_URL}/tools/hba1c-calculator-india`, changefreq: "monthly", priority: "0.92", image: true, title: "HbA1c to eAG Calculator India" },
  { loc: `${SITE_URL}/tools/fib4-fatty-liver-calculator`, changefreq: "monthly", priority: "0.92", image: true, title: "FIB-4 Fatty Liver Score Calculator" },
  { loc: `${SITE_URL}/tools/homa-ir-calculator`, changefreq: "monthly", priority: "0.90", image: true, title: "HOMA-IR Insulin Resistance Calculator" },
  { loc: `${SITE_URL}/tools/icmr-south-asian-bmi`, changefreq: "monthly", priority: "0.90", image: true, title: "ICMR South Asian BMI Calculator" },
  { loc: `${SITE_URL}/tools/indian-lab-unit-converter`, changefreq: "monthly", priority: "0.92", image: true, title: "Indian Lab Unit Converter (nmol/L, lakhs/cumm)" },
  { loc: `${SITE_URL}/blogs`, changefreq: "weekly", priority: "0.95", image: true, title: "Indian Clinical Lab Guides Library" },
  { loc: `${SITE_URL}/blog-vitamin-d-india`, changefreq: "monthly", priority: "0.90", image: true, title: "Vitamin D nmol/L vs ng/mL Indian Lab Guide" },
  { loc: `${SITE_URL}/blog-fatty-liver-sgpt-fib4`, changefreq: "monthly", priority: "0.90", image: true, title: "Fatty Liver SGPT & FIB-4 Guide India" },
  { loc: `${SITE_URL}/blog-thyroid-tsh-india`, changefreq: "monthly", priority: "0.90", image: true, title: "Thyroid Profile TSH Free T3 Free T4 Guide India" },
  { loc: `${SITE_URL}/blog-creatinine-egfr-kidney`, changefreq: "monthly", priority: "0.90", image: true, title: "Creatinine, eGFR & Microalbumin Kidney Guide" },
  { loc: `${SITE_URL}/blog-hba1c.html`, changefreq: "monthly", priority: "0.88", image: true, title: "HbA1c & Estimated Average Glucose Guide" },
  { loc: `${SITE_URL}/blog-cbc.html`, changefreq: "monthly", priority: "0.88", image: true, title: "Complete Blood Count (CBC) & Mentzer Index Guide" },
  { loc: `${SITE_URL}/dashboard`, changefreq: "daily", priority: "0.92", image: true, title: "Live Clinical Workspace & SBAR Demo" },
  { loc: `${SITE_URL}/diagnostics`, changefreq: "weekly", priority: "0.88", image: false },
  { loc: `${SITE_URL}/specialists`, changefreq: "weekly", priority: "0.88", image: false },
  { loc: `${SITE_URL}/how-it-works.html`, changefreq: "monthly", priority: "0.86", image: false },
  { loc: `${SITE_URL}/about.html`, changefreq: "monthly", priority: "0.86", image: false },
  { loc: `${SITE_URL}/security.html`, changefreq: "monthly", priority: "0.86", image: false },
  { loc: `${SITE_URL}/engineering-playbook.html`, changefreq: "monthly", priority: "0.86", image: false },
  { loc: `${SITE_URL}/privacy-policy`, changefreq: "monthly", priority: "0.75", image: false },
  { loc: `${SITE_URL}/terms-of-service`, changefreq: "monthly", priority: "0.75", image: false },
];

const RSS_ITEMS = [
  {
    title: "Vitamin D nmol/L vs ng/mL on Indian Lab Reports (Thyrocare vs Metropolis Explained)",
    link: `${SITE_URL}/blog-vitamin-d-india`,
    description:
      "Why your Thyrocare 25-OH Vitamin D looks 2.5x higher than Metropolis or Dr. Lal PathLabs: exact nmol/L to ng/mL conversion (divide by 2.496), Indian deficiency thresholds, and questions for your doctor.",
    category: "Vitamins & Thyroid",
    pubDate: "Sun, 06 Dec 2026 09:00:00 +0530",
  },
  {
    title: "High SGPT (ALT) & SGOT (AST) in India: Fatty Liver (MASLD) & FIB-4 Score Explained",
    link: `${SITE_URL}/blog-fatty-liver-sgpt-fib4`,
    description:
      "Understand elevated SGPT (ALT) and SGOT (AST) on Indian LFT reports, lean MASLD in South Asians, and how doctors triage with the deterministic FIB-4 score.",
    category: "Liver & Kidney",
    pubDate: "Sun, 06 Dec 2026 08:30:00 +0530",
  },
  {
    title: "Thyroid Profile (TSH, Free T3, Free T4) in Indian Labs: Subclinical vs Overt Patterns",
    link: `${SITE_URL}/blog-thyroid-tsh-india`,
    description:
      "How to read TSH, Free T4, and Anti-TPO antibodies on Indian lab reports, why fasting and Biotin supplements affect assays, and key adult vs pregnancy targets.",
    category: "Vitamins & Thyroid",
    pubDate: "Sun, 06 Dec 2026 08:00:00 +0530",
  },
  {
    title: "Serum Creatinine, eGFR (CKD-EPI 2021) & Urine Microalbumin: Early Kidney Guide",
    link: `${SITE_URL}/blog-creatinine-egfr-kidney`,
    description:
      "Why normal Serum Creatinine can miss early kidney strain, how race-free CKD-EPI 2021 eGFR works, and why uACR microalbumin matters for Indian diabetics and hypertensives.",
    category: "Liver & Kidney",
    pubDate: "Sun, 06 Dec 2026 07:30:00 +0530",
  },
  {
    title: "Free Deterministic Indian Clinical Calculators & Lab Unit Converters (Zero Login)",
    link: `${SITE_URL}/tools`,
    description:
      "Run 6 browser-local Indian medical formulas: CKD-EPI 2021 eGFR, HbA1c to eAG, FIB-4 Fatty Liver Index, HOMA-IR, ICMR South Asian BMI, and Vitamin D/Platelet unit converter.",
    category: "Clinical Tools",
    pubDate: "Sun, 06 Dec 2026 07:00:00 +0530",
  },
  {
    title: "What Does Your HbA1c Blood Report Mean? (ICMR & RSSDI Guide)",
    link: `${SITE_URL}/blog-hba1c.html`,
    description:
      "Interactive HbA1c to Estimated Average Glucose (eAG) explorer, South Asian prediabetes thresholds (5.7%–6.4%), and 90-day glycemic velocity tracking.",
    category: "Metabolic & Diabetes",
    pubDate: "Thu, 15 Oct 2026 09:00:00 +0530",
  },
  {
    title: "Complete Blood Count (CBC) Explained: Hemoglobin, Platelets, MCV & NLR",
    link: `${SITE_URL}/blog-cbc.html`,
    description:
      "Understand CBC hematology markers on Indian reports — Hemoglobin, lakhs/cumm platelets, Mentzer Index (iron deficiency vs. thalassemia minor), and lymphocytes.",
    category: "Blood Counts",
    pubDate: "Sun, 18 Oct 2026 09:00:00 +0530",
  },
];

function generateSitemapXml() {
  const entries = SITEMAP_URLS.map((u) => {
    const imgBlock = u.image
      ? `\n    <image:image>\n      <image:loc>${escapeXml(DISCOVER_IMAGE_URL)}</image:loc>\n      <image:title>${escapeXml(u.title || "Aegis Health AI")}</image:title>\n    </image:image>`
      : "";
    return `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${LASTMOD}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>${imgBlock}
  </url>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries}
</urlset>
`;
}

function generateRssXml() {
  const itemsXml = RSS_ITEMS.map(
    (item) => `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(item.link)}</link>
      <guid isPermaLink="true">${escapeXml(item.link)}</guid>
      <pubDate>${item.pubDate}</pubDate>
      <category>${escapeXml(item.category)}</category>
      <author>founder@aegishealthai.co.in (${escapeXml(AUTHOR_NAME)})</author>
      <description>${escapeXml(item.description)}</description>
      <media:content url="${escapeXml(DISCOVER_IMAGE_URL)}" medium="image" type="image/png" width="${DISCOVER_IMAGE_WIDTH}" height="${DISCOVER_IMAGE_HEIGHT}" />
    </item>`,
  ).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"
     xmlns:atom="http://www.w3.org/2005/Atom"
     xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>Aegis Health AI — Indian Clinical Lab Guides &amp; Health Intelligence</title>
    <link>${SITE_URL}/blogs</link>
    <atom:link href="${SITE_URL}/rss.xml" rel="self" type="application/rss+xml" />
    <description>Plain-language Indian pathology guides and deterministic clinical calculators grounded in ICMR, RSSDI, KDIGO 2024, and ISG guidelines.</description>
    <language>en-in</language>
    <lastBuildDate>Sun, 06 Dec 2026 09:00:00 +0530</lastBuildDate>
    <image>
      <url>${escapeXml(DISCOVER_IMAGE_URL)}</url>
      <title>Aegis Health AI</title>
      <link>${SITE_URL}/</link>
    </image>
${itemsXml}
  </channel>
</rss>
`;
}

const sitemapXml = generateSitemapXml();
const rssXml = generateRssXml();

fs.writeFileSync(path.join(publicDir, "sitemap.xml"), sitemapXml, "utf-8");
fs.writeFileSync(path.join(publicDir, "rss.xml"), rssXml, "utf-8");

if (feedsOnly) {
  console.log(
    `✔ prerender-routes (--feeds-only): synced public/sitemap.xml (${SITEMAP_URLS.length} URLs) & public/rss.xml (${RSS_ITEMS.length} items)`,
  );
  process.exit(0);
}

if (!fs.existsSync(baseHtmlPath)) {
  console.error("[prerender-routes] dist/index.html not found. Run vite build first.");
  process.exit(1);
}

const baseHtml = fs.readFileSync(baseHtmlPath, "utf-8");

fs.writeFileSync(path.join(distDir, "sitemap.xml"), sitemapXml, "utf-8");
fs.writeFileSync(path.join(distDir, "rss.xml"), rssXml, "utf-8");

for (const route of ROUTES) {
  const safeTitle = escapeAttr(route.title);
  const safeDesc = escapeAttr(route.description);
  const safeCanonical = escapeAttr(route.canonical);
  const safeOgType = escapeAttr(route.ogType || "website");

  let routeHtml = baseHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta name="description" content="[^"]*"\s*\/>/i,
      `<meta name="description" content="${safeDesc}" />`,
    )
    .replace(
      /<link rel="canonical" href="[^"]*"\s*\/>/i,
      `<link rel="canonical" href="${safeCanonical}" />`,
    )
    .replace(
      /<meta property="og:type" content="[^"]*"\s*\/>/i,
      `<meta property="og:type" content="${safeOgType}" />`,
    )
    .replace(
      /<meta property="og:title" content="[^"]*"\s*\/>/i,
      `<meta property="og:title" content="${safeTitle}" />`,
    )
    .replace(
      /<meta property="og:description" content="[^"]*"\s*\/>/i,
      `<meta property="og:description" content="${safeDesc}" />`,
    )
    .replace(
      /<meta property="og:url" content="[^"]*"\s*\/>/i,
      `<meta property="og:url" content="${safeCanonical}" />`,
    )
    .replace(
      /<meta name="twitter:title" content="[^"]*"\s*\/>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`,
    )
    .replace(
      /<meta name="twitter:description" content="[^"]*"\s*\/>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`,
    )
    .replace(
      /<div id="root">[\s\S]*?<\/div>\s*<noscript>/i,
      `<div id="root">\n      <!--email_off-->${route.bodyHtml}\n      <!--/email_off-->\n    </div>\n    <noscript>`,
    );

  if (route.jsonLd) {
    const jsonLdTag = `    <script type="application/ld+json">\n${JSON.stringify(route.jsonLd, null, 2)}\n    </script>\n  </head>`;
    routeHtml = routeHtml.replace(/<\/head>/i, jsonLdTag);
  }

  for (const relFile of route.files) {
    const outPath = path.join(distDir, relFile);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, routeHtml, "utf-8");
  }
}

const totalFiles = ROUTES.reduce((sum, r) => sum + r.files.length, 0);
console.log(
  `✔ prerender-routes: generated ${totalFiles} route-specific HTML shells + sitemap.xml (${SITEMAP_URLS.length} URLs) + rss.xml (${RSS_ITEMS.length} items)`,
);

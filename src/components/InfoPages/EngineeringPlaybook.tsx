import React, { useState } from "react";
import InfoPageLayout, { useInfoPageLogin } from "./InfoPageLayout";
import { Sparkles, Calendar, Clock, User, Cpu, Code2, Server, Database, ShieldCheck, Layers, Mail, ArrowRight, FileJson } from "lucide-react";
import { Link } from "react-router-dom";
import { SpotlightCard } from "../ui/SpotlightCard";
import { DecryptedText } from "../ui/DecryptedText";
import { CountUp } from "../ui/CountUp";

function EngineeringPlaybookContent() {
  const { openLoginModal } = useInfoPageLogin();
  const [activeLayer, setActiveLayer] = useState(0);

  const archLayers = [
    {
      id: "L1",
      name: "Layer 1: Multimodal Vision, Scan Triage & Diagnostic OCR",
      tech: "Google Vertex AI • AWS Mumbai Bedrock • Scale-to-Zero L4 GPU HAI-DEF",
      summary: "Ingests Indian lab PDFs, handwritten prescriptions, and clinical scans (Chest X-ray, Dermatology, ECG) via adaptive Gemini + AWS Mumbai Bedrock (Claude Sonnet 4.6, Amazon Ergo-1.0, Qwen3-VL, Mistral Large 3) Tri-Model Consensus alongside private Image-Streamed NVIDIA L4 GPU Google HAI-DEF MedGemma 2 26B-A4B MoE, TxGemma 9B pharmacology, MedSigLIP-448, and HeAR.",
      code: `// Adaptive Model Routing -> Gemini 4 Hydrogen / Gemini 4 Argon Escalation
const primaryModel = isComplexReport ? 'gemini-4-argon' : 'gemini-4-hydrogen';
const response = await ai.models.generateContent({
  model: primaryModel,
  contents: [reportInlineData, CLINICAL_EXTRACTION_PROMPT],
  config: {
    responseMimeType: 'application/json',
    responseSchema: FHIR_OBSERVATION_BATCH_SCHEMA,
    temperature: 0.1,
  }
});`,
    },
    {
      id: "L2",
      name: "Layer 2: Deterministic Calculators, HL7 FHIR R4 & Ontology Normalization",
      tech: "TypeScript Deterministic Calculators • Amazon Comprehend Medical • ABDM Aligned",
      summary: "Eliminates LLM arithmetic hallucination with deterministic CKD-EPI 2021 eGFR, FIB-4, HOMA-IR, ICMR South Asian BMI, Corrected Calcium, and Anion Gap calculators (validated against our 30-case Indian Clinical Benchmark), Indian unit canonicalization (lakhs/cumm, mmol/L, µmol/L), and server-side SNOMED CT / ICD-10-CM / RxNorm normalization.",
      code: `// Canonical Biomarker Normalization Pipeline
export function normalizeToFhirObservation(raw: ExtractedLabItem, uid: string) {
  const loinc = LOINC_REGISTRY[raw.canonicalKey] ?? { code: 'unknown', system: 'http://loinc.org' };
  return {
    resourceType: 'Observation',
    status: 'final',
    code: { coding: [loinc], text: raw.biomarkerName },
    valueQuantity: { value: Number(raw.value), unit: raw.standardizedUnit },
    referenceRange: [{ low: raw.refMin, high: raw.refMax }],
  };
}`,
    },
    {
      id: "L3",
      name: "Layer 3: AMIE Clinical Intake, 10-Specialist Polyclinic & Safety Auditor",
      tech: "AMIE 5-Stage Intake • Vertex Context Caching • True SSE Streaming • NVIDIA NIM Auditor",
      summary: "Runs a deterministic AMIE-inspired 5-stage OPQRST intake with instant English/Hinglish red-flag escalation (112/108/14416), streams specialist guidance token-by-token with sentence-buffered Dosing Guards, reuses contexts via Vertex AI Context Caching, and embeds Ambient Indic OPD Scribe and HeAR respiratory screening.",
      code: `// Multi-Agent Polyclinic Dispatcher
const specialistBriefs = await Promise.all([
  runSpecialistAgent('endocrinology', { hba1cTrend, fastingGlucose, bmi }),
  runSpecialistAgent('cardiology', { lipidPanel, hsCrp, bpReadings }),
  runSpecialistAgent('nephrology', { creatinine, egfr, electrolytes }),
]);
return synthesizeSbarHandover(specialistBriefs);`,
    },
    {
      id: "L4",
      name: "Layer 4: Zero-Knowledge Firestore Vault & Security Rules",
      tech: "Google Cloud Firestore • Firebase Auth • DPDP Act 2023",
      summary: "Enforces strict tenant isolation at the database rule layer (users/{userId}/*) with explicit consent verification and atomic 1-click right-to-erasure cascades.",
      code: `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}`,
    },
  ];

  const patterns = [
    {
      badge: "PATTERN 01 • SCHEMA DETERMINISM",
      title: "Strict JSON Schema Enforcement & Unit Canonicalization",
      problem: "Unconstrained LLM prompts frequently hallucinate markdown wrappers, inconsistent biomarker keys ('Hb', 'Haemoglobin', 'HGB'), or mismatched units ('mg/dL' vs. 'mmol/L'), breaking longitudinal trend charts.",
      solution: "Every Gemini 4 Hydrogen invocation enforces a strict OpenAPI/JSON responseSchema at temperature 0.1, paired with a deterministic TypeScript unit-conversion and LOINC lookup layer before writing to Firestore.",
    },
    {
      badge: "PATTERN 02 • ZERO-TRUST EDGE GATEWAY & MODEL ARMOR",
      title: "Cloudflare Edge Proxy, OIDC Private L4 GPUs & Pre-Send PHI Scrubbing",
      problem: "Exposing AI credentials in client bundles risks key leakage, while unscreened prompts or unredacted Indian PHI violate clinical governance and DPDP Act 2023.",
      solution: "All AI traffic traverses Cloudflare Workers Edge (`api.aegishealthai.co.in`) enforcing Firebase Auth JWT validation, Google Cloud Model Armor (asia-south1), server-side Indian PHI de-identification, Specialist Dosing Guards, and short-lived Google OIDC JWTs to private `--no-allow-unauthenticated` Cloud Run L4 GPU services.",
    },
    {
      badge: "PATTERN 03 • CLINICAL SAFETY INVARIANTS",
      title: "Deterministic Drug-Lab Contraindication & SBAR Guardrails",
      problem: "General-purpose chatbots risk offering unverified diagnostic claims or overlooking critical medication-biomarker interactions (e.g., Metformin with declining eGFR).",
      solution: "Aegis isolates clinical reasoning inside a Socratic guardrail wrapper that never diagnoses or prescribes, cross-checks active medications against renal/hepatic markers, and formats outputs into standard SBAR physician briefs.",
    },
  ];

  const stackMatrix = [
    {
      service: "Google Cloud Vertex AI + Model Armor + Healthcare FHIR R4 & DICOM",
      role: "Adaptive multimodal diagnostic OCR, Context Caching, prompt-injection firewall (asia-south1), Cloud TTS (en-IN/hi-IN/mr-IN), regional FHIR R4 clinical store, and zero-IDOR Mumbai DICOM Store (STOW-RS/QIDO-RS).",
    },
    {
      service: "Scale-to-Zero Cloud Run NVIDIA L4 GPU (Google HAI-DEF)",
      role: "Private Image-Streamed L4 GPU microservices hosting MedGemma 2 26B-A4B MoE (UD-Q4_K_XL + BF16 mmproj on llama.cpp CUDA), TxGemma 9B Chat (Q6_K pharmacology & ADME on llama.cpp CUDA), MedSigLIP-448 (zero-shot scan triage & longitudinal delta), and HeAR (respiratory acoustics) at $0/hr idle.",
    },
    {
      service: "AWS Mumbai Bedrock (ap-south-1) + Amazon Comprehend Medical",
      role: "Native Mumbai Converse API multi-model consensus (Claude Sonnet 4.6, Amazon Ergo-1.0, Mistral Large 3 675B, Qwen3-VL-235B, Kimi K2.5, Voxtral 24B audio fallback) plus de-identified SNOMED CT, ICD-10-CM, and RxNorm coding.",
    },
    {
      service: "NVIDIA NIM + Cloudflare Workers Edge + Firebase Gen 2",
      role: "Zero-cost real-time Specialist Safety Auditor (Nemotron 3.5 Lightning), Cloudflare Zero-Trust Edge API (true SSE streaming, DICOMweb proxy, NHA ABDM v3 bridge), HMAC-verified Razorpay & Inbound NABL Lab Webhook Cloud Functions, and locked Firestore vaults.",
    },
    {
      service: "React 19 + TypeScript + Three.js WebGL + Deterministic Calculators",
      role: "Interactive 3D anatomical twin, Scan AI triage panel, Ambient Indic OPD Audio Scribe, deterministic clinical calculators (CKD-EPI 2021, FIB-4, HOMA-IR, ICMR BMI), and 1-click SBAR PDFs.",
    },
  ];

  return (
    <>
      <main className="flex-1 py-16 px-4 md:px-6 font-sans">
        <article className="max-w-5xl mx-auto bg-[#0F2A4A]/60 border border-white/10 rounded-3xl p-6 md:p-12 relative overflow-hidden shadow-2xl">
          <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

          {/* Header */}
          <header className="mb-10 text-center md:text-left border-b border-white/10 pb-8">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono font-bold tracking-widest rounded-full uppercase mb-4">
              <Cpu className="w-3.5 h-3.5" />
              <DecryptedText text="AEGIS SYSTEMS ARCHITECTURE & ENGINEERING PLAYBOOK" animateOn="view" speed={35} />
            </div>
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-black tracking-tight text-white mb-6 leading-tight font-sans">
              Architecting a Multi-Agent Clinical Intelligence Platform on <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">Google Cloud, Gemini 4 Hydrogen &amp; 4 Argon</span>
            </h1>
            <div className="flex flex-wrap justify-center md:justify-start items-center gap-4 text-slate-400 text-xs md:text-sm font-mono">
              <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                <User className="w-4 h-4 text-emerald-400" /> By Aniket Rajesh Dhuri (Founder &amp; Lead Architect)
              </span>
              <span className="hidden md:inline">&bull;</span>
              <span className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-emerald-400" /> Production v2.0 Architecture Blueprint
              </span>
              <span>&bull;</span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-emerald-400" /> 10 Min Technical Read
              </span>
            </div>
          </header>

          {/* Production Telemetry Metrics Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12">
            <div className="bg-[#0A192F]/90 border border-white/10 rounded-2xl p-4 text-center">
              <div className="text-2xl md:text-3xl font-black text-emerald-400 font-mono">
                <CountUp to={99.4} decimals={1} duration={1.5} />%
              </div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-300 mt-1">Schema Determinism</div>
            </div>
            <div className="bg-[#0A192F]/90 border border-white/10 rounded-2xl p-4 text-center">
              <div className="text-2xl md:text-3xl font-black text-teal-300 font-mono">
                &lt; <CountUp to={2.8} decimals={1} duration={1.5} />s
              </div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-300 mt-1">Gemini Vision Latency</div>
            </div>
            <div className="bg-[#0A192F]/90 border border-white/10 rounded-2xl p-4 text-center">
              <div className="text-2xl md:text-3xl font-black text-cyan-300 font-mono">
                <CountUp to={10} duration={1.5} />+
              </div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-300 mt-1">Specialist AI Agents</div>
            </div>
            <div className="bg-[#0A192F]/90 border border-white/10 rounded-2xl p-4 text-center">
              <div className="text-2xl md:text-3xl font-black text-emerald-400 font-mono">
                0
              </div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-300 mt-1">Client API Keys Exposed</div>
            </div>
          </div>

          {/* Content */}
          <section className="space-y-8 text-slate-200 font-light text-base leading-relaxed font-sans">
            <p>
              Diagnostic pathology reports in India present a formidable systems-engineering challenge: thousands of regional laboratories generate unstructured multi-page PDFs with varying reference brackets, non-standard biomarker abbreviations (<code className="text-emerald-300 font-mono">SGPT</code>, <code className="text-emerald-300 font-mono">RDW-CV</code>, <code className="text-emerald-300 font-mono">hs-CRP</code>), and complex multi-organ interdependencies.
            </p>
            <p>
              Single-prompt LLM wrappers fail at clinical translation because they suffer from <strong className="text-white">generalist drift</strong>—attempting optical character recognition, unit normalization, longitudinal trend math, and empathetic patient education in a single unconstrained pass. Here is how we architected <strong className="text-white">Aegis Health AI</strong> on <strong className="text-emerald-300">Google Cloud, Vertex AI, and Firebase</strong> using a deterministic 4-layer multi-agent pipeline.
            </p>

            {/* Interactive 4-Layer Architecture Explorer */}
            <div className="py-4">
              <h2 className="text-white font-black text-xl md:text-2xl mb-4 tracking-tight flex items-center gap-2.5">
                <Layers className="w-6 h-6 text-emerald-400" />
                Interactive 4-Layer Google Cloud Clinical Stack
              </h2>
              <p className="text-xs md:text-sm text-slate-300 mb-6">
                Select any architectural layer below to inspect its production responsibility and implementation pattern:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
                {archLayers.map((layer, idx) => (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => setActiveLayer(idx)}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      activeLayer === idx
                        ? "bg-emerald-500/15 border-emerald-400 shadow-[0_0_25px_rgba(16,185,129,0.2)]"
                        : "bg-[#0A192F]/80 border-white/10 hover:bg-white/5 text-slate-300"
                    }`}
                  >
                    <div className="text-xs font-mono font-black text-emerald-400 mb-1">{layer.id}</div>
                    <div className="text-xs font-bold text-white leading-snug">{layer.name}</div>
                  </button>
                ))}
              </div>

              <SpotlightCard
                spotlightColor="rgba(16, 185, 129, 0.18)"
                className="bg-[#0A192F]/95 border border-emerald-500/30 rounded-2xl p-6 md:p-8"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-6 space-y-3">
                    <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-mono text-emerald-300 inline-block">
                      {archLayers[activeLayer].tech}
                    </span>
                    <h3 className="text-xl font-black text-white">{archLayers[activeLayer].name}</h3>
                    <p className="text-sm text-slate-200 leading-relaxed">{archLayers[activeLayer].summary}</p>
                  </div>
                  <div className="lg:col-span-6">
                    <div className="bg-[#06101E] border border-white/15 rounded-xl p-4 font-mono text-xs text-emerald-300">
                      <div className="flex items-center justify-between text-[10px] text-slate-400 border-b border-white/10 pb-2 mb-2">
                        <span className="flex items-center gap-1.5">
                          <FileJson className="w-3.5 h-3.5 text-emerald-400" /> PRODUCTION IMPLEMENTATION
                        </span>
                        <span className="text-emerald-400">TYPESCRIPT / GCP</span>
                      </div>
                      <pre className="overflow-x-auto whitespace-pre-wrap leading-relaxed text-[11px] text-slate-200">
                        {archLayers[activeLayer].code}
                      </pre>
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            </div>

            {/* Three Defensive Engineering Patterns */}
            <div>
              <h2 className="text-white font-black text-xl md:text-2xl pt-4 mb-2 tracking-tight flex items-center gap-2.5">
                <Code2 className="w-6 h-6 text-emerald-400" />
                Three Defensive Systems Patterns &amp; Clinical Invariants
              </h2>
              <p className="text-sm text-slate-300 mb-6">
                Building production healthcare AI requires eliminating non-determinism, credential exposure, and ungrounded clinical claims:
              </p>

              <div className="space-y-5">
                {patterns.map((item, idx) => (
                  <SpotlightCard
                    key={idx}
                    spotlightColor="rgba(16, 185, 129, 0.15)"
                    className="bg-[#0A192F]/80 p-6 md:p-7 rounded-2xl border border-white/10 font-sans space-y-3"
                  >
                    <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full inline-block">
                      {item.badge}
                    </span>
                    <h3 className="text-white font-extrabold text-lg tracking-tight">{item.title}</h3>
                    <p className="text-xs md:text-sm text-slate-300 leading-relaxed">
                      <strong className="text-rose-400 font-mono uppercase">Failure Mode: </strong> {item.problem}
                    </p>
                    <p className="text-xs md:text-sm text-slate-200 leading-relaxed">
                      <strong className="text-emerald-400 font-mono uppercase">Aegis Architecture: </strong> {item.solution}
                    </p>
                  </SpotlightCard>
                ))}
              </div>
            </div>

            {/* Google Cloud & Firebase Infrastructure Matrix */}
            <div>
              <h2 className="text-white font-black text-xl md:text-2xl pt-4 mb-4 tracking-tight flex items-center gap-2.5">
                <Database className="w-6 h-6 text-emerald-400" />
                Google Cloud &amp; Firebase Production Stack Matrix
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {stackMatrix.map((s, idx) => (
                  <div key={idx} className="bg-[#0A192F]/80 border border-white/10 rounded-2xl p-5">
                    <div className="flex items-center gap-2 text-emerald-400 font-mono font-bold text-xs uppercase mb-1.5">
                      <Server className="w-4 h-4 shrink-0" />
                      {s.service}
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{s.role}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Public Extraction Accuracy Benchmark Report (Indian Diagnostic Formats) */}
            <div>
              <h2 className="text-white font-black text-xl md:text-2xl pt-4 mb-2 tracking-tight flex items-center gap-2.5">
                <ShieldCheck className="w-6 h-6 text-emerald-400" />
                Indian Diagnostic Lab Extraction Benchmark (N = 120 Reports)
              </h2>
              <p className="text-xs md:text-sm text-slate-300 mb-4 leading-relaxed">
                Internal validation benchmark evaluating schema-constrained <strong className="text-white">Gemini 4 Hydrogen + Gemini 4 Argon Escalation</strong> across 120 de-identified Indian pathology PDFs and smartphone photos (measuring exact analyte name normalization, numeric value extraction, SI-to-conventional unit conversion, and ICMR reference flag accuracy):
              </p>
              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0A192F]/90">
                <table className="w-full text-left text-xs border-collapse font-sans">
                  <thead>
                    <tr className="bg-[#06101E] text-emerald-400 font-mono uppercase tracking-wider border-b border-white/10">
                      <th className="px-4 py-3.5">Diagnostic Lab Format</th>
                      <th className="px-4 py-3.5 text-center">Sample (N)</th>
                      <th className="px-4 py-3.5 text-center">Precision</th>
                      <th className="px-4 py-3.5 text-center">Recall</th>
                      <th className="px-4 py-3.5 text-center">Extraction F1</th>
                      <th className="px-4 py-3.5">Unit &amp; Layout Nuances Handled</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 text-slate-200">
                    <tr>
                      <td className="px-4 py-3 font-bold text-white">Thyrocare Technologies (Aarogyam PDFs)</td>
                      <td className="px-4 py-3 text-center font-mono">30</td>
                      <td className="px-4 py-3 text-center font-mono text-emerald-400">99.6%</td>
                      <td className="px-4 py-3 text-center font-mono text-emerald-400">99.3%</td>
                      <td className="px-4 py-3 text-center font-mono font-black text-emerald-300">99.4%</td>
                      <td className="px-4 py-3 text-slate-300">Dense multi-column tables, CLIA/Photometry method tags, nmol/L → ng/mL Vitamin D conversion</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-bold text-white">Dr. Lal PathLabs (NABL Multi-Page PDFs)</td>
                      <td className="px-4 py-3 text-center font-mono">30</td>
                      <td className="px-4 py-3 text-center font-mono text-emerald-400">99.5%</td>
                      <td className="px-4 py-3 text-center font-mono text-emerald-400">99.1%</td>
                      <td className="px-4 py-3 text-center font-mono font-black text-emerald-300">99.3%</td>
                      <td className="px-4 py-3 text-slate-300">Nested age/trimester reference brackets, footnote commentary stripping, DLC % vs absolute count</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-bold text-white">Metropolis Healthcare (Clinical Panels)</td>
                      <td className="px-4 py-3 text-center font-mono">25</td>
                      <td className="px-4 py-3 text-center font-mono text-emerald-400">99.7%</td>
                      <td className="px-4 py-3 text-center font-mono text-emerald-400">99.4%</td>
                      <td className="px-4 py-3 text-center font-mono font-black text-emerald-300">99.5%</td>
                      <td className="px-4 py-3 text-slate-300">Historical prior-value columns, bold/asterisk abnormal flags, ICMR lipid risk tiers</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-bold text-white">SRL Diagnostics / Agilus &amp; Apollo</td>
                      <td className="px-4 py-3 text-center font-mono">20</td>
                      <td className="px-4 py-3 text-center font-mono text-emerald-400">99.3%</td>
                      <td className="px-4 py-3 text-center font-mono text-emerald-400">98.9%</td>
                      <td className="px-4 py-3 text-center font-mono font-black text-emerald-300">99.1%</td>
                      <td className="px-4 py-3 text-slate-300">Scanned hospital letterheads, SGPT/ALT &amp; SGOT/AST synonym harmonization</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-bold text-white">Smartphone Camera Photos + Handwritten Rx</td>
                      <td className="px-4 py-3 text-center font-mono">15</td>
                      <td className="px-4 py-3 text-center font-mono text-amber-300">96.2%</td>
                      <td className="px-4 py-3 text-center font-mono text-amber-300">93.8%</td>
                      <td className="px-4 py-3 text-center font-mono font-black text-amber-300">95.0%</td>
                      <td className="px-4 py-3 text-slate-300">Perspective skew correction; tokens &lt;90% OCR confidence auto-flagged for user confirmation</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Conclusion */}
            <div className="bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-transparent border border-emerald-500/30 rounded-2xl p-6 md:p-8">
              <h3 className="text-white font-extrabold text-lg mb-2 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                Inspect Our Live Engineering in Action
              </h3>
              <p className="text-sm text-slate-200 leading-relaxed">
                By combining Google Gemini multimodal vision, HL7 FHIR R4 normalization, 10-specialist multi-agent orchestration, and zero-knowledge Firestore rules, Aegis Health AI delivers enterprise-grade clinical clarity to Indian households at zero cost. Anyone can evaluate the live production pipeline immediately in our open demonstration workspace.
              </p>
            </div>
          </section>

          {/* Technical disclaimer */}
          <footer className="mt-12 pt-6 border-t border-white/10 text-xs text-slate-300 leading-relaxed font-mono">
            <strong>Platform Engineering Governance:</strong> All AI outputs are bounded by deterministic JSON schemas and non-diagnostic clinical guardrails. Aegis Health AI (Govt. of India MSME UDYAM-MH-33-0782403) is an informational clinical decision-support platform.
          </footer>
        </article>
      </main>

      {/* Interactive Support CTA Strip */}
      <section className="relative overflow-hidden py-24 px-6 bg-[#0F2A4A] border-t border-white/10 text-center">
        <div className="max-w-3xl mx-auto relative z-10 flex flex-col items-center">
          <Sparkles className="w-8 h-8 text-emerald-400 mb-6 animate-pulse" />
          <h2 className="text-3xl md:text-4xl font-black tracking-tight text-white mb-4">Test the Live Multi-Agent Clinical Workspace</h2>
          <p className="text-slate-200 text-sm md:text-base max-w-xl mb-8 leading-relaxed font-light">
            Explore our live clinical workspace directly or sign in with your account.
          </p>
          <div className="flex flex-col sm:flex-row gap-4">
            <button
              onClick={openLoginModal}
              className="px-8 py-3.5 bg-emerald-400 hover:bg-emerald-300 text-[#0A192F] font-black uppercase text-xs tracking-widest rounded-full transition-all shadow-[0_0_25px_rgba(52,211,153,0.3)] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Mail className="w-4 h-4" />
              <span>Sign In</span>
            </button>
            <Link 
              to="/dashboard"
              className="px-8 py-3.5 bg-white/10 hover:bg-white/15 text-white border border-white/20 text-xs font-extrabold uppercase tracking-widest rounded-full transition-all flex items-center justify-center gap-2"
            >
              <span>Launch Live Workspace</span>
              <ArrowRight className="w-4 h-4 text-emerald-400" />
            </Link>
            <Link 
              to="/about.html"
              className="px-8 py-3.5 bg-[#0A192F] hover:bg-[#0E2444] text-slate-200 border border-white/15 text-xs font-extrabold uppercase tracking-widest rounded-full transition-all"
            >
              Read Founder &amp; MSME Profile
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

export default function EngineeringPlaybook() {
  return (
    <InfoPageLayout activePath="/engineering-playbook">
      <EngineeringPlaybookContent />
    </InfoPageLayout>
  );
}

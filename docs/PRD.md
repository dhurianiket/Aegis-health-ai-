# Product Requirements Document (PRD) — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`UX_FLOWS.md`](UX_FLOWS.md) · [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) · [`ROADMAP.md`](ROADMAP.md)

---

## 1. Product Overview

- **Product Name:** Aegis Health AI (`aegishealthai.co.in`)
- **One-Line Description:** Your health intelligence, decoded — a personal clinical-grade health intelligence PWA that turns fragmented lab reports, prescriptions, and wearable telemetry into structured longitudinal insights, interactive 3D organ risk maps, and safety-guarded AI guidance.
- **Product Type:** Consumer & Family Clinical Health Intelligence SaaS / Progressive Web App (PWA)
- **Primary Platform:** Web (Mobile-first responsive PWA on iOS Safari, Android Chrome, and Desktop browsers)
- **Regulatory & Geographic Focus:** India-first clinical context (ICMR, RSSDI, CSI, IHCI, NCG, Tele-MANAS, ABDM readiness, DPDP Act 2023 paediatric consent & erasure, India Telemedicine Practice Guidelines 2020 cl. 5.4, emergency numbers `112` / `108`) with international reference guidelines (ACC/AHA, ADA, KDIGO, ESC, GOLD, NCCN).

---

## 2. Problem

### What problem are we solving?
Patients and caregivers receive lab reports, prescriptions, discharge summaries, and wearable readings as fragmented, jargon-heavy PDFs and images across different laboratories and clinics. They cannot easily see longitudinal biomarker trajectories, detect dangerous drug–drug or drug–lab interactions, or prepare structured summaries for short doctor appointments.

### Why does this problem matter?
- Subtle multi-month drifts (e.g., rising HbA1c, declining eGFR, worsening LDL/triglycerides) go unnoticed when lab reports are read in isolation.
- Unsafe medication combinations (e.g., ACEi/ARB + elevated potassium, Metformin + low eGFR, NSAIDs + anticoagulants) and Indian dietary interactions carry preventable clinical risk.
- Caregivers managing parents and children juggle multiple people's records without fail-closed profile separation.

### How are users solving this today?
WhatsApp folders, phone photo galleries, unorganized Google Drive PDFs, ad-hoc web searches, and ungrounded general-purpose chatbots that lack longitudinal patient context, medication safety engines, and clinical triage guardrails.

---

## 3. Goals

### Primary Goal
Enable individuals and families to ingest medical records in seconds, understand longitudinal organ and biomarker health in plain language (EN / HI / MR / Hinglish), detect medication/lab safety hazards deterministically, and walk into physician appointments with structured SBAR and OPD handoffs.

### Secondary Goals
- Deliver zero-friction interactive onboarding via a pre-loaded Guest Demonstration Mode (`/demo` and `/dashboard` for signed-out visitors) with synthetic adult and paediatric profiles.
- Maintain strict clinical AI safety: Aegis is an **AI Health Information Guide**, never a diagnosing or prescribing doctor, backed by 8 layers of pre-LLM and post-LLM safety controls.
- Enforce uncompromising privacy: per-user Firestore isolation, fail-closed multi-profile separation, zero client-side secrets, and DPDP Act 2023 minor consent protections.

---

## 4. Target Users

### Persona 1 — Proactive Patient (Primary)
- **Description:** Urban adult (25–55) managing annual preventive panels or chronic metabolic/cardiovascular conditions (diabetes, dyslipidemia, thyroid, hypertension).
- **Needs:** Plain-English/Hindi/Marathi lab decoding, 30/60/90-day biomarker trend forecasting, interactive organ visualization, and concise SBAR summaries before OPD visits.
- **Pain Points:** Unreadable multi-column lab PDFs, forgetting prior test baselines, and anxiety from alarming uncontextualized web searches.

### Persona 2 — Family Caregiver
- **Description:** Adult child or parent coordinating reports, medications, and doctor visits for elderly parents and minor children (`< 18` years).
- **Needs:** Multi-profile workspace (`FamilyHub`) with strict zero cross-profile leakage, verified guardian consent for minors, medication interaction checks, and shareable doctor summaries.
- **Pain Points:** Mixing up family members' prescriptions and lab PDFs, tracking multi-drug interactions across specialists.

### Persona 3 — Reviewing Clinician (Secondary / Recipient)
- **Description:** Primary care physician or specialist receiving a patient's SBAR handover, OPD consultation card, or FHIR R4 export.
- **Needs:** Concise 3-tier SBAR summary (Situation, Background, Assessment, Recommendation), verified source citations, LOINC/SNOMED-coded longitudinal values, and zero fabricated clinical claims.

---

## 5. User Stories

- As a **visitor**, I want to explore the 3D Body Atlas and Guest Demo Dashboard before signing up so that I understand Aegis's value immediately.
- As a **patient**, I want to upload or photograph a lab PDF/prescription so that my biomarkers and medications are extracted and verified automatically.
- As a **patient**, I want to inspect my interactive 3D Digital Twin and 6-organ health scores so that I can see which organ systems need attention.
- As a **patient**, I want to consult 10 specialized AI Health Information Guides (with curated ICMR/ACC/ADA/KDIGO citations) and Aura AI Coach so that I can ask contextual questions grounded in my records.
- As a **patient on multiple prescriptions**, I want a deterministic drug–drug, drug–lab, and Indian food–drug interaction matrix so that I can flag contraindications to my doctor.
- As a **caregiver**, I want separate family profiles (with DPDP guardian consent for minors) so that each family member's labs, meds, and chats remain completely isolated.
- As a **patient preparing for an appointment**, I want to export a 3-tier SBAR handover, OPD Consultation PDF, Phlebotomy Requisition PDF, or HL7 FHIR R4 bundle so that my doctor has clean structured data.
- As a **user**, I want offline access to my previously synced health timeline and instant `Cmd+K` / `Ctrl+K` clinical protocol search.

---

## 6. Core Features (Verified Against Live Codebase)

### Feature 1 — Multimodal Medical Report Ingestion & Quorum Extraction
- **Purpose:** Upload PDFs or capture/compress photos (`> 4 MB` client canvas compression) of lab reports, prescriptions, and clinical notes; extract structured biomarkers and medications using Zod-validated Gemini 4 schemas (`UnifiedExtractionResultSchema`), with optional 2-of-3 quorum verification (`consensusExtractionService.ts`: Gemini + NVIDIA NIM + AWS Bedrock).
- **Inputs:** PDF, JPEG, PNG, WebP, HEIC, HEIF (`<= 4 MB` client post-compression cap; `< 25 MiB` in `storage.rules`; SVG forbidden).
- **Outputs:** Normalized `MedicalDocument` record in `users/{uid}/documents`, extracted biomarkers/medications, and Firebase Storage blob in `users/{uid}/documents/{stableId}_{sanitizedFileName}` (`UploadCenter.tsx:862`).
- **Acceptance Criteria:**
  - Rejects SVG and oversized files both client-side and in `storage.rules`.
  - Acquires client reCAPTCHA (`upload`) and Cloudflare Turnstile (`ai_generate`, verified server-side at the Edge Worker) tokens and sanitizes all extracted display text. *(Wiring `verifyRecaptcha` Cloud Function into `UploadCenter.tsx` is tracked in `ROADMAP.md`.)*
  - Updates `useClinicalContext` in real time via Firestore `onSnapshot`.
- **Edge Cases:** Blurry handwritten notes, multi-page lab PDFs, missing reference ranges, duplicate uploads, offline network interruption.

### Feature 2 — Interactive 3D Digital Twin & 6-Organ Health Engine
- **Purpose:** Render real-time Three.js WebGL Male and Female NIH HRA v3 anatomical models (`public/models/nih-human-anatomy-{male|female}.v3.glb` + `.v3.raw.glb` fallback) mapped to 10 organ meshes and 6 deterministic organ scores (`organHealthService.ts`).
- **Acceptance Criteria:**
  - Renders live 3D anatomy on all WebGL devices (including iPhone/iOS Safari with WASM-blocked `.v3.raw.glb` fallback).
  - Auto-pauses `requestAnimationFrame` offscreen/hidden (`IntersectionObserver` + `visibilitychange`).
  - Highlights warning/critical organs with semantic emissive alerts and supports `coronal-slice` 2D toggle inside Dashboard.

### Feature 3 — 10-Specialist AI Lounge & Aura AI Coach
- **Purpose:** Contextual, RAG-grounded conversational guidance across 10 `(AI)` Specialist Health Information Guides (`Cardiologist`, `Endocrinologist`, `Neurologist`, `Gastroenterologist`, `Pulmonologist`, `Nephrologist`, `Psychiatrist`, `Dermatologist`, `Orthopedist`, `Oncologist`) plus the floating Aura AI Coach.
- **Acceptance Criteria:**
  - Enforces 8-layer clinical safety: Pre-LLM EN/HI/Hinglish emergency triage (`112`/`108`), PII pseudonymisation before inference, Model Armor prompt firewall, Edge Specialist Dosing Output Guard, `SAFETY_CORE` system preamble, post-stream `runSafetyCheck`, non-dismissible AI disclaimer, and `(AI)` guide suffix.
  - Persists Lounge v2 messages in `users/{uid}/profiles/{profileId}/specialistChats/{specialistId}/messages/{id}` with 180-day `expireAt` TTL and explicit per-profile consent.
  - Excludes emergency triage turns from RAG context (`contextService.ts`).

### Feature 4 — Deterministic Medication, Drug–Lab & Food Safety Engine
- **Purpose:** Cross-check active medications against NLM RxNav, OpenFDA FAERS/Labels, deterministic drug–lab contraindication rules (`drugLabEngine.ts`: e.g., ACEi/ARB + K+, Metformin + eGFR, Statins + ALT/AST, Anticoagulants + INR), and Indian dietary food–drug rules (`foodInteractionService.ts`).
- **Acceptance Criteria:**
  - Strictly scoped to the active profile's medications (`scopeInteractionsToMedications` requires both `rxcuiA` and `rxcuiB` in-profile).
  - Renders interactive matrix on desktop and stacked vertical cards (`md:hidden block`) on mobile.

### Feature 5 — Longitudinal Biomarker Trajectories & Wearable Telemetry Fusion
- **Purpose:** Plot historical biomarkers with Recharts (`h-[300px]` envelope), forecast +30/+60/+90-day OLS+EMA trajectories (`biomarkerTrajectoryService.ts`), and fuse live Web Bluetooth GATT / uploaded Apple Health XML & Google Health JSON telemetry (`useWearableTelemetry.ts`, `biometricDiagnosticEngine.ts`).
- **Acceptance Criteria:**
  - **Zero-Fake-Vitals Invariant:** Unconnected users see `null` (`--`), never fabricated heart rate/SpO2/HRV numbers.
  - Bounded 512 KB ReDoS-safe file parsing for Apple/Google Health exports.

### Feature 6 — Clinical Handover (3-Tier SBAR), OPD/Phlebotomy PDFs & HL7 FHIR R4
- **Purpose:** Generate Firestore-cached 3-tier SBAR handoffs (`v2.1`), sanitized OPD Consultation PDFs with ABDM Scan & Share QR, vector Phlebotomy Requisition slips, and LOINC/SNOMED HL7 FHIR R4 bundles synced with Google Cloud Healthcare FHIR R4 (`asia-south1`).

### Feature 7 — Spotlight Clinical Protocol Search (`Cmd+K` / `Ctrl+K`)
- **Purpose:** Instant keyboard-accessible search over curated clinical guidelines and Google Cloud Discovery Engine (`aegis-clinical-search`) with direct bridge to Aura AI Coach.

### Feature 8 — Family Hub, Care Map, Calendar Sync, Regional Voice & Air Quality
- **Purpose:** Multi-profile family management with DPDP Act 2023 paediatric consent (`dpdpPaediatricService.ts`), Google Maps Care Map (`@vis.gl/react-google-maps`), Google Calendar appointment sync, 10-language Indian Cloud TTS (`regionalVoiceService.ts`), and local Air Quality respiratory risk overlays (`environmentHealthService.ts`).

---

## 7. Non-Goals (Explicitly Out of Scope)

The following are intentionally **NOT** part of Aegis Health AI:
- **No Medical Diagnosis or Prescribing:** Aegis never diagnoses conditions, prescribes medications, calculates drug doses, or instructs patients to start/stop prescriptions.
- **No Replacement for Emergency Care:** Acute emergencies immediately halt AI chat and route users to Indian emergency services (`112` / `108`) or local emergency care.
- **No Live NHA ABDM Production Exchange (Yet):** `abdmService.ts` currently operates as an educational M1/M2/M3 sandbox; live ABHA/HIU production integration requires NHA certification and backend bridge.
- **No Native iOS/Android App Store Binaries:** Distribution is strictly Web / Installable PWA (`public/sw.js` + `public/manifest.json`); no React Native/Flutter/Capacitor codebase.
- **No Next.js or Firebase App Hosting:** Strictly Vite 6 + React 19 SPA on Firebase Hosting + Cloudflare Workers + Firebase Cloud Functions v2.

---

## 8. Scope & Feature Maturity Matrix

### Shipped & Live (Production)
- Multimodal OCR report extraction & Firestore vault (`UploadCenter`, `LabReportsSection`)
- Interactive 3D Digital Twin (NIH HRA Male/Female v3 GLBs) & 6-organ scoring (`BodyAtlas3D`, `ThreeBodyScanner3D`)
- 10-Specialist AI Lounge v2 (consent, pseudonymisation, 180-day TTL, 8-layer safety) & Aura AI Coach
- Deterministic Drug–Drug (RxNav/OpenFDA), Drug–Lab, and Food–Drug interaction engines
- 3-Tier SBAR, OPD Consultation PDF, Phlebotomy Requisition PDF, and Cloud Healthcare FHIR R4 sync
- Spotlight Clinical Search (`Cmd+K`), Cloud TTS (10 Indic languages), Google Air Quality, Care Map, Calendar Sync
- Multi-profile Family Hub, Guest Demo Mode, Offline Firestore persistence, PWA Service Worker v4

### Shipped as Sandbox / Beta (Requires Production Backend Integration)
- ABDM M1/M2/M3 flows (`abdmService.ts` — sandboxed locally)
- Diagnostic Lab Booking (`labBookingService.ts` — static 6-package catalog; inbound `/api/integrations/lab/webhook` stubbed)
- Apple Health / Google Health one-click cloud sync buttons (file import is real; OAuth cloud sync is simulated)
- Razorpay Checkout & Quota Metering (`usageService.ts` currently open under Early Access Beta; server-side Razorpay Orders + HMAC verification tracked in [`ROADMAP.md`](ROADMAP.md))
- DPDP 72-Hour Erasure automated scheduler (`requestDpdpErasure` Gen 2 callable now persists tamper-proof receipts in `users/{uid}/erasureRequests/{receiptId}` and executes immediate cascading Firestore + Storage purge when `immediate: true`; periodic 72h Cloud Scheduler sweeper + Cloud Healthcare FHIR purge tracked in [`ROADMAP.md`](ROADMAP.md))

---

## 9. Success Metrics

### Primary Clinical & Safety Metrics
- **Zero-Secret Leakage:** `0` secrets committed (`ggshield` + `check-client-env.mjs` 100% pass rate).
- **Clinical Safety Guardrail Pass Rate:** `100%` pass across all automated safety, triage, dosing-guard, and persona-boundary test suites.
- **Auth & Viewport Availability:** `0` blank/black dashboard renders; `0` unhandled `pageerror`s in nightly Playwright smoke tests.
- **Cross-Profile Isolation:** `0` leaked biomarkers, medications, or chats between family profiles.

### Secondary Product & Performance Metrics
- Time to interactive 3D Body Atlas on mobile WebGL devices (zero `window.load` stall).
- Report extraction completion rate and biomarker verification accuracy.
- SBAR / OPD PDF generation rate and Specialist Lounge engagement.

---

## 10. Constraints

- **Technical:** React 19 + Vite 6 + TypeScript `~5.8.2` + Tailwind CSS v4 + Firebase (Auth, Firestore, Storage, Hosting, Functions v2 Node 22) + Cloudflare Edge Worker (`aegishealthai-edge`). No Vite `manualChunks` overrides (use `React.lazy()`).
- **Security & Privacy:** Zero secrets in `VITE_*` or `dist/`; all production AI/FHIR/TTS/Search traffic flows via Firebase-JWT-authenticated Cloudflare Edge Worker.
- **Legal & Clinical:** Visible, non-dismissible clinical disclaimers; `(AI)` suffix on all virtual specialist guides; India DPDP Act 2023 minor protections.
- **Design:** Mobile-first WCAG AA contrast (`>= 4.5:1`) in both dark and light modes, Apple HIG 44px touch targets, and zero layout shift via `@chenglou/pretext`.

---

## 11. Assumptions & Open Questions

### Assumptions
- Users authenticate primarily via Firebase Google OAuth, Phone OTP, or Email/Password with `browserLocalPersistence`.
- Production AI capacity defaults to Google Vertex AI (`gemini-4-hydrogen` / `gemini-4-argon`) via Cloudflare AI Gateway with automatic Google AI Studio fallback.

### Open Questions (Tracked for Resolution in [`ROADMAP.md`](ROADMAP.md))
1. Timeline and NHA sandbox credentials for graduating `abdmService.ts` from client sandbox to live ABHA/HIU production exchange.
2. Backend Razorpay Orders API + Webhook HMAC fulfillment rollout timing to exit Early Access Beta unlimited quotas.
3. Cloud Functions scheduled job for DPDP 72-hour automated erasure across Firestore + Firebase Storage + Cloud Healthcare FHIR R4.

---

## 12. Definition of Done

Any feature or change is complete only when:
- [ ] Requirements and clinical safety invariants are satisfied
- [ ] Critical user flows work on both desktop and mobile viewports (dark + light modes)
- [ ] `npm run lint` (`tsc --noEmit`) passes with zero errors
- [ ] `npm test` (Vitest SPA + Edge Worker suites) passes cleanly
- [ ] `npm run build` (including `prebuild`, prerender, and `postbuild` secret scan) succeeds
- [ ] `npm run docs:check` passes and affected `/docs/*.md` files are updated
- [ ] `ggshield` secret scan passes with zero incidents

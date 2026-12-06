# Changelog — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`ROADMAP.md`](ROADMAP.md) · [`DECISIONS.md`](DECISIONS.md)

All notable changes to **Aegis Health AI (`Aegis-health-ai-`)** are documented in this file following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) conventions.

---

## [3.5.0] — 2026-12-06 (Phases 0–5.3: 4-Model HAI-DEF L4 GPU Fleet, Mumbai Clinical Stores & Growth Surface)

### Added
- **Google HAI-DEF `TxGemma 9B Chat` Pharmacology Engine (`e068eb9`):** Deployed `aegis-txgemma-l4` (`google/txgemma-9b-chat` near-lossless `Q6_K` on `llama.cpp` CUDA, `$0/hr` idle, private OIDC IAM, zero runtime HF token) paired with deterministic renal/hepatic/CYP3A4/NSAID-bleed/levothyroxine-spacing safety flags, wired through Cloudflare Edge `POST /api/ai/txgemma` (Model Armor + pre-send Indian PHI De-ID + always-on Specialist Dosing Guard) and Pharmacy UI (`TxGemmaPharmacologyPanel.tsx` inside `Medications.tsx`).
- **Google HAI-DEF `MedGemma 2 26B-A4B` MoE Flagship Upgrade (`dc502cc`):** Upgraded `aegis-medgemma-l4` from `E4B` to `google/medgemma-2-26B-A4B-it` (`UD-Q4_K_XL` + `mmproj-BF16` on `llama.cpp` CUDA; `33.8 s` cold start, `1.86 s` warm multimodal vision), pruned superseded `15.92 GB` `e4b-baked` Artifact Registry digest, and kept `aegis-med-encoders-l4` (`MedSigLIP-448` + `HeAR`) live at `$0/hr` idle.
- **Phase 5.1 Multi-Cloud Clinical Accuracy & DICOM WADO-RS (`9eb30ac`):** Added `global.anthropic.claude-sonnet-4-6`, `moonshotai.kimi-k2.5`, `mistral.voxtral-small-24b-2507` audio fallback, and `mistral.mistral-large-3-675b-instruct` vision on AWS Mumbai Bedrock (`ap-south-1`); piped `HomeVitalsQuickLog` into `PatientContext`, Specialist Lounge, `SBARPreview`, and 1-page OPD PDF; shipped zero-IDOR `GET /api/dicom/studies/:studyUid/rendered` + inline WADO-RS viewer & 1-click MedSigLIP-448 / MedGemma review; transitioned `gs://aegis-haidef-weights-sg` (`39/39` objects) to `ARCHIVE` storage class.
- **Phase 5 Growth, Clinical Tools, SEO & GSC Hardening (`af5e271`, `13b8b34`, `ad5edd4`):** Shipped GA4 Consent Mode v2 + zero-PHI SPA telemetry, 24 prerendered HTML shells + `sitemap.xml` (24 canonical URLs) + Google Discover `rss.xml`, RE2 trailing-slash `301` redirect (`^/(.+)/$` → `/:1`), `Cross-Origin-Resource-Policy` headers, zero-login `/tools/*` deterministic Indian clinical calculators, 6-guide `/blogs`, `labSanityGuard`, `icmrNutritionGuide`, vernacular `.mp3` audio briefs, append-only `homeVitals` (`25/25` emulator rules tests), and Caregiver Pulse.
- **Phases 0–4 Foundation (`1fe8c7c`–`9fc5837`):** Server-side Razorpay Orders/Verify/Webhook + `redeemLaunchCoupon`, true SSE streaming (`/api/ai/stream`) with sentence-buffered Dosing Guard, NVIDIA NIM Safety Auditor, Vertex Context Caching, Ambient Indic OPD Audio Scribe, Amazon Comprehend Medical (`SNOMED CT`/`ICD-10-CM`/`RxNorm`), AMIE 5-stage clinical intake, Mumbai Cloud Healthcare DICOM Store (`aegis-dicom-store`), NHA ABDM v3 Edge Bridge, `inboundLabWebhook` (`asia-south1`), and 30-case offline Indian clinical eval (`evals/run-eval.mjs`).
- **Full-Stack Graphify & Developer Guide Refresh:** Expanded `scripts/graphify.ts` → `GRAPHIFY.md` to index all 5 runtime planes (`297` modules across SPA, Edge Worker, Cloud Functions, and Cloud Run GPU) and updated `DEVELOPER_GUIDE.md`, `README.md`, `docs/API.md`, `docs/DEPLOYMENT.md`, `docs/ROADMAP.md`, and `scripts/sync-docs.mjs`.

---

## [3.4.18] — 2026-12-05

### Added
- **Vibe Coding Blueprint Documentation Architecture (`docs/`):** Reorganized repository documentation into the complete 17-document canonical Blueprint (`PRD.md`, `DESIGN_SYSTEM.md`, `UX_FLOWS.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `SECURITY.md`, `CODE_STYLE.md`, `TESTING.md`, `AGENTS.md`, `ENVIRONMENT.md`, `ERROR_HANDLING.md`, `DEPLOYMENT.md`, `OBSERVABILITY.md`, `DECISIONS.md`, `ROADMAP.md`, `CHANGELOG.md`) plus `docs/specs/` and `docs/archive/`.
- **Deterministic Auto-Sync Documentation Engine (`scripts/sync-docs.mjs` + `.github/workflows/docs-auto-sync.yml`):** Auto-syncs codebase snapshots, services inventory, package scripts, Firestore/Storage rules & indexes, Edge Worker/Cloud Functions routes, Hosting CSP headers, environment variable inventory, GitHub workflows, and Vitest/Playwright test suite inventory across `DEVELOPER_GUIDE.md` and `docs/*.md`.
- **Root Master Hub (`DEVELOPER_GUIDE.md`):** Unified technical entrypoint with live auto-synced metrics and system architecture diagrams.

### Changed
- **Phase 1 Service & Scripts Modularization:** Organized 33 flat `src/services/*.ts` modules (+ 4 co-located test files) into explicit domain folders (`clinical/`, `export/`, `privacy/`, `billing/`, `integrations/`), updated 216 relative module specifiers across 134 files, and relocated 7 one-off social/media scripts into `scripts/marketing/` with updated repo-root path resolution.
- Converted root `README.md`, `AGENTS.md`, `CLAUDE.md`, `SECURITY.md`, and `CONTRIBUTING.md` into clean, accurate entrypoints referencing `DEVELOPER_GUIDE.md` and `/docs/` (eliminated legacy React 18 / Gemini 3.6 doc drift in `CLAUDE.md`).
- Archived 15 superseded legacy root Markdown files, `PRPs/`, and `scripts/social-media-launch-kit.md` into `docs/archive/` with a replacement index (`docs/archive/README.md`).
- Updated `scripts/graphify.ts` to reflect the current architecture and stop regenerating legacy root `LESSONS.md`.

### Fixed
- **P0 Security, Privacy & Contract Hardening:**
  - Added `DELETE` to `Access-Control-Allow-Methods` in `workers/aegishealthai-edge/src/index.ts` so browser `DELETE /api/fhir/records` preflights succeed.
  - Hardened `firestore.rules` with append-only immutable `users/{uid}/auditLogs/{logId}` (`allow update, delete: if false`), DPDP Sec 12 `users/{uid}/erasureRequests/{requestId}`, and wildcard OR-bypass exclusions (verified with 10/10 Firestore Emulator rule tests).
  - Upgraded `src/services/privacy/auditLogService.ts` with SHA-256 hash-chaining (`verifyAuditChain()`), removed hardcoded `127.0.0.1`, and mirrored audit events to Firestore.
  - Added owned Firebase Storage blob cleanup inside `deleteDocumentRecord()` (`src/lib/firebase/firestore.ts`) to prevent orphaned PHI files.
  - Added authenticated Gen 2 Cloud Function `requestDpdpErasure` (`functions/src/index.ts`) and wired `dpdpPaediatricService.ts` for server-side DPDP Sec 12 erasure persistence & cascading purge.
  - Added pre-deploy quality gates (`lint`, Cloud Functions build, `npm test`, `docs:check`), `VITE_TURNSTILE_SITE_KEY`, and `firestore:indexes` to `.github/workflows/deploy.yml`.
  - Aligned `bedrockService.ts` `converseBedrock()` with Worker's OpenAI Mantle schema; routed `qrCodeService.ts` links to `/dashboard?share=&uid=`; updated `safetyGuardrail.ts` for India `112`/`108` emergency disclaimers; wired `{ isMinor }` in `useCoach.ts`; blocked RFC 2606 `example.com`/`org`/`net` in `beforeCreate`; fixed `firebase.json` icon `no-cache` header ordering; aligned `SECURITY.md` contact email to `founder@aegishealthai.co.in`; and added `Family Hub` to mobile `AppNav.tsx`.
- **Guest Demo SBAR & Spotlight Modal UX (`df04696`):** Added `normalizeSbarInput()` in `src/components/Dashboard/SBARPreview.tsx` (with regression test `src/components/Dashboard/__tests__/SBARPreview.test.tsx`) to normalize structured `DEMO_SBAR` objects alongside markdown strings, and added two-step `Escape` key dismissal (closes active protocol reader first, then Spotlight modal) in `src/components/Search/ClinicalProtocolSearchModal.tsx`.

### Removed
- Removed unreferenced scratch directory `app/applet/` (`fetch-test.js`, `test2.js`), unused 4-line compatibility shim `src/utils/geminiClient.ts`, stray nested `src/.graphify/`, and tracked Playwright cache `test-results/.last-run.json` (added `test-results/` & `playwright-report/` to `.gitignore`).

---

## [3.4.17 / 2.1.0] — 2026-11-20 to 2026-12-02

### Added
- **Aurora 3D Digital Twin & NIH HRA v3 Anatomy (`BodyAtlas3D`, `ThreeBodyScanner3D`):** Added Female and Male NIH HRA CC BY 4.0 3D Digital Twins (`.v3.glb` + uncompressed `.v3.raw.glb` fallback), Brain (B12), Spleen, Uterus & FTU insights, 6 projected biomarker pins, and 18 EN/HI/MR landing audio explanations.
- **Gemini 4 Hardening & GCP Cloud Services (`aegishealthai-edge`):** Migrated primary/fallback models to `gemini-4-hydrogen` / `gemini-4-argon` via Vertex AI + Cloudflare AI Gateway (`aegishealthai`), added Google Cloud Model Armor (`asia-south1`), 10-language Indian Cloud TTS, Google Air Quality API, and Vertex AI Discovery Engine clinical search (`Cmd+K`).
- **Landing Page Redesign:** Plain-English consumer redesign with Before & After Raw Lab PDF vs Aegis Aurora Dashboard scanner showcase, verified founder milestones & MSME metadata, and `[data-light-surface]` contrast opt-out.

### Fixed
- **iPhone & WebGL Live 3D Rendering (`6e64950`, `3133467`, `096e747`):** Enabled `'wasm-unsafe-eval'` CSP for MeshoptDecoder, added `.raw.glb` fallback for WASM-blocked browsers (iOS Lockdown Mode), bumped GLB asset filenames to `.v3` for immutable cache busting, and removed forced 2D SVG fallback and `window.load` hydration stall.
- **Dark Mode Paper Contrast (`8908353`):** Fixed washed-out Raw Lab PDF preview contrast via `[data-light-surface]` CSS opt-out and ink tokens.
- **Security Hardening (`e00fb0f`, `15e3bbb`, `9f27978`, `25f761b`):** Fixed unauthenticated API endpoint, replaced insecure randomness in lab booking IDs with WebCrypto, resolved CodeQL clear-text logging alert in `publish-social.ts`, and validated exact Model Armor hostname in worker tests.
- **Performance & Accessibility (`8372f4f`, `6aa1c1a`):** Optimized clinical protocol search filtering and added visible keyboard focus states across dashboard buttons.

---

## [2.0.0] — 2026-08-07

### Added
- **Wearable Telemetry & Fusion Engine:** Native Web Bluetooth pairing (`connectWebBluetooth()`), real-time Firestore persistence (`useWearableTelemetry.ts`), 5-panel `WearableCoachWidget`, and `biometricDiagnosticEngine.ts` cross-evaluation against lab biomarkers.
- **Visual Drug–Drug & Drug–Lab Interaction Matrix:** `drugLabEngine.ts` (ACEi/ARB + K+, Metformin + eGFR, Statins + ALT/AST, Anticoagulants + INR) and responsive `InteractionMatrix.tsx` (`md:hidden block` mobile cards) synced via real-time `onSnapshot` in `useClinicalContext.ts`.
- **Multimodal Vision OCR & Zod Validation:** Direct camera capture with client-side HTML5 canvas compression (`> 4 MB`) and `UnifiedExtractionResultSchema` extraction for handwritten notes, prescriptions, and multi-column lab reports.
- **Medical Consensus Grounded AI Specialist Polyclinic:** Integrated curated clinical guidelines (`sourceGroundedService.ts`: ACC/AHA, ADA, KDIGO, ESC, ICMR) with interactive `CitationBadge.tsx` pills.
- **Localized Care Map & Google Calendar Sync:** `@vis.gl/react-google-maps` with `Route.computeRoutes()` overlays and Google Workspace Calendar appointment sync.
- **3D Glassmorphic Design, WCAG AA Audit & Pretext:** Semantic CSS variables across dark/light themes, `@chenglou/pretext` synchronous text measurement (`AutoSizeTextarea`, `FixedSizeText`, `VirtualizedChatList`), and automated AST knowledge graph (`scripts/graphify.ts` → `GRAPHIFY.md`).
- **Gemini 503 Resilience Interceptor:** Centralized model normalization and fallback interceptor in `src/lib/geminiClient.ts`.

# Product & Engineering Roadmap — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`PRD.md`](PRD.md) · [`SECURITY.md`](SECURITY.md) · [`ARCHITECTURE.md`](ARCHITECTURE.md)

> **Purpose:** Keep near-term security hardening, clinical product milestones, and codebase modularization explicitly prioritized so contributors and AI agents never invent unrequested scope.

---

## NOW (Immediate Priority — Remaining P0/P1 Hardening)

### Completed Milestones (Phases 0–5.3 — 2026-12-05 to 2026-12-06)
- [x] **Edge Worker CORS `DELETE` Fix, Immutable Audit Logs & DPDP Sec 12 Server-Side Erasure:** Added `DELETE` CORS preflight, locked append-only `auditLogs` with SHA-256 hash chaining, Storage blob cleanup in `deleteDocumentRecord()`, and Gen 2 `requestDpdpErasure`.
- [x] **Server-Side Razorpay Orders, Webhook & `redeemLaunchCoupon`:** Shipped `createRazorpayOrder`, `verifyRazorpayPayment`, `razorpayWebhook`, and transactional `redeemLaunchCoupon` (`functions/src/billingFunctions.ts`) and locked `users/{uid}/subscription/main` to server-only writes in `firestore.rules`.
- [x] **Multi-Cloud Clinical AI & True Token-by-Token SSE Streaming:** Shipped native AWS Mumbai Bedrock (`ap-south-1` Converse: `Claude Sonnet 4.6`, `Amazon Ergo-1.0`, `Mistral Large 3 675B` vision, `Qwen3-VL 235B`, `Kimi K2.5`, `Voxtral 24B` audio fallback), Amazon Comprehend Medical (`SNOMED CT`/`ICD-10-CM`/`RxNorm`), NVIDIA NIM real-time Specialist Safety Auditor, Vertex Context Caching, and true SSE streaming (`/api/ai/stream`) with sentence-buffered Dosing Guards.
- [x] **4-Model Scale-to-Zero Cloud Run NVIDIA L4 GPU Google HAI-DEF Fleet (`asia-southeast1`, `$0/hr` idle):** Deployed & live-verified **`aegis-medgemma-l4`** (`google/medgemma-2-26B-A4B-it` MoE on `llama.cpp` CUDA), **`aegis-txgemma-l4`** (`google/txgemma-9b-chat` `Q6_K` pharmacology + deterministic safety flags wired into Pharmacy `TxGemmaPharmacologyPanel`), and **`aegis-med-encoders-l4`** (`google/medsiglip-448` + `google/hear`), utilizing all 3 regional L4 GPU slots with private OIDC IAM and zero runtime HF tokens.
- [x] **Mumbai Cloud Healthcare DICOM Store, AMIE 5-Stage Intake, ABDM v3 Bridge & `inboundLabWebhook`:** Shipped zero-IDOR Mumbai DICOMweb (`STOW-RS`/`QIDO-RS`/`WADO-RS` inline frame viewer + 1-click MedSigLIP/MedGemma review), AMIE 5-stage OPQRST intake with English/Hinglish `112`/`108`/`14416` red flags, NHA ABDM v3 Edge Bridge (`M1`–`M3`), and HMAC-SHA256 `inboundLabWebhook` (`asia-south1`) persisting into locked `users/{uid}/inboundLabReports`.
- [x] **Phase 5 Growth, Clinical Literacy & Caregiver Suite:** Shipped zero-login `/tools/*` deterministic Indian clinical calculators, 6-guide `/blogs` + `/rss.xml`, 24 prerendered SEO shells + RE2 trailing-slash `301` redirect, GA4 Consent Mode v2 (zero-PHI SPA telemetry), Cross-Lab Sanity Guard, ICMR-NIN 2024 Kitchen Guide, 60-second vernacular `.mp3` audio briefs, Ambient Indic OPD Audio Scribe, and append-only 15-second Home Vitals Quick Log piped into `PatientContext`, Specialist Lounge, `SBARPreview`, and 1-page OPD PDFs.

### Remaining Active Security & Platform Backlog
- **External Clinician Scoped Share Read:** Add an authenticated/token-gated Cloud Function or embedded snapshot for `SharedProfile` so signed-out clinicians can read shared summaries without weakening `users/{uid}/profiles/*` isolation.
- **Automated 72h Scheduled DPDP Purge Worker:** Add a Cloud Scheduler trigger once CI service-account `cloudscheduler.jobs.create` IAM is provisioned, complementing the live `requestDpdpErasure` callable.
- **Cloudflare Workers Paid Native Rate Limiters:** Bind native Cloudflare `IP_RATE_LIMITER` & `USER_RATE_LIMITER` in `workers/aegishealthai-edge/wrangler.json` upon Cloudflare for Startups credit approval.

---

## NEXT (Short-Term Engineering & Product Improvements)

### Codebase Folder Modularization & Observability
- **Consolidate `src/utils/` vs `src/lib/`:** Enforce strict separation — pure stateless helpers in `src/utils/`, stateful/SDK adapters in `src/lib/`.
- **Root Asset Relocation:** Move `Aegis_Health_AI_Pitch_Deck.pdf` out of repository root into `docs/assets/` (or `public/` if externally linked).
- **Remote Error Monitoring & App Check:** Wire `src/lib/logger.ts` to PHI-scrubbed remote error monitoring and optionally verify `X-Firebase-AppCheck` at the Edge Worker.
- **Automated Edge CI Deployment:** Add GitHub Actions deployment + `/api/health` smoke check for `workers/aegishealthai-edge/`.

---

## LATER (Phase 6 — B2B Scale, NHA Production & IndiaAI Compute, 2027)

- **NHA ABDM Production HIU/HIP Certification:** Graduate `/api/abdm/v3/*` from sandbox/simulation bridge to certified NHA production ABHA & HIU consent exchange once Sandbox M1–M3 sign-off completes.
- **B2B Diagnostic-Center & Radiology PACS Pilots:** Connect partner phlebotomy APIs & PACS relays into live `inboundLabWebhook` and Mumbai DICOM Store (`aegis-dicom-store`).
- **IndiaAI Compute LoRA Fine-Tuning:** Fine-tune `google/medgemma-2-26B-A4B-it` on de-identified Indian cardiometabolic, CKD, and Hinglish clinical cohorts via subsidized IndiaAI Compute / Google Scale Tier GPUs.
- **Automated Wearable Cloud Sync:** Integrate official Google Health Connect / OAuth wearable partner APIs alongside existing file import + Web Bluetooth telemetry.

---

## DEFERRED

- Full end-to-end Zero-Knowledge encrypted cloud search (requires searchable encryption tradeoffs vs server-side FHIR/RAG querying).
- Multi-tenant hospital EMR admin portal (consumer & family focus takes precedence).

---

## NOT PLANNED (Explicit Non-Goals)

- Migrating to Next.js or Firebase App Hosting.
- Autonomous AI diagnosis, automated prescription writing, or dosage calculation.
- Reintroducing Vite Rollup `manualChunks` overrides.
- Storing any private API keys or tokens in client-side `VITE_*` variables.

# Product & Engineering Roadmap — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`PRD.md`](PRD.md) · [`SECURITY.md`](SECURITY.md) · [`ARCHITECTURE.md`](ARCHITECTURE.md)

> **Purpose:** Keep near-term security hardening, clinical product milestones, and codebase modularization explicitly prioritized so contributors and AI agents never invent unrequested scope.

---

## NOW (Immediate Priority — Remaining P0/P1 Hardening)

### Completed P0 Security & Contract Hardening (2026-12-05)
- [x] **Edge Worker CORS `DELETE` Fix:** Added `DELETE` to `Access-Control-Allow-Methods` in `workers/aegishealthai-edge/src/index.ts:465` (with regression test).
- [x] **Immutable Audit Logs:** Locked `users/{uid}/auditLogs/{logId}` to append-only (`allow update, delete: if false`) in `firestore.rules` with wildcard exclusion and upgraded `src/services/privacy/auditLogService.ts` to cryptographic SHA-256 hash-chaining (`verifyAuditChain()`, removed hardcoded `127.0.0.1`, mirrors to Firestore).
- [x] **Orphaned Storage Cleanup:** Updated `deleteDocumentRecord()` (`src/lib/firebase/firestore.ts`) to remove owned Firebase Storage blobs (`users/{uid}/...`) before deleting Firestore metadata.
- [x] **DPDP Sec 12 Server-Side Erasure:** Added authenticated Gen 2 callable `requestDpdpErasure` (`functions/src/index.ts`) + Firestore rules for `users/{uid}/erasureRequests/{requestId}` + wired `dpdpPaediatricService.ts` to persist requests server-side.
- [x] **CI Pre-Deploy Quality Gates:** Added `npm run lint`, Cloud Functions build, `npm test`, `npm run docs:check`, `VITE_TURNSTILE_SITE_KEY`, and `firestore:indexes` deploy target to `.github/workflows/deploy.yml`.
- [x] **Contract, Safety & Parity Fixes:** Aligned `bedrockService.ts` `converseBedrock()` with Worker's OpenAI Mantle schema; routed `qrCodeService.ts` to `/dashboard?share=...&uid=...`; updated `safetyGuardrail.ts` for India `112`/`108` emergencies; wired `{ isMinor }` in `useCoach.ts`; blocked `example.com`/`org`/`net` in `beforeCreate`; fixed `firebase.json` icon `no-cache` header order; aligned `SECURITY.md` contact email (`founder@aegishealthai.co.in`); added `Family Hub` to mobile `AppNav.tsx` BottomSheet; normalized structured `DEMO_SBAR` in `SBARPreview.tsx` (`normalizeSbarInput`) and added two-step `Escape` dismissal to `ClinicalProtocolSearchModal.tsx` (`df04696`).

### Remaining Active Security Backlog
- **Server-Side Razorpay Orders & Subscription Enforcement:** Provision `RAZORPAY_KEY_SECRET` in GCP Secret Manager, replace client-generated `orderId` (`PricingModal.tsx:72`) with a server-side Razorpay Orders endpoint + HMAC webhook signature verification, and lock `users/{uid}/subscription/main` to server-only writes in `firestore.rules`.
- **External Clinician Scoped Share Read:** Add an authenticated/token-gated Cloud Function or embedded snapshot for `SharedProfile` so signed-out clinicians can read shared summaries without weakening `users/{uid}/profiles/*` isolation.
- **Automated 72h Scheduled DPDP Purge Worker:** Add a Cloud Scheduler trigger once CI service-account `cloudscheduler.jobs.create` IAM is provisioned, complementing the live `requestDpdpErasure` callable.

---

## NEXT (Short-Term Engineering & Product Improvements)

### Codebase Folder Modularization (Phased Refactor Plan)
- **Phase 1 (Completed 2026-12-05):** Grouped 33 flat `src/services/*.ts` files (+ 4 co-located tests) into domain subfolders (`clinical/`, `export/`, `privacy/`, `billing/`, `integrations/`) and relocated 7 one-off social/media generators into `scripts/marketing/`.
- **Phase 2 (Remaining Incremental PRs):**
  1. **Consolidate `src/utils/` vs `src/lib/`:** Enforce strict separation — pure stateless helpers in `src/utils/`, stateful/SDK adapters in `src/lib/` — and eliminate remaining overlaps.
  2. **Root Asset Relocation:** Move `Aegis_Health_AI_Pitch_Deck.pdf` out of repository root into `docs/assets/` (or `public/` if externally linked) and prune legacy `.aistudio/artifacts/` once confirmed unused.

### Infrastructure & Observability
- Bind native Cloudflare `IP_RATE_LIMITER` & `USER_RATE_LIMITER` in `workers/aegishealthai-edge/wrangler.json`.
- Wire `src/lib/logger.ts` to PHI-scrubbed remote error monitoring (Sentry / GCP Cloud Error Reporting).
- Enforce `verifyRecaptcha` server call in `UploadCenter.tsx` and optionally verify `X-Firebase-AppCheck` at the Edge Worker.
- Add Cloudflare Edge Worker deployment automation (staging + production) via GitHub Actions with `/api/health` smoke validation.

---

## LATER (Medium-Term Clinical & Platform Expansion)

- **True Token-by-Token SSE Streaming:** Upgrade `POST /api/ai/generate` and `geminiClient.ts` from single-chunk polyfill (`streamAsSingleChunk`) to native Server-Sent Events streaming with streaming-safe dosing guard buffering.
- **Wire Dormant AI Services:** Connect `specialistConsensus.ts` (multi-specialist board mode) and `indicAmbientScribeService.ts` (Hindi/Marathi/Tamil OPD ambient scribe) into production UI workflows.
- **Live ABDM M1/M2/M3 Backend Bridge:** Graduate `abdmService.ts` from client sandbox to certified NHA sandbox/production ABHA & HIU consent exchange via dedicated backend gateway.
- **Live Diagnostic Lab Partner Integration:** Connect `labBookingService.ts` to partner phlebotomy APIs and complete inbound `/api/integrations/lab/webhook` persistence into user vaults.
- **Automated Wearable Cloud Sync:** Integrate official Google Health Connect / OAuth wearable partner APIs to replace simulated cloud sync buttons while keeping file import + Web Bluetooth live.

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

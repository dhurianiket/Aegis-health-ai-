# Architecture Decision Records (ADRs) — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`AGENTS.md`](AGENTS.md) · [`ROADMAP.md`](ROADMAP.md)

> **Purpose:** Record durable technical and architectural decisions—along with their context, rejected alternatives, and tradeoffs—so future contributors and AI agents do not re-debate settled architecture or repeat resolved incidents.

---

## ADR-001 — React 19 + Vite 6 SPA on Firebase Hosting (No Next.js / No Firebase App Hosting)
- **Status:** Accepted
- **Context:** Aegis requires offline-first multi-tab Firestore IndexedDB persistence, a PWA Service Worker, low-latency interactive Three.js 3D rendering, and static prerendered SEO marketing pages without maintaining a Node SSR container.
- **Decision:** Keep a pure Vite 6 + React 19 + TypeScript SPA served via Firebase Hosting with 12 build-time prerendered SEO shells (`scripts/prerender-routes.mjs`), paired with Cloudflare Workers for edge APIs and Firebase Cloud Functions v2 for async/auth triggers.
- **Alternatives Considered:** Next.js App Router on Firebase App Hosting or Vercel.
- **Consequences:** Positive: Zero cold-start SSR overhead, full offline PWA support, ultra-low hosting cost. Tradeoff: SEO routes must be maintained in `scripts/prerender-routes.mjs` and `firebase.json` rewrites.

---

## ADR-002 — Zero-Client-Secret Cloudflare Edge Worker (`aegishealthai-edge`) with Firebase RS256 JWT Auth
- **Status:** Accepted
- **Context:** Client-side `VITE_*` variables are baked into public JavaScript bundles. Earlier `VITE_GEMINI_API_KEY` and shared static bearer tokens (`VITE_AEGIS_EDGE_BEARER`) posed credential-extraction risks.
- **Decision:** Remove all client-side AI/cloud secrets; route all production AI, FHIR R4, Clinical Search, Cloud TTS, Air Quality, NIM, and Bedrock requests through `workers/aegishealthai-edge` (`https://api.aegishealthai.co.in`), authenticating strictly via RS256 Firebase ID tokens verified against Google JWKS (6h cache), plus pre/post-build `scripts/check-client-env.mjs` and `ggshield` gates.
- **Alternatives Considered:** Direct client SDK calls with browser-restricted keys; Firebase Cloud Functions for every synchronous AI call.
- **Consequences:** Positive: Zero client secret leakage, global edge latency with Cloudflare Smart Placement, centralized Model Armor + Dosing Guard + rate limiting. Tradeoff: Edge Worker deploys manually via `wrangler deploy` separately from `deploy.yml`.

---

## ADR-003 — Route-Level `React.lazy()` Instead of Vite `manualChunks`
- **Status:** Accepted (Post-Incident: June 1, 2026)
- **Context:** Custom Rollup `manualChunks` configuration split shared React Context and Firebase initialized module singletons across chunks, causing a full production outage.
- **Decision:** Forbid `manualChunks` in `vite.config.ts` and rely solely on route- and tab-level `React.lazy()` + `<Suspense>` in `src/App.tsx` and `src/MainApp.tsx`.
- **Alternatives Considered:** Complex custom Rollup vendor chunk graphs.
- **Consequences:** Positive: Zero duplicated React/Firebase singleton instances, clean Vite chunk graph. Tradeoff: Less granular manual vendor cache tuning.

---

## ADR-004 — Vertex AI Gemini 4 Primary (`gemini-4-hydrogen` / `gemini-4-argon`) with AI Studio Failover
- **Status:** Accepted (Updated Sep–Nov 2026)
- **Context:** Retiring Gemini 1.5/2.5/3.x identifiers and transient 502/503 capacity spikes threatened OCR extraction and Specialist Lounge uptime.
- **Decision:** Route all browser AI requests through `src/lib/geminiClient.ts` (normalizing legacy aliases to `gemini-4-hydrogen` and `gemini-4-argon`, attempting up to 3 Edge PoP tries [1 initial + 2 retries] on 502/504, and swapping bidirectionally on 502/503/504/404) into Edge Worker → Cloudflare AI Gateway (`aegishealthai`, headers `cf-aig-collect-log-payload: "false"` and `cf-aig-skip-cache: "true"`) → primary Vertex AI with automatic Google AI Studio failover.
- **Alternatives Considered:** Direct single-provider calls without interceptor normalization.
- **Consequences:** Positive: Seamless model retirement immunity and high uptime. Tradeoff: Streaming currently polyfills via single-chunk edge response (`streamAsSingleChunk`).

---

## ADR-005 — Versioned NIH HRA v3 3D Anatomy GLBs with Uncompressed `.raw.glb` Fallback
- **Status:** Accepted (Nov–Dec 2026)
- **Context:** `*.glb` assets are cached with `max-age=31536000, immutable` in `firebase.json` and bypassed by `/sw.js`. Additionally, iOS Safari in Lockdown Mode blocks Meshopt WASM decoding, and deferring 3D hydration until `window.load` stalled mobile renders.
- **Decision:** Version anatomy filenames explicitly (`.v3.glb`), ship uncompressed `.v3.raw.glb` fallbacks triggered on WASM block or `2.5s` timeout, hydrate `BodyAtlas3D` on first `requestAnimationFrame`, render live 3D on all WebGL devices (no forced 2D SVG downgrade on iPhone), and key `<canvas key="scanner-canvas-${anatomySex}">` in Dashboard to avoid WebKit context reuse failures.
- **Alternatives Considered:** Static 2D SVG fallback for mobile Safari; unversioned `.glb` paths.
- **Consequences:** Positive: Consistent 3D experience on iOS/desktop and deterministic cache busting. Tradeoff: Every geometry update requires bumping `.vN` filenames across both compressed and raw GLBs.

---

## ADR-006 — Fail-Closed Multi-Profile Family Isolation (`clinicalContextScope.ts`)
- **Status:** Accepted
- **Context:** Account-level collections (`users/{uid}/medications`, `users/{uid}/documents`) contain records for multiple family members, including legacy untagged records without `profileId`.
- **Decision:** Resolve primary profile deterministically (`resolvePrimaryProfileId`); if ambiguous, return `null` and hide untagged legacy records from all profiles. Secondary profiles MUST query server-side with `where('profileId', '==', profileId)`, and listener errors MUST reset state to `[]` rather than falling back to unscoped reads. Drug interactions require **both** `rxcuiA` and `rxcuiB` inside the active profile.
- **Alternatives Considered:** Client-side filtering of all account documents.
- **Consequences:** Positive: Zero cross-family PHI leakage. Tradeoff: Legacy untagged documents require explicit profile assignment when multiple ambiguous profiles exist.

---

## ADR-007 — 8-Layer Clinical AI Safety & India Telemedicine Compliance
- **Status:** Accepted
- **Context:** Medical AI carries acute harm risks (missed emergencies, prescriptive dosing hallucinations, physician impersonation, and paediatric privacy violations under India's DPDP Act 2023).
- **Decision:** Enforce 8 independent safety layers: (1) Pre-LLM EN/HI/Hinglish emergency triage (`112`/`108`, excluded from RAG), (2) PII pseudonymisation, (3) `SAFETY_CORE` system preamble on all 10 specialists, (4) Google Cloud Model Armor (`asia-south1`, fail-open 3.5s), (5) Edge Specialist Dosing Output Guard, (6) post-stream `runSafetyCheck`, (7) mandatory `(AI)` suffix per India Telemedicine Practice Guidelines 2020 cl. 5.4, and (8) non-dismissible clinical disclaimers.
- **Alternatives Considered:** Prompt-only safety instructions.
- **Consequences:** Positive: Defense-in-depth safety verifiable by automated unit/worker test suites. Tradeoff: Minor latency overhead from Model Armor and stricter output phrasing.

---

## ADR-008 — Specialist Lounge v2 Subcollections with 180-Day TTL & Per-Profile Consent
- **Status:** Accepted (See [`specs/LOUNGE_STORAGE_AND_CONSENT.md`](specs/LOUNGE_STORAGE_AND_CONSENT.md))
- **Context:** Storing full specialist chat arrays inside a single Firestore document hit 1 MiB document limits and prevented automatic retention expiration.
- **Decision:** Store one document per message under `users/{uid}/profiles/{profileId}/specialistChats/{specialistId}/messages/{id}` with an `expireAt` 180-day Firestore TTL field, lazy migration from v1 arrays, and explicit per-profile consent documents enforced in `firestore.rules` (including guardian verification for minors `< 18`).
- **Alternatives Considered:** Single array document per specialist chat.
- **Consequences:** Positive: Unbounded chat history, automated 180-day retention hygiene, rule-enforced consent. Tradeoff: Requires explicit Firestore TTL policy enablement via `gcloud`.

---

## ADR-009 — Zero-Fake-Vitals Invariant (`useWearableTelemetry.ts`)
- **Status:** Accepted
- **Context:** Displaying fallback mock heart rate/SpO2 numbers to real signed-in users without a connected wearable could mislead clinical interpretation.
- **Decision:** Strip/delete synthetic `telemetry-*`/`mock-*`/`demo-*` records from live authenticated accounts and display `null` (`--`) whenever no live wearable or imported Apple/Google Health export exists (synthetic data is permitted exclusively in signed-out Guest Demo Mode).
- **Alternatives Considered:** Showing placeholder sample vitals on authenticated dashboards.
- **Consequences:** Positive: Clinical honesty and data integrity. Tradeoff: Empty states require clear onboarding CTAs to pair a device or upload health exports.

---

## ADR-010 — Synchronous DOM-Less Text Measurement (`@chenglou/pretext`) & Fixed Recharts Envelopes
- **Status:** Accepted (See [`specs/pretext-usage.md`](specs/pretext-usage.md))
- **Context:** Measuring chat bubble heights with `getBoundingClientRect()` caused layout thrashing in virtualized lists, and Recharts `<ResponsiveContainer>` collapsed to `0px` inside flex containers.
- **Decision:** Mandate `@chenglou/pretext` (`src/lib/pretext.ts`) for dynamic text height computation (`AutoSizeTextarea`, `FixedSizeText`, `VirtualizedChatList`) and enforce explicit `h-[300px]` height envelopes around every Recharts chart.
- **Alternatives Considered:** `ResizeObserver` loops and DOM measurement passes.
- **Consequences:** Positive: 60 FPS smooth virtualized chat scrolling and zero chart collapse regressions. Tradeoff: Contributors must use Pretext components rather than raw dynamic height calculations.

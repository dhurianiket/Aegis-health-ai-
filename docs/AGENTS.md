# AI Coding Agent Operating Rulebook (`docs/AGENTS.md`)

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Root Entrypoint: [`AGENTS.md`](../AGENTS.md) · Related: [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`SECURITY.md`](SECURITY.md) · [`DECISIONS.md`](DECISIONS.md)

> **Purpose:** This document defines the mandatory workflow, source-of-truth hierarchy, and non-negotiable engineering, security, clinical safety, and UX invariants for every AI coding agent and developer working on **Aegis Health AI (`Aegis-health-ai-`)**.

---

## 1. Project Context

- **Project:** Aegis Health AI (`https://aegishealthai.co.in`)
- **Purpose:** Clinical-grade personal and family health intelligence PWA with multimodal report OCR, interactive NIH HRA v3 3D Digital Twin, 6-organ deterministic scoring, 10-Specialist AI Lounge, drug–drug/drug–lab/food safety matrices, 3-tier SBAR handoffs, and HL7 FHIR R4 integration.
- **Primary Users:** Proactive adult patients, family caregivers managing elderly parents and minor children (`< 18`), and clinicians reviewing exported SBAR/OPD/FHIR summaries.
- **Stack (Strict):** React 19 + Vite 6 + TypeScript `~5.8.2` + Tailwind CSS v4 + Firebase (Auth, Firestore, Storage, Hosting, Functions v2 Node 22) + Cloudflare Edge Worker (`aegishealthai-edge` at `https://api.aegishealthai.co.in`). **There is NO Next.js and NO Firebase App Hosting.**

---

## 2. Source of Truth Hierarchy

Before making any non-trivial change, read the relevant canonical documentation in `/docs/` and the live codebase knowledge graph:

1. **[`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md)** — Master technical index & live auto-synced codebase snapshot.
2. **[`GRAPHIFY.md`](../GRAPHIFY.md)** & **`graphify-out/graph.json`** — AST codebase knowledge graph (run `graphify query "<question>"` before wide file searches, and `npm run graphify` after major refactors).
3. **Canonical `/docs/` Blueprint (17 Documents):**
   - Product & UX: [`PRD.md`](PRD.md), [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md), [`UX_FLOWS.md`](UX_FLOWS.md)
   - Technical Core: [`ARCHITECTURE.md`](ARCHITECTURE.md), [`DATABASE.md`](DATABASE.md), [`API.md`](API.md), [`SECURITY.md`](SECURITY.md)
   - Engineering Standards: [`CODE_STYLE.md`](CODE_STYLE.md), [`TESTING.md`](TESTING.md), [`AGENTS.md`](AGENTS.md)
   - Operations & History: [`ENVIRONMENT.md`](ENVIRONMENT.md), [`ERROR_HANDLING.md`](ERROR_HANDLING.md), [`DEPLOYMENT.md`](DEPLOYMENT.md), [`OBSERVABILITY.md`](OBSERVABILITY.md), [`DECISIONS.md`](DECISIONS.md), [`ROADMAP.md`](ROADMAP.md), [`CHANGELOG.md`](CHANGELOG.md)
   - Deep-Dive Specs: [`specs/LOUNGE_STORAGE_AND_CONSENT.md`](specs/LOUNGE_STORAGE_AND_CONSENT.md), [`specs/pretext-usage.md`](specs/pretext-usage.md)

*Ignore [`docs/archive/`](archive/README.md) as a specification source — archived files are preserved purely for historical context.*

Do **not** contradict documented invariants without first surfacing the conflict and obtaining user confirmation.

---

## 3. Standard Agent Workflow (Context → Plan → Implement → Validate → Sync)

### Step A — Context & Planning (Before Editing Code)
1. Read the relevant `/docs/*.md` files and query `GRAPHIFY.md` / `graphify-out/graph.json`.
2. Inspect the live implementation files directly (never assume legacy behavior).
3. Identify affected frontend, Edge Worker, Cloud Functions, Firestore rules, and test files.
4. Check security, clinical safety, multi-profile isolation, and secret-handling impacts.
5. Formulate a concise, scoped implementation plan before making broad changes.

### Step B — Focused Implementation
- Make the smallest correct change; avoid unrelated edits or speculative rewrites.
- Reuse existing hooks, contexts, clinical services, and Tailwind semantic variables.
- Avoid unnecessary dependencies; when modifying `package.json` or `overrides`, always synchronize `package-lock.json` (`npm install`).

### Step C — Mandatory Validation
After implementation, run the applicable checks:
1. `npm run lint` (`tsc --noEmit`) — and `npm --prefix functions run build` if `functions/` changed.
2. `npm test` (Vitest SPA + Edge Worker suites) — and `npm run test:rules` if `firestore.rules` changed.
3. `npm run build` (runs `prebuild` secret guard, Vite build, 12-route SEO prerender, and `postbuild` `dist/` secret scan).
4. `npm run docs:sync` & `npm run docs:check` (keeps all `<!-- AUTO-SYNC:* -->` blocks strictly in sync).
5. `ggshield secret scan path --yes <modified_files>` (zero secret leakage before any commit/push).

### Step D — Documentation Sync
Update the corresponding `/docs/*.md` file whenever behavior changes:
- Requirements / Scope → `PRD.md` · UX journeys → `UX_FLOWS.md` · Tokens / Contrast → `DESIGN_SYSTEM.md`
- System / Routes / Services → `ARCHITECTURE.md` · Firestore / Storage → `DATABASE.md` · Worker / Functions → `API.md`
- Security / Clinical Safety → `SECURITY.md` · Env Vars → `ENVIRONMENT.md` · CI/CD → `DEPLOYMENT.md`
- Major technical tradeoffs → `DECISIONS.md` · Notable releases → `CHANGELOG.md` · Backlog → `ROADMAP.md`

---

## 4. Non-Negotiable Architecture, Auth, Security & UX Invariants

### 4.1 Zero-Secrets & Edge AI Invariant (Strictly Enforced)
- **Zero Secrets Committed or Logged:** NEVER commit, log, or paste API keys, private keys, service-account JSONs, bearer tokens, passwords, or webhook secrets into code, tests, comments, docs, or `dist/`. Redact placeholders as `[REDACTED_SECRET_<TYPE>]`.
- **`VITE_*` Is Public:** Never store server secrets in `VITE_*` variables or Vite `define`. All browser Gemini/Vertex/FHIR/TTS/Search calls MUST flow through `src/lib/geminiClient.ts` → Cloudflare Edge Worker (`VITE_EDGE_API_URL`, default `https://api.aegishealthai.co.in`) authenticated strictly with the signed-in user's Firebase ID token.
- **No Bypassing `ggshield`:** Running `git commit --no-verify` is strictly forbidden.

### 4.2 Authentication, Login Resilience & Zero-Blank-Screen Invariants
- **Dual-Mode OAuth & Redirect Settling (`src/context/AuthContext.tsx`):**
  - `initializeAuth()` MUST await `getRedirectResult(auth)` (with 20s safety timeout) before settling `authLoading = false`.
  - Never let an initial transient `null` from `onAuthStateChanged` redirect away while a redirect exchange is in flight.
  - On embedded-iframe or popup-blocked flows using `signInWithRedirect`, return early without calling `navigate('/dashboard')`.
  - Use Firebase Authentication (`browserLocalPersistence`) as the sole identity provider; navigate post-login with React Router `<Navigate to="/dashboard" replace />` rather than `window.location.replace()`.
- **No HTTP Referrer Restrictions on Firebase Browser Key:** Enforce security via GCP API Target/Scope restrictions (Identity Toolkit, Firestore, Storage, Token Service) — never HTTP Referrer restrictions (which break mobile WebViews, OAuth redirects, and Service Workers with `API_KEY_HTTP_REFERRER_BLOCKED`).
- **Viewport Render Guarantee (`src/App.tsx`, `src/MainApp.tsx`):** Never create a state where an authenticated user hits neither `<ConsentScreen>` nor the active dashboard. Exempt admin/reviewer accounts (`dhurianiket@gmail.com`, `reviewer@aegishealthai.co.in`) must always resolve deterministically with auto-granted consent.
- **Service Worker Abort Immunity (`public/sw.js`):** Every `fetch` handler MUST catch aborted requests cleanly; increment Service Worker cache version (`aegis-health-ai-v*`) whenever auth or PWA shell behavior changes.
- **App Check Boundary:** Keep App Check `UNENFORCED` on Identity Toolkit / Firestore unless enterprise thresholds and debug tokens are verified; avoid `isTokenAutoRefreshEnabled` lockout regressions.

### 4.3 Clinical Safety, Privacy & Multi-Profile Isolation Invariants
- **8-Layer Clinical AI Safety:** Preserve Pre-LLM EN/HI/Hinglish emergency triage (`112`/`108`), pseudonymisation, `SAFETY_CORE` preambles, Model Armor, Edge Dosing Guard, post-stream `runSafetyCheck`, `(AI)` guide suffix, and non-dismissible clinical disclaimers.
- **Fail-Closed Family Profile Scoping (`src/hooks/clinicalContextScope.ts`):** Every clinical record, medication, interaction, and Specialist Lounge chat MUST remain strictly scoped to the active `profileId`. On ambiguity or Firestore listener error, fail closed (`[]`), never fall back to unscoped queries.
- **Zero-Fake-Vitals Invariant (`src/hooks/useWearableTelemetry.ts`):** Never display synthetic vital signs for unconnected wearables; display `null` / `--`.
- **Real-Time Firestore Sync:** Clinical records must flow via reactive `onSnapshot` listeners (`useClinicalContext.ts`), not stale one-time fetches.

### 4.4 UI, Layout & Build Stability Invariants
- **Landing Page Stability:** Do NOT modify `LandingPage` structure, styles, or copy unless explicitly instructed.
- **Brand & Contrast Fidelity:** Use semantic tokens in `src/index.css` (`.bg-surface`, `.text-theme`, `[data-light-surface]`, `[data-landing-dark]`). Maintain mobile-first layouts (`md:hidden block` stacked cards for dense matrices).
- **Recharts Height Envelope:** Always wrap Recharts `<ResponsiveContainer>` inside strict `h-[300px]` height envelopes.
- **Pretext Text Sizing:** Use `@chenglou/pretext` (`AutoSizeTextarea`, `FixedSizeText`, `VirtualizedChatList`) for synchronous text measurements instead of `getBoundingClientRect()`.
- **No Vite `manualChunks`:** Rely exclusively on `React.lazy()` route/tab code splitting — never add Rollup `manualChunks` in `vite.config.ts`.
- **3D GLB Cache Versioning:** `public/models/*.glb` is served `immutable` (`max-age=31536000`); always bump `.vN` filenames (both `.vN.glb` and `.vN.raw.glb`) on geometry changes.

---

## 5. Conflict Handling & Completion Criteria

- **If requirements conflict or a security/clinical rule is ambiguous:** Do **not** guess — identify the conflict explicitly and ask the user for clarification.
- **Completion Criteria:** A task is complete only when requirements are met, `npm run lint`, `npm test`, `npm run build`, `npm run docs:check`, and `ggshield` pass, no unintended files were modified, and relevant `/docs/*.md` files are updated.

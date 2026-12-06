# Aegis Health AI (`Aegis-health-ai-`) — Developer Guide & Technical Manual

> **Source of Truth:** Every system diagram, route, Firestore collection, Storage rule, Edge Worker handler, Cloud Function, security control, and clinical safety layer in this manual is verified directly against the live codebase (zero guesswork, zero reliance on stale legacy docs). Auto-synced sections (`<!-- AUTO-SYNC:START:* -->`) are deterministically refreshed from source code via `npm run docs:sync`, local Git pre-commit hooks, and GitHub Actions (`.github/workflows/docs-auto-sync.yml`).

**Production Web App:** [https://aegishealthai.co.in](https://aegishealthai.co.in)  
**Production Edge API:** [https://api.aegishealthai.co.in](https://api.aegishealthai.co.in)  
**Firebase Project:** `aegis-health-app-90697`  
**Cloudflare Worker:** `aegishealthai-edge` (Smart Placement, AI Gateway `aegishealthai`)  
**Google Cloud & Multi-Cloud Regions:** `asia-south1` (Cloud Healthcare FHIR R4 & DICOM Store, Model Armor, `inboundLabWebhook`) · `asia-southeast1` (3 scale-to-zero Cloud Run NVIDIA L4 GPU HAI-DEF services: `aegis-medgemma-l4`, `aegis-txgemma-l4`, `aegis-med-encoders-l4`) · `ap-south-1` (AWS Mumbai Bedrock & Comprehend Medical) · `global` (Vertex AI, Discovery Engine) · `us-central1` (Firebase Cloud Functions v2 default)

---

## Documentation Map (17-Document Vibe Coding Blueprint)

### Core Product, Design & Architecture (`docs/`)
| Document | Main Question / Scope |
| --- | --- |
| [`DEVELOPER_GUIDE.md`](DEVELOPER_GUIDE.md) | Master technical hub, end-to-end architecture diagram, live auto-synced codebase snapshot, and quickstart |
| [`docs/PRD.md`](docs/PRD.md) | **What are we building?** Product overview, personas, user stories, core features, non-goals, scope maturity, and DoD |
| [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) | **What should it look and feel like?** Brand DNA, live CSS tokens (`src/index.css`), dark/light contrast opt-outs, motion & WCAG AA rules |
| [`docs/UX_FLOWS.md`](docs/UX_FLOWS.md) | **What does the user do?** End-to-end journeys, Guest Demo Mode, auth/consent flows, 13 workspace tabs, and loading/empty/error states |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | **How does the system work?** React 19 SPA, URL routes, 6 Contexts/Hooks, SW v4, multi-model AI, 10 specialists, NIH HRA v3 3D Twin, dependency rules & auto-synced inventories |
| [`docs/DATABASE.md`](docs/DATABASE.md) | **What data exists?** Cloud Firestore schema (5 root + 28 user-scoped + 3 developer-agent subcollections), ER diagram, strict `firestore.rules` (Lounge, immutable `auditLogs`, DPDP `erasureRequests`), indexes, `storage.rules`, TTL & governance |
| [`docs/API.md`](docs/API.md) | **How do runtimes communicate?** Cloudflare Edge Worker (32 Worker paths), Scale-to-Zero Cloud Run L4 GPU HAI-DEF (3 services), Cloud Functions v2 (12 triggers), local Express shell, error envelope & API rules |
| [`docs/SECURITY.md`](docs/SECURITY.md) | **What must be protected?** RS256 JWT, Turnstile, Model Armor, Dosing Guard, 8-layer Clinical AI Safety, DPDP Sec 9/12, CSP headers & verified hardening backlog |
| [`docs/CODE_STYLE.md`](docs/CODE_STYLE.md) | **How should code be written?** TypeScript strict mode, naming, folder boundaries, React lazy loading, Recharts `h-[300px]` & Pretext rules |
| [`docs/TESTING.md`](docs/TESTING.md) | **How do we prove it works?** Testing pyramid, auto-synced test suite inventory, Firestore Emulator rules, Playwright E2E & DoD |
| [`docs/AGENTS.md`](docs/AGENTS.md) | **How should AI agents operate?** Full operating rulebook, workflow, auth/viewport/clinical invariants & conflict handling |

### Operations, Resilience & Evolution (`docs/`)
| Document | Scope |
| --- | --- |
| [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md) | Local setup, `VITE_*` public vs secret boundaries, and auto-synced environment variables/secrets matrix |
| [`docs/ERROR_HANDLING.md`](docs/ERROR_HANDLING.md) | 4-tier Error Boundaries, HTTP error taxonomy, AI PoP/model failover, SW abort immunity & troubleshooting |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | CI/CD pipeline diagram, auto-synced GitHub Actions matrix, manual Firebase/Wrangler/TTL runbooks & rollback |
| [`docs/OBSERVABILITY.md`](docs/OBSERVABILITY.md) | Zero-PHI logging mandate, GA4/GTM (`G-KKGF16H7CY`), landing telemetry, Firestore audit logs & monitoring thresholds |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Architecture Decision Records (ADRs 001–010) capturing verified technical decisions & historical lessons |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Prioritized NOW / NEXT / LATER / DEFERRED / NOT PLANNED roadmap, security backlog & phased folder refactor plan |
| [`docs/CHANGELOG.md`](docs/CHANGELOG.md) | Release history from v2.0.0 through v3.5.0 (Phases 0–5.3) and Blueprint documentation architecture |

### Deep-Dive Specs, Root Policies & Archive
- **Deep-Dive Specs:** [`docs/specs/LOUNGE_STORAGE_AND_CONSENT.md`](docs/specs/LOUNGE_STORAGE_AND_CONSENT.md) · [`docs/specs/pretext-usage.md`](docs/specs/pretext-usage.md)
- **Root Entrypoints & Graph:** [`README.md`](README.md) · [`AGENTS.md`](AGENTS.md) · [`CLAUDE.md`](CLAUDE.md) · [`SECURITY.md`](SECURITY.md) · [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`GRAPHIFY.md`](GRAPHIFY.md)
- **Archived Legacy Docs:** [`docs/archive/README.md`](docs/archive/README.md) (preserved historical reference only — superseded by `/docs/`)

---

## Live Repository Snapshot (Auto-Synced)

<!-- AUTO-SYNC:START:meta-snapshot -->
| Metric | Verified Value |
| --- | --- |
| Node Runtime & Package | Node `22` (`.nvmrc`) · Root v`2.0.0` · Functions runtime `nodejs22` |
| Core Frontend Stack | React `^19.0.1` · Vite `^6.4.5` · Router `^7.18.5` · Tailwind `^4.1.14` · Three.js `^0.186.1` · Firebase `^12.13.0` |
| Edge Worker (`wrangler.json`) | `aegishealthai-edge` (compat `2026-09-20`, placement `smart`, AI Gateway `aegishealthai`) |
| Frontend Modules (`src/`) | 139 components · 6 contexts · 6 hooks · 82 services |
| Backend & Edge Modules | 1 Express shell (`server.ts`) · 18 Edge Worker modules · 9 Cloud Functions modules (12 Gen 2 triggers) · 3 Cloud Run L4 GPU services (`cloudrun/`) |
| Automated Test Files | 156 Vitest/Playwright test suites across `src/`, `workers/`, and `tests/` |
| CI/CD Workflows (`.github/workflows/`) | 4 active workflow files |
<!-- AUTO-SYNC:END:meta-snapshot -->

---

## High-Level System Architecture

Aegis Health AI operates across **five runtime planes**:
1. **Browser SPA + PWA (`src/`, served by Firebase Hosting `dist/`):** React 19, Vite 6, Tailwind CSS v4, Three.js 3D Digital Twin (`nih-human-anatomy-*.v3.glb`), multi-tab offline Firestore IndexedDB persistence, deterministic clinical engines (`clinicalCalculators.ts`, `labSanityGuard.ts`, `icmrNutritionGuide.ts`, `drugLabEngine.ts`), zero-login `/tools/*` calculators & 6-guide `/blogs` + `/rss.xml`, Home Vitals Quick Log, TxGemma 9B Pharmacy Audit UI, DICOM WADO-RS viewer, GA4 Consent Mode v2, and Service Worker v4.
2. **Cloudflare Edge API Proxy (`workers/aegishealthai-edge` at `api.aegishealthai.co.in`):** Stateless zero-client-secret API gateway handling RS256 Firebase JWT verification, IP/UID rate limiting, Turnstile verification, Model Armor prompt firewall, Vertex AI Gemini 4 (with Context Caching & true SSE streaming), sentence-buffered Specialist Dosing Output Guard, pre-send Indian PHI De-ID, Cloud Healthcare FHIR R4 & DICOMweb (`STOW-RS`/`QIDO-RS`/`WADO-RS`) tenant proxies, NHA ABDM v3 Edge Bridge (`M1`–`M3`), private OIDC routing to Cloud Run L4 GPU HAI-DEF services, Vertex Clinical Search, Cloud TTS (10 Indic languages + `.mp3` export), Ambient Audio Transcription (`Vertex` + Mumbai `Voxtral 24B` fallback), Air Quality, NVIDIA NIM Safety Auditor, AWS Mumbai Bedrock (`ap-south-1` Converse) + Comprehend Medical, and HMAC Lab Webhooks.
3. **Scale-to-Zero Cloud Run NVIDIA L4 GPU Google HAI-DEF Fleet (`cloudrun/` in `asia-southeast1`, `$0/hr` idle):** Three private `--no-allow-unauthenticated --min-instances=0 --max-instances=1 --clear-secrets` GPU microservices authenticated via short-lived Google OIDC JWTs from `aegis-edge-ai`:
   - `aegis-medgemma-l4` (`POST /api/ai/medgemma`): `google/medgemma-2-26B-A4B-it` MoE (`UD-Q4_K_XL` + `mmproj-BF16` on `llama.cpp` CUDA) + deterministic Python calculators
   - `aegis-txgemma-l4` (`POST /api/ai/txgemma`): `google/txgemma-9b-chat` (`Q6_K` on `llama.cpp` CUDA) + deterministic renal/hepatic/CYP3A4/absorption safety flags
   - `aegis-med-encoders-l4` (`POST /api/ai/med-image-triage`, `POST /api/ai/respiratory-screen`): `google/medsiglip-448` + CPU-isolated `google/hear`
4. **Firebase Platform (`aegis-health-app-90697`):** Firebase Auth (Google OAuth, Phone OTP, Email/Password + `beforeUserCreated` OWASP A07 blocker), Cloud Firestore (strict Lounge 180d TTL, immutable `auditLogs`, append-only `homeVitals`, server-only `subscription/main` & `inboundLabReports`, DPDP `erasureRequests` rules), Firebase Storage, Firebase Hosting (`24` prerendered HTML shells + RE2 trailing-slash `301` redirect), and Gen 2 Cloud Functions (`functions/src/` — **12 triggers**: Resend emails, reCAPTCHA v3, founder phone linker, DPDP Sec 12 `requestDpdpErasure`, Razorpay Orders/Verify/Webhook, transactional `redeemLaunchCoupon`, `inboundLabWebhook` in `asia-south1`, and GitHub -> Jules webhook).
5. **Local Development Shell (`server.ts`):** Minimal Express server (`127.0.0.1:3000`) wrapping Vite middleware in dev and static `dist/` in preview; holds **no** production AI/FHIR/clinical API routes (all API calls go cross-origin to `VITE_EDGE_API_URL` or Firebase callables).

```mermaid
flowchart TB
    subgraph Client["Browser SPA & PWA (aegishealthai.co.in — React 19 + Vite 6 + Three.js + SW v4)"]
        Router["React Router v7 (Landing, /tools/*, /blogs, Info/Legal, /dashboard, /demo, ?share=&uid=)"]
        Contexts["6 Contexts: Auth, Toast, Profile, Alerts, Reminders, Theme"]
        Engines["Deterministic Clinical Engines (Calculators, Sanity Guard, ICMR Kitchen, Drug-Lab, Home Vitals, SBAR/OPD PDF)"]
        SafetyClient["Pre-LLM EN/HI/Hinglish Triage + AMIE 5-Stage Intake + Pseudonymiser + Safety Guardrail"]
        Twin3D["3D Digital Twin (Three.js + NIH HRA v3 GLB + Meshopt WASM / raw.glb)"]
        FBClient["Firebase Web SDK (Auth, Offline Persistent Firestore, Storage, Functions Callable)"]
    end

    subgraph Edge["Cloudflare Edge Worker: aegishealthai-edge (api.aegishealthai.co.in — 32 paths)"]
        AuthGate["RS256 Firebase JWT Verify (Google JWKS 6h) + IP/UID Rate Limit + Payload Proto Guard + Turnstile"]
        AIGateway["Cloudflare AI Gateway (aegishealthai: no-log-payload, skip-cache, true SSE)"]
        Armor["Google Cloud Model Armor (asia-south1) + Pre-Send Indian PHI De-ID"]
        Dosing["Specialist Dosing Guard (EN/HI/Hinglish sentence-buffered & Rx output guard)"]
        FHIRProxy["Mumbai FHIR R4 & DICOMweb Proxy (STOW/QIDO/WADO-RS) + NHA ABDM v3 Bridge"]
        CloudSvcs["Cloud TTS + Transcribe + Air Quality + Clinical Search + NIM + Mumbai Bedrock + Comprehend Medical"]
    end

    subgraph CloudRunL4["Scale-to-Zero Cloud Run NVIDIA L4 GPU HAI-DEF (asia-southeast1, $0/hr idle, OIDC IAM)"]
        MedGemma["aegis-medgemma-l4: MedGemma 2 26B-A4B MoE (UD-Q4_K_XL + mmproj-BF16, llama.cpp CUDA)"]
        TxGemma["aegis-txgemma-l4: TxGemma 9B Chat (Q6_K, llama.cpp CUDA + deterministic Rx flags)"]
        MedEncoders["aegis-med-encoders-l4: MedSigLIP-448 (vision triage) + HeAR (respiratory acoustics)"]
    end

    subgraph GCP["Google Cloud & Firebase (aegis-health-app-90697)"]
        Hosting["Firebase Hosting (24 Prerendered SEO Routes + sitemap.xml + rss.xml + RE2 301 + CORP/CSP)"]
        Auth["Firebase Auth + Gen2 beforeUserCreated Blocker"]
        Firestore["Cloud Firestore (firestore.rules: Lounge 180d TTL, immutable auditLogs, homeVitals, inboundLabReports, DPDP)"]
        Storage["Firebase Storage (storage.rules <25MiB, no SVG)"]
        Functions["Cloud Functions v2 (12 triggers: Razorpay, redeemLaunchCoupon, inboundLabWebhook, DPDP, Resend, Auth, Jules)"]
        Vertex["Vertex AI (gemini-4-hydrogen/argon + Context Cache) + Discovery + Mumbai FHIR R4 & DICOM + TTS + AQI"]
    end

    subgraph External["Multi-Cloud Consensus & Clinical Upstreams"]
        AIStudio["Google AI Studio Fallback (generativelanguage.googleapis.com)"]
        NIM["NVIDIA NIM Safety Auditor ($0 Inception, integrate.api.nvidia.com)"]
        Bedrock["AWS Mumbai Bedrock ap-south-1 (Claude Sonnet 4.6, Ergo-1.0, Mistral Large 3, Qwen3-VL, Kimi K2.5, Voxtral) + Comprehend Medical"]
        Resend["Resend Email API (care@aegishealthai.co.in)"]
        PublicMed["NLM RxNav + OpenFDA FAERS/Labels + Razorpay Checkout"]
    end

    Client -- "HTTPS GET /*" --> Hosting
    Client -- "Bearer Firebase JWT + X-Turnstile-Token" --> AuthGate
    AuthGate --> Armor
    Armor --> AIGateway
    Armor -- "OIDC JWT (aegis-edge-ai)" --> MedGemma
    Armor -- "OIDC JWT (aegis-edge-ai)" --> TxGemma
    AuthGate -- "OIDC JWT (aegis-edge-ai)" --> MedEncoders
    AIGateway -- "Primary OAuth2 SA" --> Vertex
    AIGateway -. "Secondary fallback" .-> AIStudio
    Vertex --> Dosing
    TxGemma --> Dosing
    MedGemma --> Dosing
    AuthGate --> FHIRProxy --> Vertex
    AuthGate --> CloudSvcs
    CloudSvcs --> Vertex
    CloudSvcs --> NIM
    CloudSvcs --> Bedrock
    FBClient --> Auth
    FBClient --> Firestore
    FBClient --> Storage
    FBClient --> Functions
    Functions --> Resend
    Engines --> PublicMed
```

---

## Quick Start for Developers

**Prerequisite:** Node.js `22` (pinned in `.nvmrc`)

```bash
# 1. Install root dependencies
npm ci

# 2. Copy public env template (NEVER place server secrets in VITE_*)
cp .env.example .env.local

# 3. Start local full-stack Vite + Express shell on http://127.0.0.1:3000
#    (AI / FHIR / Search / TTS calls route to VITE_EDGE_API_URL)
npm run dev
```

### Core Verification, Test & Auto-Sync Commands

```bash
npm run lint          # TypeScript check (tsc --noEmit)
npm test              # Full Vitest unit, stress & Worker test suite (154 active suites)
npm run test:rules    # Firestore Security Rules suite via Firebase Emulator (25 tests)
npm run build         # prebuild secret guard -> vite build -> postbuild 24-route prerender + dist secret scan
npm run check:secrets # Standalone src/ + dist/ secret scan
npm run docs:sync     # Deterministically regenerate all auto-synced manual tables
npm run docs:check    # Verify zero documentation drift (CI gate)
npm run graphify      # Regenerate full-stack GRAPHIFY.md AST sitemap (SPA + Edge + Functions + Cloud Run GPU)
node evals/run-eval.mjs --mode offline  # 30-case deterministic Indian clinical benchmark (₹0)

# Cloud Functions build
npm --prefix functions ci && npm --prefix functions run build

# Cloudflare Edge Worker deploy (manual via Wrangler)
cd workers/aegishealthai-edge && npx --no-install wrangler deploy

# Scale-to-Zero Cloud Run NVIDIA L4 GPU HAI-DEF microservices (asia-southeast1, $0/hr idle)
./cloudrun/medgemma/deploy.sh asia-southeast1 26b-baked
./cloudrun/txgemma/deploy.sh asia-southeast1
./cloudrun/med-encoders/deploy.sh asia-southeast1 baked
```

---

## Auto-Update Documentation System (`scripts/sync-docs.mjs`)

Auto-synced blocks (`<!-- AUTO-SYNC:START:<id> -->` ... `<!-- AUTO-SYNC:END:<id> -->`) are deterministically maintained by [`scripts/sync-docs.mjs`](scripts/sync-docs.mjs), local Git pre-commit hooks (`.pre-commit-config.yaml`), and GitHub Actions (`.github/workflows/docs-auto-sync.yml`):

| Block ID | Target Document | Extracted Directly From |
| --- | --- | --- |
| `meta-snapshot` | `DEVELOPER_GUIDE.md` | `package.json`, `functions/package.json`, `.nvmrc`, `wrangler.json`, module & test counts |
| `services-inventory` | `docs/ARCHITECTURE.md` | `src/context/`, `src/hooks/`, `src/lib/`, `src/services/` |
| `scripts-table` | `docs/ARCHITECTURE.md` | Root `package.json` & `functions/package.json` scripts |
| `firestore-rules-matrix` | `docs/DATABASE.md` | `firestore.rules`, `firestore.indexes.json`, `storage.rules` |
| `api-routes-matrix` | `docs/API.md` | `workers/aegishealthai-edge/wrangler.json` + `src/index.ts`, `functions/src/` |
| `hosting-config-matrix` | `docs/SECURITY.md` | `firebase.json` rewrites, cache headers & CSP headers |
| `env-inventory` | `docs/ENVIRONMENT.md` | `.env.example`, `src/` `VITE_*`, Worker `Env`/`wrangler.json`, `functions/src/`, workflows (never reads `.env`) |
| `workflows-matrix` | `docs/DEPLOYMENT.md` | `.github/workflows/*.yml` |
| `test-inventory` | `docs/TESTING.md` | `src/`, `workers/`, `tests/` automated test files |

---

## Important Corrections vs Archived Legacy Docs (`docs/archive/`)

During the full codebase audit, older root markdown files (now archived under [`docs/archive/`](docs/archive/README.md)) were found to have drifted from the live implementation. Always treat **`DEVELOPER_GUIDE.md` + `docs/*.md`** and the live source code as authoritative:

| Legacy Doc Claim | Verified Live Codebase Reality |
| --- | --- |
| `ARCHITECTURE.md`: Gemini routes exclusively to AI Studio (`gemini-3.6-flash` / `3.1-pro-preview`) | `src/lib/geminiClient.ts` normalizes all Flash/Pro aliases to **`gemini-4-hydrogen`** and **`gemini-4-argon`**; Edge Worker routes **primary to Google Cloud Vertex AI** (`GCP_VERTEX_SA_JSON`) with AI Studio as secondary fallback. |
| `ARCHITECTURE.md`: Dashboard requires login; Worker has `/api/edge-status` and 3 CORS origins | `src/App.tsx` `ProtectedRoute` is pass-through so `/dashboard`, `/demo`, and `/tools` open in **Guest Demo Mode**; Worker serves `/api/health` (`20` readiness flags, not `/api/edge-status`), has **6 CORS origins**, and exposes **32 route path literals** including HAI-DEF (`MedGemma 2`, `TxGemma 9B`, `MedSigLIP-448`, `HeAR`), FHIR R4, DICOMweb + WADO-RS, ABDM v3, Clinical Search, TTS/Transcribe, Air Quality, NIM, Mumbai Bedrock, Comprehend Medical, Turnstile, and Lab Webhooks. |
| `ARCHITECTURE.md`: `authDomain` must stay `firebaseapp.com` | `src/lib/firebase/config.ts:13-21` dynamically sets `authDomain` to **`aegishealthai.co.in`** on the custom apex domain. |
| `DEVELOPMENT.md`: 3 contexts; mock `GoogleGenAI` | `src/context/` has **6 contexts**; SPA never instantiates `GoogleGenAI` directly (tests use `__setGeminiFetchForTests` or mock `getAI()`). |
| `DEPLOYMENT.md`: Only `firebase deploy` | Production spans **Firebase Hosting + Cloud Functions + Firestore/Storage rules + GCP Secret Manager + 3 Scale-to-Zero Cloud Run L4 GPU HAI-DEF services + Cloudflare Edge Worker (`wrangler`) + Firestore TTL policy**. |
| `workers/aegishealthai-edge/DEPLOY.md`: `workers_dev: true` | `wrangler.json:11` explicitly disables `workers_dev: false` and `preview_urls: false`. |

---

## Common Developer Tasks

| Task | Key Files | Verification |
| --- | --- | --- |
| Add/modify an Edge Worker API route | `workers/aegishealthai-edge/src/index.ts`, `wrangler.json`, `workers/aegishealthai-edge/src/__tests__/` | `npx vitest run workers/aegishealthai-edge` + `npm run docs:sync` |
| Add a new Firestore collection or change access rules | `firestore.rules`, `firestore.indexes.json`, `tests/rules/firestore.rules.test.ts` | `npm run test:rules` + `npm run docs:sync` |
| Update Specialist Lounge persona or clinical guideline | `src/services/ai/specialists/*.ts`, `src/services/clinical/sourceGroundedService.ts` | `npx vitest run src/services/ai/specialists` |
| Update 3D anatomy GLB assets | `scripts/build-nih-anatomy-glb.mjs`, `public/models/*.v3.glb` (bump version suffix to bust immutable cache!), `src/lib/three/anatomy.ts` | `npx vitest run src/components/Dashboard/__tests__/ThreeBodyScanner3D.test.tsx` |
| Add a new prerendered SEO route | `scripts/prerender-routes.mjs`, `firebase.json` (`hosting.rewrites`), `src/App.tsx` | `npm run build` + `npm run docs:sync` |
| Update Cloud Functions (email/auth/payments/webhooks) | `functions/src/*.ts` | `npm --prefix functions run build` + `npm run docs:sync` |
| Deploy or update Cloud Run L4 GPU HAI-DEF services | `cloudrun/medgemma/`, `cloudrun/txgemma/`, `cloudrun/med-encoders/` | `python3 -m py_compile cloudrun/*/app.py` + `./cloudrun/<svc>/deploy.sh` + live `403` unauth & OIDC probe |
| Run offline Indian clinical safety benchmark | `evals/run-eval.mjs`, `evals/golden/indian_clinical_cases.json` | `node evals/run-eval.mjs --mode offline` (`30/30` passing) |
| Keep Developer Guide & Graphify synced after edits | Automatic on `git commit` & `main` push, or run `npm run docs:sync && npm run graphify` | `npm run docs:check` |

# Frontend, AI Engine, Clinical Services & 3D Digital Twin Architecture — `Aegis-health-ai-`

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`DECISIONS.md`](DECISIONS.md) · [`DATABASE.md`](DATABASE.md) · [`API.md`](API.md) · [`ERROR_HANDLING.md`](ERROR_HANDLING.md) · [`specs/pretext-usage.md`](specs/pretext-usage.md)

---

## 1. Application Shell, Build & URL Routing

### 1.1 Entry Shell & Build Pipeline
- **Stack:** React `19.0.1`, TypeScript `~5.8.2`, Vite `6.4.5`, Tailwind CSS `4.1.14`, React Router v7, Firebase JS SDK `12.13.0`, Three.js `0.186.1`, Recharts `3.8.1`, Zod `4.6.6`, DOMPurify `3.4.16`.
- **`index.html`:** Defaults `<html lang="en" class="dark">`, executes pre-hydration theme sync from `localStorage["theme"]` before React mounts, loads Satoshi font (Fontshare), registers `/manifest.json` and GA4 (`G-KKGF16H7CY`), embeds Schema.org JSON-LD `@graph` (`Organization`, `SoftwareApplication`, `WebSite`, `MedicalOrganization`, `FAQPage`), and provides a static `<main>` SEO fallback inside `#root`.
- **`vite.config.ts`:** Strips any ambient `VITE_.*(SECRET|TOKEN|BEARER|PRIVATE|PASSWORD)` env vars before build, injects `GOOGLE_MAPS_PLATFORM_KEY` / `VITE_GOOGLE_MAPS_PLATFORM_KEY` and `VERSION: "3.4.17"` via `define`, disables sourcemaps (`sourcemap: false`), and configures no manual Rollup chunks or dev proxy.
- **`postbuild` Pipeline (`package.json:10`):**
  1. `node scripts/prerender-routes.mjs` — generates 12 static SEO HTML shells in `dist/` matching `firebase.json` rewrites.
  2. `node scripts/check-client-env.mjs --dist` — verifies zero secret patterns leaked into `dist/`.

### 1.2 Exact URL Routes (`src/App.tsx:63-90` & `firebase.json:11-64`)
| Path(s) | Target Component | Loading | Auth / Access Behavior |
| --- | --- | --- | --- |
| `/` | `PublicLandingPageRoute` -> `LandingPage` | Eager | If `location.hash` matches one of 10 `WORKSPACE_HASHES` (`#home`, `#upload`, `#reports`, `#trends`, `#sbar`, `#specialist`, `#medications`, `#settings`, `#profile`, `#admin`), redirects to `/dashboard${hash}`. If authenticated, redirects to `/dashboard`. Otherwise renders `LandingPage`. |
| `/dashboard`, `/demo`, `*` | `ProtectedRoute` -> `MainApp` | Lazy | `ProtectedRoute` (`src/App.tsx:17-19`) is intentionally pass-through: unauthenticated visitors enter **Guest Demonstration Mode** pre-loaded with synthetic `DEMO_PROFILE` (Aarav Sharma, 38M) & `DEMO_PAEDIATRIC_PROFILE` (Vihaan Sharma, 10M). |
| `/how-it-works`, `/how-it-works.html` | `HowItWorks` | Lazy | Public + prerendered SEO HTML |
| `/about`, `/about.html` | `AboutUs` | Lazy | Public + prerendered SEO HTML |
| `/security`, `/security.html` | `SecurityFirst` | Lazy | Public + prerendered SEO HTML |
| `/blog-hba1c`, `/blog-hba1c.html` | `BlogHbA1c` | Lazy | Public + prerendered SEO HTML |
| `/blog-cbc`, `/blog-cbc.html` | `BlogCBC` | Lazy | Public + prerendered SEO HTML |
| `/engineering-playbook`, `/engineering-playbook.html` | `EngineeringPlaybook` | Lazy | Public + prerendered SEO HTML |
| `/privacy-policy`, `/terms-of-service` | `PrivacyPolicy`, `TermsOfService` | Lazy | Public + prerendered SEO HTML |
| `/dashboard?share=<id>&uid=<uid>` (or `/demo?...`, `*`) | `SharedProfile` (short-circuit inside `MainApp.tsx:292-298`) | Lazy | **No `/share/:id` route exists.** `src/services/export/qrCodeService.ts:33` emits `${baseUrl}/dashboard?share=...&uid=...` so `MainApp`'s `SharedProfile` handler mounts directly even when unauthenticated. (External reads of `users/{uid}/shares/*` remain intentionally owner/admin-only in `firestore.rules:155-158` until a token-scoped share-read Cloud Function is added.) |

### 1.3 Workspace Tabs, Navigation & Error Boundaries
- **13 Workspace Tabs (`src/MainApp.tsx:89-103`):** `home`, `upload`, `reports`, `trends`, `sbar`, `specialist`, `medications`, `settings`, `profile`, `admin`, `family`, `caremap`, `calendar` (synced to URL hash `#tab` and initial `?tab=`).
  - `admin` tab is gated in UI to `normalizeEmail(user?.email) === "dhurianiket@gmail.com"` (and enforced in Firestore via custom claim `request.auth.token.admin == true`).
  - Authenticated non-reviewer users with `isConsentGranted === false || null` are gated by `ConsentScreen` (`reviewer@aegishealthai.co.in` and `dhurianiket@gmail.com` bypass).
  - Global shortcuts: `Cmd+K` / `Ctrl+K` toggles `ClinicalProtocolSearchModal`; `Escape` closes active workspace modals (`MainApp.tsx:237-257`), and `ClinicalProtocolSearchModal.tsx:219-233` handles two-step `Escape` (collapses an open protocol detail drawer first, then closes the Spotlight modal).
  - Note: Selecting `sbar` renders `<ClinicalHandover />` in main content and also triggers `<SBARPreview isOpen={true} />` (`MainApp.tsx:793`). `SBARPreview.tsx:52-91` exports `normalizeSbarInput()` so it seamlessly accepts both raw markdown SBAR strings and structured `SBARStructuredInput` objects (such as Guest Demo Mode's `DEMO_SBAR`).
- **Desktop Sidebar vs Mobile Dock (`src/components/Header/AppNav.tsx`):**
  - Desktop (`md:flex w-64`): All workspace tabs + `Aura AI` chat modal trigger + NVIDIA Inception footer badge.
  - Mobile Bottom Dock: 6 buttons (`Home`, `Reports`, FAB `Upload`, `Trends`, `Aura AI`, `More` with incomplete-profile red dot) + `More` BottomSheet (includes `Family Hub` at `AppNav.tsx:300-308`).
- **4-Tier Error Boundary Hierarchy:**
  1. `GlobalErrorBoundary` (`src/main.tsx:13-30`) — root fallback with manual reload.
  2. `ErrorBoundary` (`src/components/ErrorBoundary.tsx`) — wraps tab container in `MainApp`, auto-reloads once on dynamic chunk error via `sessionStorage["aegis_reloaded_from_chunk_error"]`.
  3. `SectionErrorBoundary` (`src/components/ui/SectionErrorBoundary.tsx`) — isolates every individual workspace tab.
  4. `AIErrorBoundary` (`src/components/ui/AIErrorBoundary.tsx`) — isolates `SBARPreview` and `ChatCoach` with React `key` reset (`sbarKey` / `chatKey`).

---

## 2. React Context Hierarchy, Hooks & Theme Architecture

```mermaid
flowchart TD
    Root["StrictMode -> GlobalErrorBoundary -> BrowserRouter"] --> Auth["AuthProvider (Firebase Auth, OAuth/OTP/Email, 6s botSafetyTimer)"]
    Auth --> Toast["ToastProvider (3s auto-dismiss portal)"]
    Toast --> Profile["ProfileProvider (onSnapshot users/uid/profiles OR Guest Demo Profiles)"]
    Profile --> Alerts["AlertsProvider (30d filtered alerts + localStorage dismissedIds)"]
    Alerts --> Reminders["RemindersProvider (currently stubbed empty appointments array)"]
    Reminders --> Theme["ThemeProvider (?theme -> localStorage -> 'dark' + cross-tab sync)"]
    Theme --> App["src/App.tsx"]
```

### Key Custom Hooks (`src/hooks/`)
- **`clinicalContextScope.ts` & `useClinicalContext.ts` (Fail-Closed Family Isolation):**
  - Account-level collections (`users/{uid}/medications`, `users/{uid}/documents`) support multi-profile families without leaking data across members.
  - `resolvePrimaryProfileId(profiles)` deterministically picks the sole/earliest/`"Myself"` profile or returns `null` when ambiguous (fail-closed: legacy untagged records without `profileId` are hidden from all profiles when ambiguous).
  - Secondary profiles query Firestore server-side with `where('profileId', '==', profileId)`. On listener error, state resets to `[]` (never falls back to unscoped queries).
  - `scopeInteractionsToMedications` requires **both** `rxcuiA` and `rxcuiB` to belong to the active profile's scoped medications.
  - Evaluates `evaluateDrugLabContraindications(medications, labBiomarkers)`, fetches optional Google Form intake answers, computes BMI, and exports deduplicated `supplementaryContext` for Specialist Lounge.
- **`useWearableTelemetry.ts` (Zero-Fake-Vitals Invariant):** Subscribes to `users/{uid}/wearableTelemetry` and strips/deletes synthetic `telemetry-*`/`mock-*`/`demo-*` records or disconnected provider docs so unconnected users see `null` (`--`).
- **`useCoach.ts`:** Loads RAG `getPatientContext`, detects summary trigger phrases, streams `getCoachResponse`, and runs post-stream `runSafetyCheck(assistantContent, { isMinor })` (`useCoach.ts:90-91`, enforcing DPDP Act 2023 Sec 9 paediatric notices and India `112`/`108` emergency disclaimers).
- **`useGraphicsTier.ts`:** Returns `Tier 0` (no WebGL), `Tier 1` (WebGL with reduced motion / `saveData` / slow network / `<=4` cores / `<=4GB` RAM), or `Tier 2` (full 3D IBL + particles). Never downgrades WebGL devices to 2D.
- **`useTurnstile.ts`:** Lazily loads `challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` and registers the global token provider consumed by `geminiClient.ts`.
- **Theme Contrast Opt-Outs (`src/index.css:789-868`):**
  - `.dark` enforces WCAG AA `#cbd5e1` on `.text-slate-400..800` **except** inside `[data-light-surface]` (e.g., white paper Raw Lab PDF preview in `ProblemReveal.tsx:418`).
  - Light mode darkens pastel text utilities **except** inside `[data-landing-dark="true"]` (dark-canvas landing and info pages).

---

## 3. PWA Service Worker v4 & Offline Architecture

```mermaid
flowchart LR
    Req["Browser Fetch Event (public/sw.js — Cache: aegis-health-ai-v4)"] --> Origin{"Same-Origin GET?"}
    Origin -- "No" --> Bypass["Pass Through to Network"]
    Origin -- "Yes" --> Excl{"/__/*, /api/*, /models/*, /audio/*, */auth/*?"}
    Excl -- "Yes" --> Bypass
    Excl -- "No" --> Nav{"request.mode == 'navigate'?"}
    Nav -- "Yes" --> NetFirst["Network-First -> Update Cache -> Cache Match -> '/' -> 503 Offline"]
    Nav -- "No" --> SWR["Stale-While-Revalidate -> Background Refresh -> 408 Benign Fallback"]
```

- **Registration (`src/lib/pwa.ts`):** Registers `/sw.js` in production on `window.load` and emits `aegis:pwa-update-available` on updates.
- **Offline Data (`src/lib/firebase/config.ts:79-89`):** Firestore initializes with `persistentLocalCache({ tabManager: persistentMultipleTabManager() })` + `experimentalAutoDetectLongPolling: true`.
- **Offline UI:** `OfflineIndicator.tsx` displays network status; `PWAInstallPrompt.tsx` handles `beforeinstallprompt` + iOS Safari Share-sheet guide (7-day dismissal cooldown).

---

## 4. Multi-Model AI & 10-Specialist Clinical Engine

```mermaid
flowchart LR
    subgraph ClientAI["Client AI Services (src/lib/geminiClient.ts & src/services/ai/)"]
        Upload["extractMedicalReports / extractLabData (Hydrogen -> Argon escalation)"]
        Quorum["consensusExtractionService (2-of-3 Quorum: Gemini + NIM + Bedrock)"]
        Coach["Aura AI Coach (coachService.ts: Argon chat / Hydrogen summary)"]
        Lounge["10-Specialist Lounge (loungeModelConfig: Hydrogen chat 1536tok / Argon summary 3072tok)"]
        Context["contextService.ts (7-collection RAG, triage turns excluded)"]
    end

    subgraph EdgeAI["Cloudflare Edge Worker (api.aegishealthai.co.in)"]
        GenRoute["POST /api/ai/generate (JWT + Turnstile + Model Armor + Dosing Guard)"]
        NIMRoute["POST /api/ai/nim (JWT + Rate Limit)"]
        BedrockRoute["POST /api/ai/bedrock & /api/bedrock/converse (JWT + Rate Limit)"]
    end

    subgraph Models["Cloud Model Providers"]
        Vertex["Primary: Google Vertex AI (gemini-4-hydrogen / gemini-4-argon) via CF AI Gateway"]
        Studio["Fallback: Google AI Studio (v1beta) via CF AI Gateway"]
        Nvidia["NVIDIA NIM (nvidia/nemotron-3.5-bolt-e4b, optional)"]
        AWS["AWS Bedrock Mantle (us-east-1, OpenAI-compatible, optional)"]
    end

    Upload --> GenRoute
    Coach --> GenRoute
    Lounge --> GenRoute
    Context --> Coach
    Context --> Lounge
    Quorum --> NIMRoute --> Nvidia
    Quorum --> BedrockRoute --> AWS
    GenRoute --> Vertex
    Vertex -. "403/404/5xx failover" .-> Studio
```

### 4.1 Model Normalization & Failover (`src/lib/geminiClient.ts`)
- All legacy Flash aliases (`gemini-3.8-flash` .. `1.5-flash`) normalize to **`gemini-4-hydrogen`**; Pro aliases (`3.1-pro-preview`, `2.5-pro`, `1.5-pro`) normalize to **`gemini-4-argon`**.
- `callEdgeWithPoPRetry` retries up to 3 times on `502`/`504`/network errors; `generateWithFallback` swaps bidirectionally between `gemini-4-hydrogen` and `gemini-4-argon` on `502`/`503`/`504`/`404`.
- Note: `generateContentStream` / `chat.sendMessageStream` currently polyfill streaming via `streamAsSingleChunk` (awaits full JSON edge response and yields 1 chunk).

### 4.2 All 10 Specialist Lounge AI Health Information Guides (`src/services/ai/specialists/`)
Every guide carries the `(AI)` suffix (India Telemedicine Practice Guidelines 2020 cl. 5.4) and prepends `SAFETY_CORE` verbatim via `withSafetyCore()`:

| `SpecialistId` | Display Name | Curated Clinical Guidelines (`sourceGroundedService.ts`) |
| --- | --- | --- |
| `cardiologist` | Heart Health Guide (AI) | IHCI/ICMR 2024, CSI Lipid 2024, ACC/AHA 2024, ESC 2025 |
| `endocrinologist` | Diabetes & Thyroid Guide (AI) | RSSDI 2024, ICMR T2D STW, ADA Standards of Care 2025 |
| `neurologist` | Brain & Nerve Health Guide (AI) | ICMR Stroke STW, AAN 2024 |
| `gastroenterologist` | Digestive & Liver Health Guide (AI) | ISG MASLD 2024, ICMR GERD STW, ACG/AGA 2024 |
| `pulmonologist` | Lung & Breathing Guide (AI) | ICMR Asthma/COPD STW, GOLD 2025, ATS/ERS 2024 |
| `nephrologist` | Kidney Health Guide (AI) | ICMR CKD STW, KDIGO 2024 |
| `psychiatrist` | Mental Wellbeing Guide (AI) | Tele-MANAS/NMHP 2024, APA/DSM-5-TR 2024 |
| `dermatologist` | Skin Health Guide (AI) | IADVL 2024, AAD 2024 |
| `orthopedist` | Bone & Joint Health Guide (AI) | IOA/ICMR STW 2024, AAOS 2024 |
| `oncologist` | Cancer Care Information Guide (AI) | NCG India 2024, NCCN 2025 |

### 4.3 Provider Wiring Notes (Verified in Code)
- **Vertex AI + AI Studio Fallback:** Live primary/secondary inference path for extraction, SBAR, Aura Coach, Specialist Lounge, entity extraction, and shared genetic risk analysis.
- **NVIDIA NIM (`nvidiaNimService.ts`):** Live when `NVIDIA_NIM_API_KEY` is configured on the Edge Worker (used by `consensusExtractionService` and `biochemicalClashService`). Note: `specialistConsensus.ts` and `indicAmbientScribeService.ts` are implemented and unit-tested, but currently have zero UI callers.
- **AWS Bedrock Mantle (`bedrockService.ts`):** Optional when `BEDROCK_MANTLE_API_KEY` is set. Browser calls from `converseBedrock()` (`bedrockService.ts:232-248`) map directly to the Edge Worker's OpenAI-compatible Mantle contract (`{ model, messages, temperature, max_tokens }`), and `extractBedrockText()` (`L132-148`) parses both OpenAI `choices[0].message.content` and native Bedrock Converse response shapes. `generateBedrockChat()` is invoked by `evaluateClinicalConsensus()` (`L531`).

---

## 5. Core Clinical & Integration Services (Live vs Deterministic vs Simulated)

| Category | Services | Live Production / Deterministic / Simulated Reality |
| --- | --- | --- |
| **Live GCP Edge APIs** | `cloudFhirService.ts`, `clinicalSearchService.ts`, `regionalVoiceService.ts`, `environmentHealthService.ts` | Live Firebase-JWT-authenticated routes on `aegishealthai-edge` backed by Cloud Healthcare FHIR R4 (`asia-south1`), Vertex AI Discovery Engine (`aegis-clinical-search`), Google Cloud TTS (10 Indian languages, browser `speechSynthesis` fallback), and Google Air Quality API. |
| **Live Public Clinical APIs** | `drugInteractionService.ts` | Live HTTP calls (1.5s timeout + `localStorage` cache) to NLM RxNav (`rxnav.nlm.nih.gov`) and OpenFDA (`api.fda.gov`), backed by curated RxCUI & 8-drug FDA fallback + optional NIM biochemical clash. |
| **Deterministic Clinical Engines** | `biometricDiagnosticEngine.ts`, `organHealthService.ts`, `biomarkerTrajectoryService.ts`, `drugLabEngine.ts`, `foodInteractionService.ts`, `fhirService.ts`, `snomedService.ts`, `sourceGroundedService.ts` | 100% deterministic client-side computation: 6-organ scoring, OLS+EMA +30/+60/+90d trajectories, 6 drug-lab contraindication rules across 7 drug classes, 6 Indian-diet food-drug rules, 60+ LOINC + 14 SNOMED FHIR R4 bundle exporter, and 24 clinical guidelines. |
| **PDF & Document Exporters** | `pdfExportService.ts`, `opdConsultationPdfService.ts`, `phlebotomyRequisitionPdfService.ts`, `sbarGenerationService.ts` | Client-side `jsPDF` + `html-to-image` (DOMPurify/native `setHTML` sanitized OPD cards with ABDM Scan & Share QR; vector phlebotomy slips; Firestore-cached SBAR `v2.1`). |
| **Hybrid (Real Parser + Simulated Sync)** | `wearableService.ts`, `healthSyncService.ts` | **Real:** Web Bluetooth GATT (`heart_rate`, `health_thermometer`, `battery_service`) + bounded 512 KB ReDoS-safe Apple Health XML/JSON & Google Health JSON file parsers persisted to Firestore. **Simulated:** `syncAppleHealth()` / `syncGoogleHealth()` cloud buttons generate local in-range readings (no HealthKit/Health Connect OAuth SDK). |
| **Client-Side Sandbox / Simulated** | `abdmService.ts`, `labBookingService.ts` | **ABDM (`integrations/abdmService.ts`):** Simulated M1/M2/M3 flows persisted in `sessionStorage`/`localStorage` (zero live NHA calls). **Lab Booking (`integrations/labBookingService.ts`):** Static 6-package catalog + local WebCrypto booking IDs (no live partner dispatch API yet; inbound `/api/integrations/lab/webhook` exists as a signed stub on the Edge Worker). |
| **Billing & Beta Quota** | `razorpayService.ts`, `couponService.ts`, `usageService.ts` | Loads live `checkout.razorpay.com/v1/checkout.js` (note: `PricingModal.tsx:72` creates client-side `orderId` without server Razorpay Orders API or server-side HMAC verification). `usageService.ts` currently grants `allowed: true, limit: Infinity` under Early Access Beta. |

---

## 6. 3D Digital Twin & WebGL Graphics Pipeline

```mermaid
flowchart LR
    Trigger["Landing BodyAtlas3D OR Dashboard ThreeBodyScanner3D"] --> Tier["useGraphicsTier() (Tier 0 / 1 / 2 + prefers-reduced-motion)"]
    Tier --> LoadGLB["GLTFLoader -> /models/nih-human-anatomy-{male|female}.v3.glb (221-231 KB, Meshopt)"]
    LoadGLB -- "WASM OK ('wasm-unsafe-eval' CSP, 2.5s timeout)" --> Dequant["extractNormalizedGeometry() (Float32 positions + normals)"]
    LoadGLB -. "WASM blocked (e.g. iOS Lockdown Mode)" .-> RawGLB["Fallback: .v3.raw.glb (801-838 KB uncompressed)"]
    RawGLB --> Dequant
    Dequant --> Scene["Three.js Scene: Custom GLSL Fresnel X-Ray Body Shell + 10 Organ Meshes"]
    Scene --> Phys["Physiological Animation: computeCardiacPulse(bpm) + computeBreathScale()"]
    Scene --> Proj["Imperative DOM Ref Projection (6 Biomarker Callouts / 0 React re-renders)"]
    Scene --> Vis["IntersectionObserver + visibilitychange -> Auto-Pause offscreen"]
```

- **Versioned NIH HRA (CC BY 4.0) Assets (`src/lib/three/anatomy.ts`, `public/models/`):**
  - Male: `nih-human-anatomy-male.v3.glb` (221 KB) + `nih-human-anatomy-male.v3.raw.glb` (801 KB).
  - Female: `nih-human-anatomy-female.v3.glb` (231 KB) + `nih-human-anatomy-female.v3.raw.glb` (838 KB).
  - `*.glb` is served with `max-age=31536000, immutable` (`firebase.json:75-83`) and bypassed by `/sw.js:59`, so every geometry change must bump the `.vN` filename suffix.
- **10 Interactive Organ Meshes (`ANATOMICAL_ORGAN_MAP`):** `brain` (hematology/B12), `heart` (cardiovascular), `lungs` (pulmonary), `liver` (hepatic), `pancreas` (metabolic), `kidney_left` & `kidney_right` (renal), `spleen` (hematology), `uterus` (metabolic, female GLB), `vasculature` (hematology) + `body_shell` custom GLSL Fresnel X-Ray Aurora shader.
- **Dashboard (`ThreeBodyScanner3D.tsx`) vs Landing (`BodyAtlas3D.tsx`):**
  - Dashboard supports `3d-webgl` (default, keyed `<canvas key="scanner-canvas-${anatomySex}">` to prevent WebKit context reuse failures, Twin Pro studio IBL on non-touch desktop, rose/amber emissive alerts for critical/warning organs) and `coronal-slice` 2D interactive SVG toggle.
  - Landing (`BodyAtlas3D.tsx`) hydrates immediately on first `requestAnimationFrame` (no `window.load` stall, no 2D SVG fallback; WebGL errors show `AtlasLoadingOverlay` retry card), projects 6 biomarker pins (`B12`, `Hb`, `LDL`, `ALT`, `HbA1c`, `Cr`) with 18 pre-rendered EN/HI/MR MP3 audio clips (`public/audio/landing/`), and caps DPR at `1.5` (touch) / `1.85` (Tier 2) / `1.25` (Tier 1).

---

## 7. Repository Structure & Dependency Rules

### 7.1 Top-Level Project Layout
```text
Aegis-health-ai-/
├── src/                        # React 19 + Vite 6 + TypeScript SPA
│   ├── components/             # Domain-grouped UI components + ui/ primitives
│   ├── context/                # 6 global React Context providers
│   ├── hooks/                  # Reactive Firestore, WebGL, Turnstile & wearable hooks
│   ├── lib/                    # Firebase SDK, geminiClient, Three.js, Pretext, logger, audit
│   ├── services/               # Domain-grouped services: ai/, billing/, clinical/, export/, integrations/, lounge/, privacy/
│   ├── types/                  # Shared TypeScript interfaces & clinical data models
│   ├── utils/                  # Pure stateless helpers (dates, BMI, trends, analytics, security)
│   └── data/                   # Guest Demo profiles & avatar assets
├── workers/aegishealthai-edge/ # Cloudflare Edge Worker API gateway (16 routes, 7 test suites)
├── functions/src/              # Firebase Cloud Functions Gen 2 (Node 22, 7 triggers)
├── public/                     # Static PWA assets, sw.js v4, NIH HRA v3 GLBs, landing audio
├── tests/                      # Integration specs, Firestore Emulator rules & Playwright E2E
├── scripts/                    # Core engineering scripts + scripts/marketing/ media/social tools
├── docs/                       # 17 canonical Blueprint docs + specs/ + archive/
├── server.ts                   # Minimal local Express + Vite dev/static host (no prod API logic)
├── DEVELOPER_GUIDE.md          # Master technical hub & live codebase snapshot
└── GRAPHIFY.md                 # Auto-generated AST knowledge graph
```

### 7.2 Architectural Dependency Rules (Strictly Enforced)
1. **UI Components → Services/Hooks (Never Direct Raw Edge/SDK Calls):** Components read clinical data via `useClinicalContext` / contexts and call typed services in `src/services/` or `src/lib/`.
2. **Browser AI → `src/lib/geminiClient.ts` → Cloudflare Edge Worker:** Never call Gemini, Vertex AI, FHIR R4, Discovery Engine, or Bedrock directly from the browser with secrets; all production AI/cloud calls route through `aegishealthai-edge` with Firebase RS256 JWT auth.
3. **Fail-Closed Multi-Profile Boundary:** Account-level collections (`medications`, `documents`) must always flow through `clinicalContextScope.ts` (`where('profileId', '==', profileId)` for secondary profiles; fail closed on ambiguity/error).
4. **Runtime Plane Isolation:** `workers/aegishealthai-edge/` and `functions/src/` must never import React, DOM APIs, or browser Firebase SDK modules.
5. **No Vite `manualChunks`:** Code splitting relies strictly on `React.lazy()` in `src/App.tsx` and `src/MainApp.tsx` (see [`DECISIONS.md`](DECISIONS.md#adr-003--route-level-reactlazy-instead-of-vite-manualchunks)).

### 7.3 Key Architectural Decisions & Failure Resilience
- Full technical tradeoffs and historical context: [`DECISIONS.md`](DECISIONS.md) (ADRs 001–010).
- Failure modes, 4-tier Error Boundaries, PoP retry, and fallbacks: [`ERROR_HANDLING.md`](ERROR_HANDLING.md).

---

## 8. Auto-Synced Modules, Contexts, Hooks & Scripts Inventory

### Contexts, Hooks & Core Services
<!-- AUTO-SYNC:START:services-inventory -->
| Module Path | Lines | Primary Exported Symbols |
| --- | --- | --- |
| `src/context/AlertsContext.tsx` | 123 | `AlertsProvider`, `useAlerts` |
| `src/context/AuthContext.tsx` | 333 | `getAccessToken`, `AuthContext`, `AuthProvider`, `useAuth` |
| `src/context/ProfileContext.tsx` | 275 | `Profile`, `ProfileContext`, `ProfileProvider`, `useProfile` |
| `src/context/RemindersContext.tsx` | 57 | `RemindersProvider`, `useReminders` |
| `src/context/ThemeContext.tsx` | 108 | `Theme`, `ThemeProvider`, `useTheme` |
| `src/context/ToastContext.tsx` | 72 | `ToastProvider`, `useToast` |
| `src/hooks/clinicalContextScope.ts` | 206 | `ProfileScopedRecord`, `ProfileLike`, `ScopedMedication`, `ClinicalDocumentData`, +8 more |
| `src/hooks/useClinicalContext.ts` | 251 | `useClinicalContext` |
| `src/hooks/useCoach.ts` | 118 | `useCoach` |
| `src/hooks/useGraphicsTier.ts` | 102 | `GraphicsTier`, `GraphicsEnvironment`, `detectGraphicsTier`, `useGraphicsTier` |
| `src/hooks/useTurnstile.ts` | 217 | `UseTurnstileOptions`, `UseTurnstileReturn`, `useTurnstile` |
| `src/hooks/useWearableTelemetry.ts` | 174 | `UseWearableTelemetryResult`, `useWearableTelemetry` |
| `src/lib/auditLogger.ts` | 25 | `logAuditEvent` |
| `src/lib/authTokenProvider.ts` | 20 | `TokenProvider`, `setAuthTokenProvider`, `hasAuthTokenProvider`, `getAuthToken` |
| `src/lib/firebase/config.ts` | 93 | `appCheck`, `auth`, `db`, `storage`, +2 more |
| `src/lib/firebase/firestore.ts` | 872 | `saveDocument`, `getDocuments`, `getLabHistory`, `getMedications`, +26 more |
| `src/lib/geminiClient.ts` | 862 | `GeminiGenerateConfig`, `GeminiGenerateParams`, `GeminiGenerateResponse`, `isAbortError`, +17 more |
| `src/lib/geminiUtils.ts` | 36 | `Type`, `streamGenerate` |
| `src/lib/landingAnalytics.ts` | 28 | `LandingAnalyticsEvent`, `trackLandingEvent` |
| `src/lib/logger.ts` | 27 | `logger` |
| `src/lib/medicationInteractionDB.ts` | 95 | `InteractionRule`, `DRUG_INTERACTIONS`, `isDuplicateClass`, `MED_CATEGORIES`, +1 more |
| `src/lib/pretext.ts` | 74 | `PretextPrepared`, `prepareText`, `measureHeight`, `measureWidth`, +1 more |
| `src/lib/pwa.ts` | 67 | `registerServiceWorker`, `isStandalone`, `isIOS`, `isAndroid` |
| `src/lib/three/anatomy.ts` | 259 | `AnatomySex`, `NIH_ANATOMY_GLB_PATH`, `NIH_ANATOMY_GLB_FALLBACK_PATH`, `NIH_ANATOMY_MODELS`, +9 more |
| `src/lib/three/atlasEffects.ts` | 313 | `computeCardiacPulse`, `computeBreathScale`, `ProjectedPoint2D`, `projectWorldToScreen`, +5 more |
| `src/lib/turnstileTokenProvider.ts` | 37 | `TurnstileTokenProvider`, `setTurnstileTokenProvider`, `setCachedTurnstileToken`, `hasTurnstileTokenProvider`, +1 more |
| `src/lib/utils.ts` | 16 | `cn`, `formatHealthScore` |
| `src/lib/validation.ts` | 38 | `isRequired`, `isAlphanumeric`, `validateProfileName` |
| `src/services/ai/bedrockService.ts` | 744 | `BEDROCK_MODELS`, `BedrockModelKey`, `BEDROCK_MANTLE_MODELS`, `BedrockMantleModelKey`, +24 more |
| `src/services/ai/biochemicalClashService.ts` | 239 | `CytochromeP450Clash`, `PharmacodynamicSynergy`, `BiochemicalClashAnalysis`, `calculateHeuristicClash`, +1 more |
| `src/services/ai/coachService.ts` | 285 | `COACH_SYSTEM_INSTRUCTION`, `buildCoachPromptAugmentation`, `CoachResponse`, `getCoachResponse` |
| `src/services/ai/consensusExtractionService.ts` | 617 | `resetProviderReadinessCacheForTests`, `ConsensusStatus`, `ConsensusObservation`, `ConsensusPrescription`, +4 more |
| `src/services/ai/contextCacheService.ts` | 103 | `ContextCacheEntry`, `clearVertexContextCacheForTests`, `getOrCreateVertexContextCache` |
| `src/services/ai/contextService.ts` | 466 | `getPatientContext`, `FormatContextOptions`, `formatContextForPrompt` |
| `src/services/ai/entityExtractorService.ts` | 75 | `ExtractedClinicalEntities`, `extractClinicalEntities` |
| `src/services/ai/gemini.ts` | 724 | `SpecialistAnalysisResponse`, `analyzeWithSpecialist`, `generateClinicalSummary`, `ExtractedReportResponse`, +1 more |
| `src/services/ai/geneticService.ts` | 72 | `GeneticRiskAnalysis`, `analyzeSharedRisks` |
| `src/services/ai/haiDefService.ts` | 209 | `HaiDefReadiness`, `TxGemmaDeterministicFlag`, `TxGemmaPharmacologyResponse`, `MedGemmaAuditResponse`, +8 more |
| `src/services/ai/indicAmbientScribeService.ts` | 406 | `IndicSoapNotes`, `IndicSbarSummary`, `IndicExtractedVitals`, `IndicScribeResult`, +6 more |
| `src/services/ai/modelRegistry.ts` | 71 | `VERTEX_VERIFIED_MODELS`, `BEDROCK_VERIFIED_MODELS`, `NIM_VERIFIED_MODELS`, `modelSupportsTemperature` |
| `src/services/ai/nvidiaNimService.ts` | 202 | `NVIDIA_MODELS`, `NvidiaModelKey`, `DEFAULT_NIM_MODEL`, `DEFAULT_NIM_GATEWAY`, +8 more |
| `src/services/ai/promptFramework.ts` | 660 | `CORE_SYSTEM_PROMPT`, `OUTPUT_FORMAT_JSON`, `LabExtractionSchema`, `LabExtraction`, +16 more |
| `src/services/ai/regionalVoiceService.ts` | 297 | `AudioPlaybackSource`, `IndianLanguageOption`, `INDIAN_LANGUAGES`, `SpeechState`, +1 more |
| `src/services/ai/safety/triage.ts` | 415 | `TriageCategory`, `TriageResult`, `Helpline`, `EMERGENCY_HELPLINES`, +6 more |
| `src/services/ai/safetyGuardrail.ts` | 92 | `SafetyCheckResult`, `SafetyCheckOptions`, `runSafetyCheck` |
| `src/services/ai/specialists/amieIntakeStateMachine.ts` | 534 | `AmieIntakeStage`, `AMIE_STAGE_ORDER`, `AmieRedFlagItem`, `UNIVERSAL_RED_FLAGS`, +14 more |
| `src/services/ai/specialists/cardiologist.ts` | 37 | `getCardiologistPrompt` |
| `src/services/ai/specialists/dermatologist.ts` | 34 | `getDermatologistPrompt` |
| `src/services/ai/specialists/endocrinologist.ts` | 41 | `getEndocrinologistPrompt` |
| `src/services/ai/specialists/gastroenterologist.ts` | 34 | `getGastroenterologistPrompt` |
| `src/services/ai/specialists/index.ts` | 12 | _default / internal_ |
| `src/services/ai/specialists/loungeHistory.ts` | 51 | `LoungeMessage`, `GeminiHistoryItem`, `getTriageMessageIndexes`, `buildLoungeGeminiHistory` |
| `src/services/ai/specialists/loungeModelConfig.ts` | 65 | `LOUNGE_CHAT_MODEL`, `LOUNGE_SUMMARY_MODEL`, `LOUNGE_FALLBACK_MODEL`, `LOUNGE_CHAT_MAX_OUTPUT_TOKENS`, +9 more |
| `src/services/ai/specialists/loungePrompt.ts` | 115 | `LOUNGE_PROMPT_VERSION`, `IncomingReferralNote`, `LoungeSystemInstructionInput`, `LoungePatientDataInput`, +5 more |
| `src/services/ai/specialists/nephrologist.ts` | 37 | `getNephrologistPrompt` |
| `src/services/ai/specialists/neurologist.ts` | 38 | `getNeurologistPrompt` |
| `src/services/ai/specialists/oncologist.ts` | 34 | `getOncologistPrompt` |
| `src/services/ai/specialists/orthopedist.ts` | 36 | `getOrthopedistPrompt` |
| `src/services/ai/specialists/psychiatrist.ts` | 35 | `getPsychiatristPrompt` |
| `src/services/ai/specialists/pulmonologist.ts` | 35 | `getPulmonologistPrompt` |
| `src/services/ai/specialists/referrals.ts` | 56 | `ReferralSuggestion`, `MAX_REFERRAL_REASON_LENGTH`, `stripReferralTags`, `parseReferralSuggestions` |
| `src/services/ai/specialists/safetyCore.ts` | 39 | `PATIENT_DATA_TAG`, `PATIENT_DATA_OPEN`, `PATIENT_DATA_CLOSE`, `SAFETY_CORE`, +1 more |
| `src/services/ai/specialists/specialistConsensus.ts` | 272 | `SpecialistAuditStatus`, `RedFlagEmergencyType`, `SpecialistAuditResult`, `auditSpecialistResponse` |
| `src/services/ai/specialists/specialistFactory.ts` | 131 | `SPECIALISTS`, `getSpecialist`, `getSpecialistSystemPrompt` |
| `src/services/ai/voiceService.ts` | 65 | `VoiceServiceOptions`, `VoiceService` |
| `src/services/billing/couponService.ts` | 181 | `CouponData`, `RedeemCouponResult`, `redeemCoupon` |
| `src/services/billing/razorpayService.ts` | 163 | `RazorpayPlanId`, `PaymentOrder`, `PaymentSuccessResult`, `VerifiedSubscriptionResponse`, +4 more |
| `src/services/billing/usageService.ts` | 634 | `UsageData`, `SubscriptionPlanId`, `UserSubscription`, `getUserSubscription`, +9 more |
| `src/services/cacheService.ts` | 95 | `CachedReport`, `generateSourceHash`, `getCachedReport`, `saveCachedReport` |
| `src/services/clinical/alertService.ts` | 104 | `checkLabResultForAlerts`, `getConsolidatedAlerts` |
| `src/services/clinical/biomarkerTrajectoryService.ts` | 252 | `HistoricalPoint`, `TrajectoryDirection`, `TrajectoryRiskLevel`, `ForecastWindow`, +3 more |
| `src/services/clinical/biometricDiagnosticEngine.ts` | 333 | `MetabolicAdaptation`, `RecoveryOverride`, `ActivityFilter`, `SafetyTriageAlert`, +2 more |
| `src/services/clinical/clinicalCalculators.ts` | 262 | `CalculatorResult`, `calculateEgfrCkdEpi2021`, `calculateFib4`, `calculateHomaIr`, +4 more |
| `src/services/clinical/clinicalSearchService.ts` | 137 | `ClinicalSearchResult`, `ClinicalSearchReference`, `ClinicalSearchResponse`, `ClinicalSearchOptions`, +1 more |
| `src/services/clinical/cloudDicomService.ts` | 204 | `CloudDicomStudy`, `CloudDicomListResponse`, `CloudDicomUploadResult`, `CloudDicomMetadataResponse`, +8 more |
| `src/services/clinical/cloudFhirService.ts` | 163 | `CloudFhirSyncResult`, `CloudFhirStatus`, `CloudFhirDeleteResult`, `CloudFhirRequestOptions`, +3 more |
| `src/services/clinical/drugInteractionService.ts` | 826 | `RxCuiMatch`, `AdverseEventReaction`, `BlackBoxWarning`, `ClinicalCitation`, +9 more |
| `src/services/clinical/drugLabEngine.ts` | 330 | `LabBiomarker`, `DrugLabContraindication`, `BioRegimenSafetySummary`, `isMedInCategory`, +3 more |
| `src/services/clinical/environmentHealthService.ts` | 88 | `AirQualityContext`, `AirQualityRequestOptions`, `fetchLocalAirQuality` |
| `src/services/clinical/fhirService.ts` | 1032 | `FHIRResource`, `FHIRBundle`, `LoincMapping`, `LOINC_DICTIONARY`, +13 more |
| `src/services/clinical/foodInteractionService.ts` | 151 | `FoodSeverity`, `FoodContraindicationRule`, `DetectedFoodInteraction`, `FOOD_RULES`, +1 more |
| `src/services/clinical/healthSyncService.ts` | 468 | `HealthProvider`, `HealthProviderConfig`, `HealthSyncState`, `SyncResult`, +10 more |
| `src/services/clinical/icmrNutritionGuide.ts` | 206 | `IndianNutritionGuidanceCard`, `FlaggedBiomarkerInput`, `ICMR_NUTRITION_DISCLAIMER`, `getIcmrNutritionGuidanceForMarkers` |
| `src/services/clinical/labSanityGuard.ts` | 227 | `SanityGuardSeverity`, `SanityGuardFinding`, `SanityReportMarker`, `SanityReportSnapshot`, +2 more |
| `src/services/clinical/medicationCheckService.ts` | 64 | `checkMedicationInteractions` |
| `src/services/clinical/medicationService.ts` | 121 | `lookupRxCUI`, `checkInteractions`, `getActiveMedications`, `getInteractions`, +1 more |
| `src/services/clinical/organHealthService.ts` | 250 | `OrganSystemKey`, `OrganHealthStatus`, `OrganSystemScore`, `OrganHealthOverview`, +2 more |
| `src/services/clinical/snomedService.ts` | 224 | `SnomedConcept`, `RemoteNormalizedConcept`, `RemoteOntologyResult`, `SNOMED_DICTIONARY`, +6 more |
| `src/services/clinical/sourceGroundedService.ts` | 674 | `MedicalSource`, `getSourceForMarker`, `UrgencyInfo`, `getUrgencyAndNextStep`, +4 more |
| `src/services/clinical/wearableService.ts` | 458 | `CLINICAL_BOUNDS`, `calculateSleepScore`, `generateMockTelemetry`, `parseRawTelemetryStream`, +6 more |
| `src/services/export/integrationService.ts` | 53 | `exportToCSV`, `exportToFHIR` |
| `src/services/export/opdConsultationPdfService.ts` | 337 | `OpdPdfInputData`, `exportOpdConsultationPdf` |
| `src/services/export/pdfExportService.ts` | 466 | `exportToPDF`, `generateTrendNarrative`, `SBAROutput`, `TrendSummary`, +2 more |
| `src/services/export/phlebotomyRequisitionPdfService.ts` | 259 | `PhlebotomySlipOptions`, `generatePhlebotomyRequisitionPdf`, `downloadPhlebotomyRequisitionPdf` |
| `src/services/export/qrCodeService.ts` | 38 | `ShareOptions`, `generateShareLink` |
| `src/services/export/sbarGenerationService.ts` | 162 | `generateSBAR` |
| `src/services/integrations/abdmService.ts` | 838 | `AbdmGatewayBridgeStatus`, `getAbdmGatewayBridgeStatus`, `syncAbdmCareContextsViaBridge`, `notifyAbdmConsentViaBridge`, +27 more |
| `src/services/integrations/emailNotificationService.ts` | 32 | `sendLoginSecurityAlert` |
| `src/services/integrations/googleFormsService.ts` | 58 | `FormResponse`, `FormMetadata`, `getForm`, `getFormResponses` |
| `src/services/integrations/labBookingService.ts` | 370 | `LabPartnerId`, `LabPartnerInfo`, `LAB_PARTNERS`, `LabPackage`, +7 more |
| `src/services/integrations/measurementProtocolService.ts` | 101 | `GA_MEASUREMENT_ID`, `getGaApiSecret`, `GA_API_SECRET`, `MeasurementProtocolEvent`, +3 more |
| `src/services/lounge/loungeConsent.ts` | 74 | `LOUNGE_CONSENT_PURPOSE`, `LOUNGE_CONSENT_VERSION`, `LOUNGE_CONSENT_DISCLOSURES`, `LoungeConsentRecord`, +4 more |
| `src/services/lounge/loungeMessageModel.ts` | 175 | `LOUNGE_SCHEMA_VERSION`, `LOUNGE_MESSAGE_TTL_DAYS`, `LOUNGE_MESSAGE_MAX_CHARS`, `LOUNGE_MESSAGE_LOAD_LIMIT`, +10 more |
| `src/services/lounge/loungeStorage.ts` | 249 | `LOUNGE_SUMMARY_CACHE_PREFIX`, `appendLoungeMessages`, `LoungeLoadSource`, `LoungeLoadResult`, +4 more |
| `src/services/lounge/pseudonymise.ts` | 151 | `REDACTION`, `redactIdentifiers`, `firstNameOnly`, `pseudonymiseName`, +1 more |
| `src/services/privacy/auditLogService.ts` | 181 | `AuditActionType`, `SecurityAuditRecord`, `logSecurityEvent`, `verifyAuditChain`, +2 more |
| `src/services/privacy/dpdpPaediatricService.ts` | 215 | `calculateAge`, `isMinor`, `createPaediatricConsent`, `validatePaediatricConsent`, +2 more |
| `src/services/privacy/zeroKnowledgeCryptoService.ts` | 141 | `EncryptedPayload`, `encryptZeroKnowledge`, `decryptZeroKnowledge`, `hashPassphrase` |
| `src/services/reminderService.ts` | 132 | `checkAppointmentsForReminders`, `createReminder`, `getUpcomingReminders`, `updateReminderStatus`, +1 more |
| `src/services/uploadPipeline.ts` | 259 | `UploadPipelineResult`, `executeFullUploadPipeline` |
<!-- AUTO-SYNC:END:services-inventory -->

### Package Scripts (Root & Functions)
<!-- AUTO-SYNC:START:scripts-table -->
| Package | Script | Command |
| --- | --- | --- |
| Root (`package.json`) | `npm run dev` | `tsx server.ts` |
| Root (`package.json`) | `npm run prebuild` | `node scripts/check-client-env.mjs` |
| Root (`package.json`) | `npm run build` | `vite build` |
| Root (`package.json`) | `npm run postbuild` | `node scripts/prerender-routes.mjs && node scripts/check-client-env.mjs --dist` |
| Root (`package.json`) | `npm run start` | `node server.ts` |
| Root (`package.json`) | `npm run preview` | `vite preview` |
| Root (`package.json`) | `npm run clean` | `rm -rf dist` |
| Root (`package.json`) | `npm run lint` | `tsc --noEmit` |
| Root (`package.json`) | `npm run test` | `vitest run` |
| Root (`package.json`) | `npm run graphify` | `tsx scripts/graphify.ts` |
| Root (`package.json`) | `npm run graphify:full` | `npm run graphify && graphify update` |
| Root (`package.json`) | `npm run check:secrets` | `node scripts/check-client-env.mjs --dist` |
| Root (`package.json`) | `npm run test:rules` | `firebase emulators:exec --only firestore --project demo-aegis-rules "vitest run tests/rules"` |
| Root (`package.json`) | `npm run docs:sync` | `node scripts/sync-docs.mjs` |
| Root (`package.json`) | `npm run docs:check` | `node scripts/sync-docs.mjs --check` |
| Cloud Functions (`functions/package.json`) | `npm --prefix functions run build` | `tsc` |
<!-- AUTO-SYNC:END:scripts-table -->

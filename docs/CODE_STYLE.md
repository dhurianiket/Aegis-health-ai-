# Code Style & Conventions — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) · [`AGENTS.md`](AGENTS.md) · [`TESTING.md`](TESTING.md)

---

## 1. General Engineering Principles

- **TypeScript Strict Mode Everywhere:** All new files in `src/`, `workers/`, and `functions/src/` MUST be strictly typed (`"strict": true` in `tsconfig.json`). Avoid `any`; prefer narrow interfaces, discriminated unions, and Zod schemas.
- **Zero Placeholders:** Never commit stub functions, `# rest unchanged`, or unimplemented `// TODO` paths on active user flows.
- **Prefer Composition & Reuse:** Reuse existing hooks (`useClinicalContext`, `useGraphicsTier`, `useTurnstile`), contexts (`AuthContext`, `ProfileContext`, `AlertsContext`, `ThemeContext`, `ToastContext`), semantic CSS classes, and clinical engines before creating new helpers.
- **Focused Functions & Single Responsibility:** Keep React components presentation-oriented; offload data transforms, statistical calculations, FHIR serialization, and AI orchestration into `src/services/` or `src/lib/`.
- **Principal Engineer Defensive Guarding:** Validate external inputs (Zod), sanitize untrusted HTML/Markdown (`DOMPurify`), guard `window`/`document` access where prerendering or SSR-like scripts run, and clean up `onSnapshot` listeners, timers, `IntersectionObserver`, and Three.js WebGL resources on unmount.

---

## 2. Naming Conventions

| Entity | Convention | Examples |
| --- | --- | --- |
| React Components & Component Files | `PascalCase.tsx` | `SpecialistLounge.tsx`, `ThreeBodyScanner3D.tsx`, `InteractionMatrix.tsx` |
| Component Feature Folders | `PascalCase/` (except `ui/`) | `src/components/Dashboard/`, `src/components/Specialists/`, `src/components/ui/` |
| Custom Hooks | `useCamelCase.ts` | `useClinicalContext.ts`, `useWearableTelemetry.ts`, `useGraphicsTier.ts` |
| Contexts | `PascalCaseContext.tsx` | `AuthContext.tsx`, `ProfileContext.tsx`, `ThemeContext.tsx` |
| Services, Libs, Utils, Types | `camelCase.ts` | `drugLabEngine.ts`, `geminiClient.ts`, `medical.ts` |
| Constants & Env Vars | `UPPER_SNAKE_CASE` | `WORKSPACE_HASHES`, `VITE_EDGE_API_URL`, `SAFETY_CORE` |
| Functions & Variables | `camelCase` | `evaluateDrugLabContraindications`, `resolvePrimaryProfileId` |
| Firestore Collections & Fields | `camelCase` | `users/{uid}/specialistChats`, `profileId`, `expireAt`, `createdAt` |
| Edge Worker API Routes | `kebab-case` / RESTful lowercase | `/api/ai/generate`, `/api/fhir/sync`, `/api/ai/clinical-search` |
| Unit / Component Test Files | Co-located `__tests__/*.test.ts(x)` or sibling `*.test.ts(x)` | `src/services/__tests__/drugInteractionService.test.ts`, `src/services/clinical/biometricDiagnosticEngine.test.ts` |
| Integration / Rules / E2E Tests | `tests/**/*.spec.ts(x)` or `tests/rules/*.test.ts` | `tests/e2e/smoke.spec.ts`, `tests/rules/firestore.rules.test.ts` |

---

## 3. Folder & Module Boundaries

- **`src/components/<Domain>/`:** UI components grouped by clinical/product domain. Shared primitives live in `src/components/ui/` and `src/components/Common/`.
- **`src/context/`:** Global application providers (`Auth`, `Toast`, `Profile`, `Alerts`, `Reminders`, `Theme`). Never duplicate global auth/profile subscriptions inside leaf components.
- **`src/hooks/`:** Reactive stateful hooks bridging Firestore/browser APIs to UI (`useClinicalContext`, `useCoach`, `useWearableTelemetry`, `useGraphicsTier`, `useTurnstile`).
- **`src/lib/`:** Core infrastructure singletons and browser/cloud adapters (`firebase/`, `geminiClient.ts`, `three/`, `pretext.ts`, `validation.ts`, `logger.ts`, `auditLogger.ts`, `pwa.ts`).
- **`src/services/`:** Domain-grouped business logic and engines: `ai/` (multi-model AI, 10 specialists, Coach, safety), `billing/` (Razorpay, coupons, usage), `clinical/` (biomarkers, organ health, drug/lab/food safety, FHIR R4, SNOMED, wearables), `export/` (SBAR, OPD/Phlebotomy PDFs, QR, CSV/FHIR), `integrations/` (ABDM, lab booking, Google Forms, email, GA4 MP), `lounge/` (Lounge v2 storage, consent, pseudonymisation), `privacy/` (DPDP paediatric, zero-knowledge crypto, audit logs), plus 3 cross-cutting workflow modules (`cacheService.ts`, `reminderService.ts`, `uploadPipeline.ts`).
- **`src/types/`:** Shared TypeScript interfaces & schemas (`medical.ts`, `health.ts`, `ai.ts`, `fhir.ts`, `wearables.ts`, `abdm.ts`, `alerts.ts`, `api.ts`, `ui.ts`).
- **`src/utils/`:** Stateless helpers (`dateUtils.ts`, `calculateBMI.ts`, `trendAnalysis.ts`, `reportComparison.ts`, `security.ts`, `aiUtils.ts`) plus browser/SDK utility adapters (`analytics.ts`, `recaptcha.ts`, `turnstile.ts`; Phase 2 pure-vs-adapter consolidation tracked in `ROADMAP.md`).
- **`workers/aegishealthai-edge/src/`:** Stateless Cloudflare Edge Worker modules (zero DOM/React imports).
- **`functions/src/`:** Firebase Cloud Functions v2 (Node 22 TypeScript; explicit parameter types required, zero implicit `any`).

---

## 4. Imports & Lazy Loading Rules

- **Import Ordering:**
  1. External libraries (`react`, `react-router-dom`, `lucide-react`, `firebase/*`, `zod`, `three`)
  2. Internal contexts & hooks (`../context/*`, `../hooks/*`)
  3. Internal services, lib & utils (`../services/*`, `../lib/*`, `../utils/*`)
  4. Local sibling components & types (`./*`, `../types/*`)
- **Code Splitting Mandate:** Use `React.lazy()` + `<Suspense>` in `src/App.tsx` and `src/MainApp.tsx` for non-initial routes and heavy workspace tabs.
- **Forbidden:** **NEVER** configure Rollup `manualChunks` in `vite.config.ts` (splitting React/Firebase module graphs caused a production outage — see [`DECISIONS.md`](DECISIONS.md#adr-003--route-level-reactlazy-instead-of-vite-manualchunks)).

---

## 5. Component & Styling Conventions

- **Tailwind CSS v4 + Semantic Tokens:** Use semantic classes (`.bg-theme`, `.bg-surface`, `.border-surface`, `.text-theme`, `.text-muted`, `.text-primary`, `.badge-high-contrast-*`) defined in `src/index.css`. Avoid hard-coded unbranded slate grays that break light/dark WCAG AA contrast.
- **Contrast Opt-Outs:** Wrap intentional white-paper previews in `data-light-surface`, and dark-canvas public pages in `data-landing-dark="true"`.
- **Mobile-First Layouts:** Write base mobile styles first (`.flex-col`, stacked `md:hidden block` cards for dense matrices/tables) and enhance progressively with `md:` / `lg:` / `xl:`.
- **Recharts Envelope Invariant:** Every Recharts `<ResponsiveContainer>` MUST be wrapped in a fixed-height container (`h-[300px]`) so flex containers never collapse charts to `0px`.
- **Pretext Text Measurement (`docs/specs/pretext-usage.md`):** Use `@chenglou/pretext` (`src/lib/pretext.ts`, `AutoSizeTextarea`, `FixedSizeText`, `VirtualizedChatList`) instead of DOM reflow queries (`getBoundingClientRect()`) for chat bubbles and dynamic text containers.
- **Medication Key Normalization:** Components formatting medications MUST gracefully handle flexible field aliases (`genericName`, `name`, `brandName`, `medicationName`).
- **Error Boundaries:** Wrap every dynamic workspace tab in `SectionErrorBoundary` and every AI surface in `AIErrorBoundary`.

---

## 6. AI, Data & Security Coding Rules

- **Mandatory Gemini Interceptor:** Route all browser Gemini requests through `src/lib/geminiClient.ts` (`POST /api/ai/generate` on `aegishealthai-edge`). Never import or initialize raw API keys client-side.
- **Real-Time Clinical Context:** Read clinical records reactively via `onSnapshot` (`useClinicalContext.ts`) scoped strictly to `activeProfile.id` — never fall back to unscoped collection reads when a secondary profile is active.
- **Zero-Fake-Vitals:** Never synthesize fallback vital signs when no wearable or telemetry document is connected; display `null` / `--`.
- **Zero-PHI Logging:** Never log extracted lab text, diagnoses, chat prompts, tokens, or personal identifiers in `console.*`, `logger.*`, or Edge Worker logs.

---

## 7. Comments, Formatting, Linting & Type Checking

- **Comments:** Explain **why** a clinical invariant, browser workaround (e.g., iOS WebKit canvas keying), or security guard exists. Do not add comments that merely restate self-evident syntax.
- **Toolchain (`package.json` & `eslint.config.js`):**
  - **Type Checking:** `npm run lint` (`tsc --noEmit` with TypeScript `~5.8.2`, `strict: true`) + `npm --prefix functions run build`
  - **ESLint:** ESLint 9 flat config (`eslint.config.js`) with `@firebase/eslint-plugin-security-rules` and `@typescript-eslint`
  - **Secret Guard:** `npm run check:secrets` (`scripts/check-client-env.mjs --dist`) + `ggshield` pre-commit hook

---

## 8. Do & Don't Quick Reference

### Do
- Reuse existing contexts, clinical engines, and semantic CSS variables.
- Regenerate `package-lock.json` (`npm install`) whenever `package.json` dependencies or `overrides` change.
- Run `npm run docs:sync` and `npm run graphify` after structural or architectural changes.
- Keep diffs narrowly scoped to the task.

### Don't
- Do NOT introduce Next.js paradigms (`app/`, `pages/api/`, `next/*`) or Firebase App Hosting.
- Do NOT modify `LandingPage` structure, copy, or styles unless explicitly instructed.
- Do NOT bypass `geminiClient.ts`, `firestore.rules` profile isolation, or `ggshield` (`git commit --no-verify` is strictly forbidden).
- Do NOT add unnecessary npm dependencies when native Web APIs or existing libraries suffice.

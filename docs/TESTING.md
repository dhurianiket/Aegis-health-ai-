# Testing Strategy & Quality Gates — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`CODE_STYLE.md`](CODE_STYLE.md) · [`SECURITY.md`](SECURITY.md) · [`DEPLOYMENT.md`](DEPLOYMENT.md)

---

## 1. Testing Philosophy & Critical Goals

Code is **not** done when it merely compiles or renders locally. Because Aegis Health AI handles medical telemetry, multi-profile family data, and AI clinical guidance, automated tests MUST guard:
1. **Clinical AI Safety:** Pre-LLM EN/HI/Hinglish emergency triage (`112`/`108`), Specialist Dosing Output Guard, `SAFETY_CORE` system preambles, zero AI-doctor impersonation (`noAiDoctorWording`), and Model Armor prompt filtering.
2. **Multi-Profile & Security Isolation:** Fail-closed `clinicalContextScope`, Firestore Security Rules (`firestore.rules`), RS256 Firebase JWT verification, prototype-pollution protection, and zero-client-secret bundle verification.
3. **Deterministic Clinical Engines:** Drug–lab contraindications (`drugLabEngine`), organ health scoring, biomarker trajectories, food interactions, biometric diagnostics, and HL7 FHIR R4 serialization.
4. **Auth & Viewport Resilience:** OAuth redirect settling (`getRedirectResult`), consent gate determinism (zero blank/black screens), chunk-error reload recovery, and live 3D WebGL fallback handling.

---

## 2. Test Pyramid & Tools

| Layer | Runner / Environment | Location | What It Verifies |
| --- | --- | --- | --- |
| **Unit & Component Tests** | Vitest `^4.1.11` + `@testing-library/react` + `jsdom` | `src/**/__tests__/*.test.ts(x)` & `src/**/*.test.ts(x)` | Clinical engines, AI safety & persona guards, hooks, contexts, UI components, 3D anatomy helpers, Lounge pseudonymisation |
| **Edge Worker Security & Cloud Tests** | Vitest (`@vitest-environment node`) | `workers/aegishealthai-edge/src/__tests__/*.test.ts` | RS256 JWT auth, IP/UID rate limiting, payload proto-pollution guard, Model Armor, Dosing Guard, FHIR tenant isolation, Vertex/Discovery Search, TTS/Air Quality |
| **Integration & Empirical Stress Tests** | Vitest (`jsdom`) | `tests/*.spec.ts(x)` | Auth-to-Dashboard flow (`auth-dash.spec.tsx`), RAG context assembly (`contextService.spec.ts`), Milestone 3 empirical stress suite (`milestone3_empirical_stress.spec.tsx`) |
| **Firestore Security Rules Tests** | Firebase Firestore Emulator + `@firebase/rules-unit-testing` + Vitest | `tests/rules/firestore.rules.test.ts` | **10** security invariants: 8 Specialist Lounge v2 message/TTL/ownership/minor-consent rules + append-only `auditLogs` immutability + DPDP Sec 12 `erasureRequests` lifecycle |
| **End-to-End Production Smoke** | Playwright `^1.60.0` (Chromium) | `tests/e2e/smoke.spec.ts` | Live site availability, title, visible sign-in/upload primary CTA (`/sign in\|get started\|login\|start\|upload/i`), zero unhandled `pageerror`s |
| **Static, Build & Secret Gates** | `tsc --noEmit`, `check-client-env.mjs`, `sync-docs.mjs`, `ggshield` | Root + `functions/` + `.github/workflows/` | Zero TS errors, zero leaked secrets in `src/` or `dist/`, zero documentation drift |

---

## 3. Live Test Suite Inventory (Auto-Synced)

<!-- AUTO-SYNC:START:test-inventory -->
| Test Suite Group | Files | Representative Paths |
| --- | --- | --- |
| Frontend SPA (`src/`) | 126 | `src/__tests__/App.test.tsx`, `src/__tests__/authSecurityPolicy.test.ts`, `src/__tests__/pwaInstall.test.ts`, +123 more |
| Cloudflare Edge Worker (`workers/aegishealthai-edge/src/`) | 13 | `workers/aegishealthai-edge/src/__tests__/allowlist.test.ts`, `workers/aegishealthai-edge/src/__tests__/bedrockConverse.test.ts`, `workers/aegishealthai-edge/src/__tests__/dosingGuard.test.ts`, +10 more |
| Integration & Stress (`tests/*.spec.*`) | 3 | `tests/auth-dash.spec.tsx`, `tests/contextService.spec.ts`, `tests/milestone3_empirical_stress.spec.tsx` |
| Firestore Rules Emulator (`tests/rules/`) | 1 | `tests/rules/firestore.rules.test.ts` |
| Playwright E2E Smoke (`tests/e2e/`) | 1 | `tests/e2e/smoke.spec.ts` |
| **Total Automated Test Suites** | **144** | Run via `npm test`, `npm run test:rules`, and Playwright |
<!-- AUTO-SYNC:END:test-inventory -->

---

## 4. Test Directory Structure

```text
Aegis-health-ai-/
├── src/
│   ├── __tests__/                         # App shell, auth security policy, PWA install
│   ├── components/**/__tests__/           # UI, Dashboard, Specialists, Medications, Upload, Auth, Landing
│   ├── context/__tests__/                 # Auth, Profile, Alerts, Theme contexts
│   ├── hooks/__tests__/                   # Clinical context scoping, Coach, Wearable telemetry
│   ├── lib/__tests__/ & lib/three/__tests__/ # Gemini client, Pretext, 3D anatomy helpers
│   ├── services/__tests__/                # Clinical engines, FHIR, Drug-Lab, Organ, Trajectory, PDF, P0 security hardening
│   ├── services/clinical/*.test.ts        # Co-located biometric diagnostic & wearable stress/unit tests
│   ├── services/integrations/__tests__/   # Lab booking service tests
│   ├── services/ai/**/__tests__/          # Specialist safety, triage, snapshots, NIM/Bedrock quorum
│   ├── services/lounge/__tests__/         # Lounge v2 storage, consent, pseudonymisation
│   └── utils/__tests__/                   # AI utils, analytics, reCAPTCHA, security & Turnstile helpers
├── workers/aegishealthai-edge/src/__tests__/ # 7 Node-environment Edge Worker security/API suites
└── tests/
    ├── auth-dash.spec.tsx                 # Auth -> Dashboard integration spec
    ├── contextService.spec.ts             # RAG 7-collection context assembly spec
    ├── milestone3_empirical_stress.spec.tsx # Empirical high-load stress validation
    ├── rules/firestore.rules.test.ts      # Firestore Emulator security rules suite
    └── e2e/smoke.spec.ts                  # Playwright Chromium live smoke spec
```

*Note (`vitest.config.ts`):* Default `npm test` excludes `functions/**`, `dist/**`, `tests/e2e/**`, `.agents/**`, and `**/._*` AppleDouble metadata files. `tests/rules/firestore.rules.test.ts` requires `FIRESTORE_EMULATOR_HOST` and must be executed via `npm run test:rules`.

---

## 5. Critical User Flows Requiring Verification

1. **Public Landing & 3D Atlas (`/`):** Loads with 0 console/page errors, primary CTA (`"Upload your report — free"` / `"Sign in"`) visible, 3D WebGL anatomy mounts cleanly (including `.v3.raw.glb` fallback path).
2. **Guest Demo Mode (`/demo` & `/dashboard` signed-out):** Loads synthetic adult + paediatric demo profiles, 6-organ scores, and `DEMO_SBAR` without requiring login.
3. **Auth & Consent Determinism:** Redirect settling awaits `getRedirectResult(auth)`; non-exempt users see `ConsentScreen`; exempt accounts enter Dashboard directly — zero blank screens.
4. **Multi-Profile Fail-Closed Scoping:** Switching between primary and secondary profiles isolates `medications`, `documents`, `interactions`, and `specialistChats`.
5. **Emergency Triage & Dosing Guard:** EN/HI/Hinglish emergency keywords halt LLM calls with `112`/`108` guidance; dosing directives in edge LLM outputs are intercepted and replaced.
6. **Zero-Secret Build Gate:** `npm run build` succeeds including `prebuild` (`check-client-env.mjs`), `prerender-routes.mjs`, and `postbuild` `dist/` secret scan.

---

## 6. Verification Commands

```bash
# TypeScript typecheck (SPA)
npm run lint

# TypeScript build check (Cloud Functions v2)
npm --prefix functions run build

# Full Vitest suite (SPA components, services, safety, and Edge Worker)
npm test

# Edge Worker security & cloud suites only
npx vitest run workers/aegishealthai-edge

# Firestore Security Rules (starts local Firestore Emulator automatically)
npm run test:rules

# Production build + prerender + dist secret guard
npm run build

# Standalone client-bundle secret check
npm run check:secrets

# Documentation drift check
npm run docs:check

# Playwright E2E smoke test (against live or local target)
npx playwright test tests/e2e/smoke.spec.ts

# GitGuardian secret scan on staged / workspace files
ggshield secret scan pre-commit
```

---

## 7. Coverage Priorities & Definition of Done

### High-Priority Coverage Targets
- **100% pass & strict regression coverage** for: `src/services/ai/safety/`, `src/services/ai/safetyGuardrail.ts`, `src/services/lounge/`, `src/hooks/clinicalContextScope.ts`, `src/services/clinical/drugLabEngine.ts`, and `workers/aegishealthai-edge/src/`.
- **Always add regression tests** for every security finding fixed from [`SECURITY.md`](SECURITY.md#7-verified-code-level-security--hardening-backlog) and every production bug fixed.

### Definition of Done
- [ ] `npm run lint` passes (0 TypeScript errors)
- [ ] `npm --prefix functions run build` passes (when `functions/` is touched)
- [ ] `npm test` passes (all Vitest suites green)
- [ ] `npm run test:rules` passes (when `firestore.rules` or Lounge paths are touched)
- [ ] `npm run build` passes (including `prebuild` & `postbuild` secret scan)
- [ ] `npm run docs:check` passes (0 auto-sync drift)
- [ ] `ggshield secret scan` passes (0 secrets detected)

# Observability, Telemetry & Audit Logging — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`SECURITY.md`](SECURITY.md) · [`ERROR_HANDLING.md`](ERROR_HANDLING.md) · [`DEPLOYMENT.md`](DEPLOYMENT.md)

---

## 1. Zero-PHI Logging Mandate (Strictly Enforced)

Because Aegis processes personal medical records, diagnoses, medications, and family health data:
- **NEVER log:** Passwords, Firebase ID tokens, API keys, Turnstile/reCAPTCHA tokens, raw lab report text, uploaded document bodies, extracted biomarker values, medication lists, patient names, phone numbers, or Specialist Lounge chat prompts.
- **Safe to log:** Anonymized request IDs, HTTP status codes, latency buckets, route names, coarse feature event names (e.g., `hero_interact`, `organ_fact_open`), error class names, and auth/security event codes.
- **AI Gateway Privacy:** Cloudflare AI Gateway (`aegishealthai`) receives `cf-aig-collect-log-payload: "false"` and `cf-aig-skip-cache: "true"` headers on AI proxy requests (`workers/aegishealthai-edge/src/index.ts:1490-1491, 1581-1582`) so prompts and clinical responses are never retained in gateway logs or caches.

---

## 2. Current Telemetry & Logging Surface (Verified in Code)

### 2.1 Application Logger (`src/lib/logger.ts`)
- Centralized `logger.info`, `logger.warn`, `logger.error` wrapper used by `ErrorBoundary`, `AIErrorBoundary`, `MainApp`, and `ProfileManagement` (`src/components/Profile/ProfileManagement.tsx:19`).
- Prints stack traces **only** when `import.meta.env.DEV` is true.
- **Current Gap (Tracked in [`ROADMAP.md`](ROADMAP.md)):** Remote error tracking (e.g., Sentry / Cloud Error Reporting with PHI scrubbing) is not yet attached (`logger.ts:24`).

### 2.2 Product & Landing Analytics (GA4 + GTM)
- **Measurement Stream:** `aegis-web` · GA4 Measurement ID `G-KKGF16H7CY` (`VITE_GA_MEASUREMENT_ID`), loaded in `index.html`.
- **SPA Route & Engagement Tracking (`src/utils/analytics.ts`):**
  - `trackPageView(url, title)` dispatches GA4 `config` + `page_view` and pushes `virtual_page_view` into `window.dataLayer`.
  - `trackEvent(action, category, label?, value?, customParams?)` records coarse feature engagement without PHI.
- **Landing v4 Interaction Tracking (`src/lib/landingAnalytics.ts`):**
  - Typed union `LandingAnalyticsEvent`: `hero_interact`, `marker_click`, `organ_fact_open`, `listen_click`, `mode_switch`, `quiz_complete`, `share_click`, `cta_click`, `demo_reel_open` (category `landing_v4`).
  - Strictly fail-silent: analytics exceptions are swallowed so they never interrupt user interaction.

### 2.3 Clinical & Security Audit Logging
- **Firestore Audit Events (`src/lib/auditLogger.ts`):** Fire-and-forget `logAuditEvent(userId, action, resourceId)` writes `{ action, resourceId, timestamp: serverTimestamp(), actor: userId }` to `users/{userId}/auditLogs`.
- **Cryptographic Hash-Chained Audit Trail (`src/services/privacy/auditLogService.ts`):** Computes SHA-256 hash-chained entries (`previousHash`, `sha256Checksum`, `verifyAuditChain()`) in `localStorage` **and mirrors append-only entries to Firestore `users/{uid}/auditLogs`** whenever authenticated (`auditLogService.ts:97-113`).
- **Immutability Enforcement (`firestore.rules:137-141`):** `users/{userId}/auditLogs/{logId}` is locked to strict append-only (`allow read: if isOwner(userId) || isAdmin()`, `allow create: if isOwner(userId) && isValidAuditLog(...)`, `allow update, delete: if false;`), excluded from the recursive wildcard via `!isStrictlyValidatedPath(document)` (`L58, 155-158`), and verified by `tests/rules/firestore.rules.test.ts:130-169`. *(Client `localStorage` remains clearable for local UI reset without affecting the immutable Firestore mirror.)*

### 2.4 Edge Worker & Cloud Functions Observability
- **Edge Health Probe:** `GET https://api.aegishealthai.co.in/api/health` returns worker readiness, configured upstream flags (booleans only — zero secret values), and routing metadata.
- **Cloudflare Workers Logs & Metrics:** Real-time edge request count, 4xx/5xx error rate, CPU duration, and Smart Placement latency in Cloudflare Dashboard.
- **Firebase Cloud Functions & GCP Cloud Logging:** Structured logs for all **7** Gen 2 Cloud Functions (`notifyLogin`, `sendClinicalEmail`, `verifyRecaptcha`, `beforeCreate` [`beforeUserCreated`], `linkFounderPhoneNumber`, `requestDpdpErasure`, and `handleGitHubWebhook`) in Google Cloud Logging (`aegis-health-app-90697`).
- **Automated Availability Smoke Check:** `.github/workflows/ci-smoke.yml` runs Playwright `tests/e2e/smoke.spec.ts` after every production deployment and nightly at `01:00 UTC`.

---

## 3. What We Monitor & Target Thresholds

| Signal | Source | Alert / Action Threshold |
| --- | --- | --- |
| **Production Web Availability** | `ci-smoke.yml` (Playwright nightly + post-deploy) | Any failure (`pageerror > 0` or missing primary CTA) |
| **Edge Worker 5xx / Auth 401 Spike** | Cloudflare Worker Analytics + `/api/health` | Sustained 5xx `> 1%` or sudden spike in JWT/JWKS errors |
| **AI Model Failover & Latency** | Cloudflare AI Gateway (`aegishealthai`) + Vertex AI metrics | Vertex → AI Studio failover rate spikes or p95 latency regression |
| **Model Armor Blocks & Timeouts** | GCP Model Armor metrics (`asia-south1`) | Spike in `3.5s` fail-open timeouts or false-positive blocks |
| **Cloud Functions Failures** | GCP Cloud Logging (`us-central1`) | Any uncaught exception in `beforeCreate` (`beforeUserCreated`), `requestDpdpErasure`, or email/webhook triggers |
| **Firestore Rule Denials** | Firebase Console → Firestore → Usage | Unexpected surge in denied reads/writes after rule deploys |
| **Secret Scanning Compliance** | `ggshield.yml` + GitHub Secret Scanning | `0` tolerated leaks (immediate rotation per `SECURITY.md`) |

---

## 4. Planned Observability Upgrades (Tracked in [`ROADMAP.md`](ROADMAP.md))

1. Wire `src/lib/logger.ts` to a PHI-scrubbed remote error sink (Sentry or GCP Cloud Error Reporting) with release tagging matching `vite.config.ts` `VERSION`.
2. Optionally migrate audit writes to a server-only Cloud Function / Cloud Logging sink (client-append-only `allow update, delete: if false` immutability is already live in `firestore.rules:137-141`).
3. Add synthetic health check for `https://api.aegishealthai.co.in/api/health` inside `ci-smoke.yml`.

# Environment Configuration & Local Setup — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`SECURITY.md`](SECURITY.md) · [`DEPLOYMENT.md`](DEPLOYMENT.md) · [`API.md`](API.md)

---

## 1. Secret Boundary Rules (Binding)

- **Never commit `.env`, `.env.local`, `.dev.vars`, `*.pem`, `*.key`, or `*serviceAccount*.json`.**
- **`VITE_*` variables are PUBLIC:** Everything prefixed with `VITE_` is compiled into the browser JavaScript bundle (`dist/`). Only public-by-design client identifiers belong there.
- **Forbidden `VITE_*` Patterns:** `scripts/check-client-env.mjs` fails both `prebuild` and `postbuild` (`dist/`) if any `VITE_*` name matches `SECRET|TOKEN|BEARER|PRIVATE|PASSWORD` or if secret-shaped strings appear in the built bundle.
- **Deprecated / Removed Client Vars (Never Re-Introduce):** `VITE_GEMINI_API_KEY`, `VITE_AEGIS_EDGE_BEARER`, `VITE_CF_AIG_TOKEN`.
- **Secret Storage Locations:**
  - Local SPA dev: `.env.local` (gitignored, public `VITE_*` only)
  - Local Edge Worker dev: `workers/aegishealthai-edge/.dev.vars` (gitignored)
  - Production Edge Worker: Cloudflare Worker secrets (`npx wrangler secret put <NAME>`)
  - Production Cloud Functions: GCP Secret Manager (`firebase functions:secrets:set <NAME>`)
  - CI/CD Pipelines: GitHub Repository Settings → Secrets and variables → Actions

---

## 2. Local Development Quickstart

**Prerequisites:** Node.js `22` (`.nvmrc`), npm, Firebase CLI (`firebase-tools`), Wrangler CLI (`wrangler@4`), Python 3 + `pre-commit` + `ggshield`.

### Web SPA (Vite + Local Express Shell)
```bash
npm ci
cp .env.example .env.local
# Populate public VITE_* Firebase / Turnstile / Maps / GA keys in .env.local

npm run dev
# Express + Vite middleware listens on http://127.0.0.1:3000
# API requests go cross-origin to VITE_EDGE_API_URL (default https://api.aegishealthai.co.in)
```

### Cloudflare Edge Worker (`workers/aegishealthai-edge`)
```bash
cd workers/aegishealthai-edge
# Create gitignored .dev.vars with GEMINI_API_KEY, GCP_VERTEX_SA_JSON, TURNSTILE_SECRET, etc.
npx wrangler dev
# Point root .env.local VITE_EDGE_API_URL=http://127.0.0.1:8787 to test against local Worker
```

### Firebase Cloud Functions v2 (`functions/`)
```bash
npm --prefix functions ci
npm --prefix functions run build
```

---

## 3. Complete Environment Variables, Secrets & Bindings Matrix (Auto-Synced)

> **Security Invariant:** `scripts/sync-docs.mjs` NEVER reads `.env`, `.env.local`, or `.dev.vars`. This table is extracted deterministically from `.env.example`, `src/` `import.meta.env.VITE_*` accesses, `workers/aegishealthai-edge/wrangler.json` & `Env`, `functions/src/`, and `.github/workflows/*.yml`.

<!-- AUTO-SYNC:START:env-inventory -->
| Variable / Secret / Binding | Scope | Primary Declaration |
| --- | --- | --- |
| `ABDM_BASE_URL` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `ABDM_CLIENT_ID` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `ABDM_CLIENT_SECRET` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `ABDM_CM_ID` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `ABDM_HIP_ID` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `AWS_COMPREHEND_ACCESS_KEY_ID` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `AWS_COMPREHEND_REGION` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `AWS_COMPREHEND_SECRET_ACCESS_KEY` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `BEDROCK_API_KEY` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `BEDROCK_MANTLE_API_KEY` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `BEDROCK_MANTLE_ENDPOINT` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `BEDROCK_REGION` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `CF_AI_GATEWAY_ID` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `CF_AIG_TOKEN` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `DISABLE_HMR` | Build / Local Server Env | `vite.config.ts` |
| `DISCOVERY_ENGINE_ID` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `DISCOVERY_ENGINE_LOCATION` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `FIREBASE_PROJECT_ID` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `FIREBASE_SERVICE_ACCOUNT` | GitHub Actions Secret | `.github/workflows/deploy.yml` |
| `FIREBASE_TOKEN` | GitHub Actions Secret | `.github/workflows/deploy.yml` |
| `GA_API_SECRET` | Server / Build | `.env.example` |
| `GCP_PROJECT_ID` | Cloud Functions Runtime Env | `functions/src/julesWebhook.ts` |
| `GCP_VERTEX_LOCATION` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `GCP_VERTEX_SA_JSON` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `GEMINI_API_KEY` | Server / Build | `.env.example` |
| `GITGUARDIAN_API_KEY` | GitHub Actions Secret | `.github/workflows/ggshield.yml` |
| `GITHUB_WEBHOOK_SECRET` | GCP Secret Manager (Cloud Functions) | `functions/src/julesWebhook.ts` |
| `GOOGLE_ADC_TOKEN` | Cloud Functions Runtime Env | `functions/src/julesWebhook.ts` |
| `GOOGLE_MAPS_PLATFORM_KEY` | Server / Build | `.env.example` |
| `HEALTHCARE_DATASET_ID` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `HEALTHCARE_DICOM_STORE_ID` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `HEALTHCARE_FHIR_STORE_ID` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `HEALTHCARE_LOCATION` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `HERMES_COORDINATOR_WEBHOOK` | Cloud Functions Runtime Env | `functions/src/paperclipJulesCoordinator.ts` |
| `HOST` | Build / Local Server Env | `server.ts` |
| `INBOUND_LAB_WEBHOOK_FUNCTION_URL` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `IP_RATE_LIMITER` | Cloudflare Worker Binding (Optional) | `workers/aegishealthai-edge/src/index.ts` |
| `JULES_AUTH_TOKEN` | Cloud Functions Runtime Env | `functions/src/julesWebhook.ts` |
| `LAB_WEBHOOK_SECRET` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `MED_ENCODERS_CLOUDRUN_URL` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `MED_ENCODERS_ENABLED` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `MEDGEMMA_CLOUDRUN_URL` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `MEDGEMMA_ENABLED` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `MODEL_ARMOR_LOCATION` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `MODEL_ARMOR_TEMPLATE_ID` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `NODE_ENV` | Build / Local Server Env | `server.ts` |
| `NVIDIA_NIM_API_KEY` | Server / Build | `.env.example` |
| `RAZORPAY_KEY_ID` | Cloud Functions Runtime Env | `functions/src/razorpay.ts` |
| `RAZORPAY_KEY_SECRET` | Cloud Functions Runtime Env | `functions/src/razorpay.ts` |
| `RAZORPAY_WEBHOOK_SECRET` | Cloud Functions Runtime Env | `functions/src/razorpay.ts` |
| `RECAPTCHA_SECRET_KEY` | GCP Secret Manager (Cloud Functions) | `functions/src/index.ts` |
| `RESEND_API_KEY` | GCP Secret Manager (Cloud Functions) | `functions/src/index.ts` |
| `TURNSTILE_ENFORCE` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `TURNSTILE_SECRET` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `TXGEMMA_CLOUDRUN_URL` | Cloudflare Worker Secret / Env (Server-Only) | `workers/aegishealthai-edge/src/index.ts` |
| `TXGEMMA_ENABLED` | Cloudflare Worker Var (`wrangler.json`) | `workers/aegishealthai-edge/wrangler.json` |
| `USER_RATE_LIMITER` | Cloudflare Worker Binding (Optional) | `workers/aegishealthai-edge/src/index.ts` |
| `VITE_ADMIN_FEEDBACK_FORM_ID` | Public Client (`VITE_*`) | `.env.example` |
| `VITE_EDGE_API_URL` | Public Client (`VITE_*`) | `.env.example` |
| `VITE_FEEDBACK_FORM_ID` | Public Client (`VITE_*`) | `.env.example` |
| `VITE_FIREBASE_API_KEY` | Public Client (`VITE_*`) | `.env.example` |
| `VITE_FIREBASE_APP_ID` | Public Client (`VITE_*`) | `.env.example` |
| `VITE_FIREBASE_AUTH_DOMAIN` | Public Client (`VITE_*`) | `.env.example` |
| `VITE_FIREBASE_DATABASE_URL` | GitHub Actions Secret | `.github/workflows/deploy.yml` |
| `VITE_FIREBASE_MEASUREMENT_ID` | Public Client (`VITE_*`) | `.env.example` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Public Client (`VITE_*`) | `.env.example` |
| `VITE_FIREBASE_PROJECT_ID` | Public Client (`VITE_*`) | `.env.example` |
| `VITE_FIREBASE_STORAGE_BUCKET` | Public Client (`VITE_*`) | `.env.example` |
| `VITE_GA_MEASUREMENT_ID` | Public Client (`VITE_*`) | `.env.example` |
| `VITE_GOOGLE_MAPS_PLATFORM_KEY` | Public Client (`VITE_*`) | `src/components/CareMap/CareMap.tsx` |
| `VITE_NVIDIA_NIM_API_KEY` | Public Client (`VITE_*`) | `src/services/ai/nvidiaNimService.ts` |
| `VITE_RAZORPAY_KEY_ID` | Public Client (`VITE_*`) | `src/services/billing/razorpayService.ts` |
| `VITE_RECAPTCHA_SITE_KEY` | Public Client (`VITE_*`) | `.env.example` |
| `VITE_TURNSTILE_SITE_KEY` | Public Client (`VITE_*`) | `.env.example` |
| `VITE_VISIT_PREP_FORM_ID` | Public Client (`VITE_*`) | `.env.example` |
<!-- AUTO-SYNC:END:env-inventory -->

---

## 4. Key Configuration Notes (Verified in Code)

1. **`VITE_GOOGLE_MAPS_PLATFORM_KEY`:** Restricted in GCP strictly to Google Maps JavaScript/Routes/Places APIs for Care Map (`src/components/CareMap/CareMap.tsx`); also mapped via `vite.config.ts` `define`.
2. **`VITE_FIREBASE_API_KEY`:** Public Firebase web identifier; MUST be locked via GCP API Scope restrictions (Identity Toolkit, Firestore, Storage, Token Service) and NEVER via HTTP Referrer restrictions (see [`AGENTS.md`](AGENTS.md#42-authentication-login-resilience--zero-blank-screen-invariants)).
3. **`VITE_TURNSTILE_SITE_KEY`:** Public Cloudflare Turnstile widget site key; passed explicitly during CI builds by `.github/workflows/deploy.yml:59` (`secrets.VITE_TURNSTILE_SITE_KEY`), with fallback to the public site key in `src/hooks/useTurnstile.ts:51-53` when unset.
4. **`VITE_NVIDIA_NIM_API_KEY` Note:** Referenced defensively in `src/services/ai/nvidiaNimService.ts` only for legacy fallback checks; production NIM traffic routes through `POST /api/ai/nim` using the Worker-only secret `NVIDIA_NIM_API_KEY`. Never populate `VITE_NVIDIA_NIM_API_KEY` in production `.env` or CI.
5. **Cloudflare Rate Limiter Bindings:** `IP_RATE_LIMITER` and `USER_RATE_LIMITER` are optional bindings declared in `workers/aegishealthai-edge/src/index.ts`; when absent in `wrangler.json`, the Worker falls back to per-isolate memory Maps.
6. **Adding a New Variable:** Always document it in `.env.example` (with a safe non-secret placeholder), verify `npm run check:secrets` passes, and run `npm run docs:sync` so this matrix updates automatically.

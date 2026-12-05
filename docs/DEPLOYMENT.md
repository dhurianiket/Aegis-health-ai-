# Deployment & Release Runbooks — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`ENVIRONMENT.md`](ENVIRONMENT.md) · [`TESTING.md`](TESTING.md) · [`SECURITY.md`](SECURITY.md) · [`OBSERVABILITY.md`](OBSERVABILITY.md)

---

## 1. Environments & Production Endpoints

| Environment | URL / Target | Runtime Plane |
| --- | --- | --- |
| **Local Development** | `http://127.0.0.1:3000` (SPA) · `http://127.0.0.1:8787` (Wrangler Dev) | Express + Vite middleware + optional local Wrangler |
| **Production Web SPA** | [https://aegishealthai.co.in](https://aegishealthai.co.in) | Firebase Hosting (`aegis-health-app-90697`), 12 prerendered SEO routes |
| **Firebase Hosting Fallback** | [https://aegis-health-app-90697.web.app](https://aegis-health-app-90697.web.app) | Firebase Hosting default origin (targeted by nightly Playwright smoke) |
| **Production Edge API** | [https://api.aegishealthai.co.in](https://api.aegishealthai.co.in) | Cloudflare Worker `aegishealthai-edge` (Smart Placement, AI Gateway `aegishealthai`) |
| **Cloud Functions v2** | `us-central1` (`aegis-health-app-90697`) | Node.js 22 Firebase Cloud Functions Gen 2 |
| **GCP Clinical AI Services** | `asia-south1` (FHIR R4, Model Armor) · `global` (Vertex AI, Discovery Engine) | Google Cloud Platform (`aegis-health-app-90697`) |

---

## 2. CI/CD Deployment Topology

```mermaid
flowchart LR
    Push["Push to main / workflow_dispatch"] --> DeployWF["deploy.yml (Node 22)"]
    DeployWF --> Build["npm ci -> npm run build (prebuild + vite + prerender + dist secret scan)"]
    Build --> SecretSync["gcloud: Sync RESEND_API_KEY -> GCP Secret Manager"]
    SecretSync --> FBDeploy["firebase deploy --only hosting,functions,firestore:rules,storage --force"]
    FBDeploy -- "workflow_run (success) + Daily 01:00 UTC" --> Smoke["ci-smoke.yml (Playwright smoke.spec.ts -> aegis-health-app-90697.web.app)"]

    AllPush["Any push / PR"] --> GG["ggshield.yml (GitGuardian v1.55.0)"]
    AllPush --> DocsWF["docs-auto-sync.yml (PR: docs:check | main: docs:sync auto-commit)"]

    Manual["Manual Operator / CLI"] --> Wrangler["wrangler deploy (workers/aegishealthai-edge -> api.aegishealthai.co.in)"]
    Manual --> Indexes["firebase deploy --only firestore:indexes"]
    Manual --> TTL["gcloud firestore fields ttls update expireAt --collection-group=messages --enable-ttl"]
```

### Active GitHub Actions Workflows (Auto-Synced)

<!-- AUTO-SYNC:START:workflows-matrix -->
| Workflow File | Name | Triggers | Jobs |
| --- | --- | --- | --- |
| `.github/workflows/ci-smoke.yml` | Nightly smoke | `workflow_dispatch`, `schedule`, `workflow_run` | `smoke-test` |
| `.github/workflows/deploy.yml` | Deploy Aegis Health AI to Firebase Hosting | `push`, `workflow_dispatch` | `build_and_deploy` |
| `.github/workflows/docs-auto-sync.yml` | Auto-Sync Developer Guide | `push`, `pull_request`, `workflow_dispatch` | `docs_sync` |
| `.github/workflows/ggshield.yml` | GitGuardian secret scan | `push`, `pull_request` | `scanning` |
<!-- AUTO-SYNC:END:workflows-matrix -->

### Critical CI/CD Operational Notes
1. **Cloudflare Worker is NOT deployed by `deploy.yml`:** Any change inside `workers/aegishealthai-edge/` requires a manual `npx wrangler deploy`.
2. **Pre-Deploy Quality Gates Enforced in `deploy.yml`:** `deploy.yml` runs `npm run lint`, Cloud Functions build (`npm --prefix functions ci && npm --prefix functions run build`), `npm test`, and `npm run docs:check` before `npm run build` and deploys `hosting,functions,firestore:rules,firestore:indexes,storage`.
3. **Secret Manager Sync Scope:** `deploy.yml` syncs `RESEND_API_KEY` to GCP Secret Manager. `RECAPTCHA_SECRET_KEY`, `GITHUB_WEBHOOK_SECRET`, `GEMINI_API_KEY`, and `JULES_AUTH_TOKEN` are managed directly in GCP Secret Manager / Cloud Functions environment.
4. **Firestore 180-Day TTL Policy:** TTL enablement on collection group `messages` (`expireAt`) is a one-time `gcloud` operation (runbook below).

---

## 3. Standard Release Process

```bash
# 1. Verify TypeScript (SPA & Cloud Functions)
npm run lint
npm --prefix functions run build

# 2. Run automated tests (SPA + Edge Worker; run test:rules if firestore.rules changed)
npm test
npm run test:rules

# 3. Verify documentation sync and secret hygiene
npm run docs:check
ggshield secret scan pre-commit

# 4. Build SPA (runs prebuild secret check, Vite build, 12-route prerender, postbuild dist scan)
npm run build
```

---

## 4. Manual Deployment Runbooks

### 4.1 Deploy Firebase Hosting, Functions, Rules, Indexes & Storage
```bash
npm run build
npm --prefix functions run build
npx firebase-tools deploy \
  --only hosting,functions,firestore:rules,firestore:indexes,storage \
  --project aegis-health-app-90697
```

### 4.2 Deploy Cloudflare Edge Worker (`workers/aegishealthai-edge`)
```bash
cd workers/aegishealthai-edge

# One-time or rotation secret provisioning:
npx wrangler secret put GCP_VERTEX_SA_JSON      # Primary Vertex AI / FHIR / Model Armor / TTS / Air Quality SA
npx wrangler secret put GEMINI_API_KEY          # Secondary AI Studio fallback
npx wrangler secret put TURNSTILE_SECRET        # Cloudflare Turnstile verification
npx wrangler secret put NVIDIA_NIM_API_KEY      # Optional NIM quorum / biochemical clash
npx wrangler secret put BEDROCK_MANTLE_API_KEY  # Optional AWS Bedrock Mantle
npx wrangler secret put LAB_WEBHOOK_SECRET      # Inbound Lab HMAC webhook signing secret
npx wrangler secret put CF_AIG_TOKEN            # Optional Cloudflare AI Gateway auth token

# Deploy to api.aegishealthai.co.in:
npx wrangler deploy

# Verify live readiness:
curl -s https://api.aegishealthai.co.in/api/health
```

### 4.3 Enable / Verify Firestore 180-Day Specialist Lounge TTL Policy
```bash
gcloud firestore fields ttls update expireAt \
  --collection-group=messages \
  --enable-ttl \
  --project=aegis-health-app-90697
```

---

## 5. Rollback Procedures

- **Firebase Hosting Rollback:** Use the Firebase Console → Hosting → Release History → **Rollback** on the previous verified release, or revert the commit on `main` and re-run `deploy.yml`. If `public/sw.js` was modified, increment the Service Worker cache version (`aegis-health-ai-v*`) so clients immediately drop broken caches.
- **Cloudflare Edge Worker Rollback:** Run `cd workers/aegishealthai-edge && npx wrangler deployments list` followed by `npx wrangler rollback <DEPLOYMENT_ID>`.
- **Cloud Functions / Firestore Rules Rollback:** Revert the commit on `main` and redeploy via `npx firebase-tools deploy --only functions,firestore:rules,storage --project aegis-health-app-90697`.
- **3D GLB Asset Rollback:** Because `*.glb` is served with `max-age=31536000, immutable`, revert the version pointer in `src/lib/three/anatomy.ts` (e.g., back to `.v2.glb`) or ship a bumped `.vN+1.glb`.

---

## 6. Production Launch & Release Checklist

- [ ] `npm run lint` and `npm --prefix functions run build` succeed
- [ ] `npm test` (and `npm run test:rules` when rules changed) pass 100%
- [ ] `npm run build` passes including `prebuild` and `postbuild` secret scans
- [ ] `npm run docs:check` passes (0 drift)
- [ ] `ggshield` pre-commit scan passes (0 secrets)
- [ ] Service Worker cache version bumped if auth or PWA shell changed (`public/sw.js`)
- [ ] Edge Worker deployed via `wrangler deploy` if `workers/aegishealthai-edge/` changed, and `/api/health` verified
- [ ] Firestore indexes deployed if `firestore.indexes.json` changed
- [ ] Post-deploy smoke test verified (`npx playwright test tests/e2e/smoke.spec.ts`)

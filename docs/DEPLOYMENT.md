# Deployment & Release Runbooks — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`ENVIRONMENT.md`](ENVIRONMENT.md) · [`TESTING.md`](TESTING.md) · [`SECURITY.md`](SECURITY.md) · [`OBSERVABILITY.md`](OBSERVABILITY.md)

---

## 1. Environments & Production Endpoints

| Environment | URL / Target | Runtime Plane |
| --- | --- | --- |
| **Local Development** | `http://127.0.0.1:3000` (SPA) · `http://127.0.0.1:8787` (Wrangler Dev) | Express + Vite middleware + optional local Wrangler |
| **Production Web SPA** | [https://aegishealthai.co.in](https://aegishealthai.co.in) | Firebase Hosting (`aegis-health-app-90697`), **24 prerendered SEO routes** + `sitemap.xml` + `rss.xml` + RE2 trailing-slash `301` |
| **Firebase Hosting Fallback** | [https://aegis-health-app-90697.web.app](https://aegis-health-app-90697.web.app) | Firebase Hosting default origin (targeted by nightly Playwright smoke) |
| **Production Edge API** | [https://api.aegishealthai.co.in](https://api.aegishealthai.co.in) | Cloudflare Worker `aegishealthai-edge` (Smart Placement, AI Gateway `aegishealthai`, 32 route paths) |
| **Scale-to-Zero L4 GPU HAI-DEF** | `aegis-medgemma-l4`, `aegis-txgemma-l4`, `aegis-med-encoders-l4` (`asia-southeast1`) | Private OIDC Cloud Run NVIDIA L4 GPU services (`$0/hr` idle, `--min-instances=0 --max-instances=1`) |
| **Cloud Functions v2** | `us-central1` + `asia-south1` (`aegis-health-app-90697`) | Node.js 22 Firebase Cloud Functions Gen 2 (`12` triggers incl. `inboundLabWebhook` in `asia-south1`) |
| **GCP & AWS Clinical AI Services** | `asia-south1` (FHIR R4, DICOM Store, Model Armor) · `ap-south-1` (AWS Mumbai Bedrock & Comprehend Medical) · `global` (Vertex AI, Discovery Engine) | Multi-cloud clinical residency (`aegis-health-app-90697` + `ap-south-1`) |

---

## 2. CI/CD Deployment Topology

```mermaid
flowchart LR
    Push["Push to main / workflow_dispatch"] --> DeployWF["deploy.yml (Node 22)"]
    DeployWF --> Build["npm ci -> lint -> functions build -> npm test -> docs:check -> npm run build"]
    Build --> SecretSync["gcloud: Sync RESEND_API_KEY -> GCP Secret Manager"]
    SecretSync --> FBDeploy["firebase deploy --only hosting,functions,firestore:rules,firestore:indexes,storage --force"]
    FBDeploy -- "workflow_run (success) + Daily 01:00 UTC" --> Smoke["ci-smoke.yml (Playwright smoke.spec.ts -> aegis-health-app-90697.web.app)"]

    AllPush["Any push / PR"] --> GG["ggshield.yml (GitGuardian v1.55.0)"]
    AllPush --> DocsWF["docs-auto-sync.yml (PR: docs:check | main: docs:sync auto-commit)"]

    Manual["Manual Operator / CLI"] --> Wrangler["wrangler deploy (workers/aegishealthai-edge -> api.aegishealthai.co.in)"]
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

# 4. Build SPA (runs prebuild secret check, Vite build, 24-route prerender + sitemap/rss, postbuild dist scan)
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
npx --no-install wrangler secret put GCP_VERTEX_SA_JSON           # Primary Vertex AI / FHIR / DICOM / Model Armor / TTS / OIDC SA
npx --no-install wrangler secret put GEMINI_API_KEY               # Secondary AI Studio fallback
npx --no-install wrangler secret put TURNSTILE_SECRET             # Cloudflare Turnstile verification
npx --no-install wrangler secret put NVIDIA_NIM_API_KEY           # Real-time NVIDIA NIM Specialist Safety Auditor ($0 Inception)
npx --no-install wrangler secret put BEDROCK_API_KEY              # Native AWS Mumbai Bedrock Converse API (ap-south-1)
npx --no-install wrangler secret put BEDROCK_MANTLE_API_KEY       # Optional Bedrock Mantle fallback
npx --no-install wrangler secret put AWS_COMPREHEND_ACCESS_KEY_ID # Amazon Comprehend Medical (SNOMED/ICD-10/RxNorm)
npx --no-install wrangler secret put AWS_COMPREHEND_SECRET_ACCESS_KEY
npx --no-install wrangler secret put MEDGEMMA_CLOUDRUN_URL        # Private https://aegis-medgemma-l4-*.a.run.app
npx --no-install wrangler secret put TXGEMMA_CLOUDRUN_URL         # Private https://aegis-txgemma-l4-*.a.run.app
npx --no-install wrangler secret put MED_ENCODERS_CLOUDRUN_URL    # Private https://aegis-med-encoders-l4-*.a.run.app
npx --no-install wrangler secret put LAB_WEBHOOK_SECRET           # Inbound Lab HMAC webhook signing secret
npx --no-install wrangler secret put CF_AIG_TOKEN                 # Optional Cloudflare AI Gateway auth token

# Deploy to api.aegishealthai.co.in:
npx --no-install wrangler deploy

# Verify live readiness (all 20 health flags true):
curl -s https://api.aegishealthai.co.in/api/health
```

### 4.3 Enable / Verify Firestore 180-Day Specialist Lounge TTL Policy
```bash
gcloud firestore fields ttls update expireAt \
  --collection-group=messages \
  --enable-ttl \
  --project=aegis-health-app-90697
```

### 4.4 Deploy Scale-to-Zero Cloud Run NVIDIA L4 GPU HAI-DEF Services (`asia-southeast1`)
All 3 services bake weights during Cloud Build via Secret Manager `HF_TOKEN` and deploy strictly `--min-instances=0 --max-instances=1 --no-gpu-zonal-redundancy --no-allow-unauthenticated --clear-secrets` (`$0/hr` idle, zero runtime HF tokens, `roles/run.invoker` exclusively for `aegis-edge-ai@aegis-health-app-90697.iam.gserviceaccount.com`):

```bash
# 1. MedGemma 2 26B-A4B MoE (UD-Q4_K_XL + mmproj-BF16 on llama.cpp CUDA)
./cloudrun/medgemma/deploy.sh asia-southeast1 26b-baked

# 2. TxGemma 9B Chat (Q6_K on llama.cpp CUDA + deterministic pharmacology flags)
./cloudrun/txgemma/deploy.sh asia-southeast1

# 3. MedSigLIP-448 + HeAR shared encoders service
./cloudrun/med-encoders/deploy.sh asia-southeast1 baked

# 4. After live OIDC verification succeeds, prune any superseded Artifact Registry digests
#    to keep idle storage lean (~35 GB total across the 3 active images):
gcloud artifacts docker images list \
  asia-southeast1-docker.pkg.dev/aegis-health-app-90697/cloud-run-source-deploy \
  --include-tags --project=aegis-health-app-90697
```

---

## 5. Rollback Procedures

- **Firebase Hosting Rollback:** Use the Firebase Console → Hosting → Release History → **Rollback** on the previous verified release, or revert the commit on `main` and re-run `deploy.yml`. If `public/sw.js` was modified, increment the Service Worker cache version (`aegis-health-ai-v*`) so clients immediately drop broken caches.
- **Cloudflare Edge Worker Rollback:** Run `cd workers/aegishealthai-edge && npx --no-install wrangler deployments list` followed by `npx --no-install wrangler rollback <DEPLOYMENT_ID>`.
- **Cloud Run L4 GPU Service Rollback:** Route 100% traffic back to the previous ready revision via `gcloud run services update-traffic <SERVICE> --to-revisions=<PREV_REV>=100 --region=asia-southeast1 --project=aegis-health-app-90697`.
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

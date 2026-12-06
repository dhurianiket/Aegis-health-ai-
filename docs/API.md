# Complete API Reference — `Aegis-health-ai-`

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`SECURITY.md`](SECURITY.md) · [`ERROR_HANDLING.md`](ERROR_HANDLING.md) · [`ENVIRONMENT.md`](ENVIRONMENT.md)

---

## 1. Backend Surface Overview

Aegis Health AI exposes **four distinct backend runtimes** plus direct public clinical/payment APIs from the browser:

1. **Cloudflare Edge Worker (`workers/aegishealthai-edge` at `https://api.aegishealthai.co.in`):** Production API gateway handling all AI inference (Vertex AI Gemini 4, Context Caching, true SSE streaming), Model Armor, sentence-buffered & Rx Specialist Dosing Guards, pre-send Indian PHI De-ID, Cloud Healthcare FHIR R4 & DICOMweb (`STOW-RS`/`QIDO-RS`/`WADO-RS`), NHA ABDM v3 Edge Bridge, private OIDC routing to 3 Cloud Run L4 GPU HAI-DEF services, Vertex Clinical Search, Cloud TTS, Ambient Audio Transcription (`Vertex` + Mumbai `Voxtral 24B` fallback), Air Quality, Turnstile verification, NVIDIA NIM Safety Auditor, AWS Mumbai Bedrock (`ap-south-1` Converse) + Comprehend Medical, and HMAC Lab Webhooks (**32** detected path literals).
2. **Scale-to-Zero Cloud Run NVIDIA L4 GPU HAI-DEF Fleet (`cloudrun/` in `asia-southeast1`, `$0/hr` idle):** **3** private `--no-allow-unauthenticated` GPU microservices authenticated via short-lived Google OIDC JWTs from `aegis-edge-ai` (`aegis-medgemma-l4`, `aegis-txgemma-l4`, `aegis-med-encoders-l4`).
3. **Firebase Cloud Functions Gen 2 (`functions/src/`, `us-central1` + `asia-south1`):** **12** deployed triggers handling Auth Blocking (`beforeUserCreated`), Resend transactional/login emails, reCAPTCHA v3 verification, founder phone linking, DPDP Act 2023 Sec 12 server-side erasure (`requestDpdpErasure`), Razorpay Orders/Verify/Webhook, transactional `redeemLaunchCoupon`, HMAC-SHA256 `inboundLabWebhook` (`asia-south1`), and GitHub -> Jules webhooks.
4. **Local Express Shell (`server.ts`, `127.0.0.1:3000`):** Minimal Node 22 dev/static host (`GET /api/health` + Vite middleware / `dist/` static fallback). Contains **zero** AI, FHIR, or business logic.

---

## 2. Primary AI Request Flow (`/api/ai/generate`)

```mermaid
sequenceDiagram
    actor User as Browser SPA (geminiClient.ts)
    participant Edge as CF Worker (api.aegishealthai.co.in)
    participant JWKS as Google JWKS (6h cache)
    participant Turnstile as CF Turnstile siteverify
    participant Armor as GCP Model Armor (asia-south1)
    participant Gateway as CF AI Gateway (aegishealthai)
    participant Vertex as GCP Vertex AI (OAuth2 SA)
    participant Studio as Google AI Studio Fallback

    User->>Edge: POST /api/ai/generate (Bearer Firebase JWT, X-Turnstile-Token, X-Aegis-Feature)
    Edge->>JWKS: Verify RS256 JWT (iss, aud, exp, iat, auth_time, WebCrypto)
    Edge->>Edge: Enforce IP (60/m) & UID (40/m) Rate Limits + 6MB Proto-Safe JSON Parse
    opt TURNSTILE_SECRET set & token present (or TURNSTILE_ENFORCE=true)
        Edge->>Turnstile: POST /siteverify (validate hostname allowlist)
    end
    opt GCP_VERTEX_SA_JSON + MODEL_ARMOR_TEMPLATE_ID set
        Edge->>Armor: sanitizeUserPrompt (text-only <=16KB, 3.5s fail-open)
        alt pi_and_jailbreak or malicious_uris MATCH_FOUND
            Edge-->>User: 400 MODEL_ARMOR_BLOCKED (X-Model-Armor: blocked)
        end
    end
    Edge->>Gateway: Vertex AI request (no-log-payload, skip-cache, OAuth2 Bearer)
    Gateway->>Vertex: generateContent (gemini-4-hydrogen / gemini-4-argon)
    alt Gateway 401/502+ failover -> Direct Vertex; 403/404/5xx -> AI Studio fallback
        Edge->>Studio: POST v1beta/models/{model}:generateContent (x-goog-api-key)
    end
    opt X-Aegis-Feature == "specialist"
        Edge->>Edge: applyLoungeOutputGuard (EN/HI/Hinglish dosing detector -> SAFE_DOSING_REPLY)
    end
    Edge-->>User: 200 JSON (Cache-Control: no-store, X-AI-Provider, X-Aegis-Output-Guard)
```

---

## 3. Cloudflare Edge Worker API (`workers/aegishealthai-edge`)

### 3.1 Cross-Cutting Edge Controls
- **CORS Allowlist (`workers/aegishealthai-edge/src/index.ts:88-95, 465`):** `https://aegishealthai.co.in`, `https://www.aegishealthai.co.in`, `https://aegis-health-app-90697.web.app`, `https://aegis-health-app-90697.firebaseapp.com`, `http://localhost:5173`, `http://localhost:4173`. Unknown origins fall back to `https://aegishealthai.co.in` (never reflects arbitrary origins). `Access-Control-Allow-Methods` allows `"POST, GET, DELETE, OPTIONS"` (enabling browser preflights for `DELETE /api/fhir/records`).
- **Authentication (`index.ts:98-238`):** Strictly Firebase RS256 ID Tokens verified via native WebCrypto against `https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com` (cached 6h). Zero static shared secret fallback. *(Note: `X-Firebase-AppCheck` is listed in CORS headers, but is not read or verified in Worker code.)*
- **Payload Protection (`payloadSecurity.ts`):** Rejects `__proto__`, `constructor`, and `prototype` recursively (depth 20) with `400`, and enforces per-route payload caps (`413`).
- **Rate Limiting (`index.ts:352-457`):** Uses `CF-Connecting-IP` (ignores spoofable `X-Forwarded-For`). Invokes optional `IP_RATE_LIMITER`/`USER_RATE_LIMITER` bindings (currently unbound in `wrangler.json`) and always enforces isolate-local 60s sliding maps (max 10,000 entries), returning `429` + `Retry-After`.
- **Caching Policy (`index.ts:420-434`):** All dynamic routes emit `Cache-Control: no-store, private` and `Pragma: no-cache`; only `/.well-known/security.txt` emits `public, max-age=86400`.

### 3.2 Complete Edge Worker Route Table (Phases 0–5.3 Live Surface)

| # | Method & Path | Auth | Rate Limits (60s) | Max Body | Upstream & Key Behavior | Status / Diagnostic Headers |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `OPTIONS *` | None | None | N/A | CORS preflight (`204`) | `Access-Control-Allow-*` |
| 2 | `ANY /.well-known/security.txt`, `/security.txt` | None | None | N/A | Static RFC 9116 security policy (also bound to apex `aegishealthai.co.in/.well-known/security.txt`) | `200 text/plain`, `max-age=86400` |
| 3 | `ANY /api/health`, `/health` | None | None | N/A | **20** readiness flags: `vertexAiConfigured`, `clinicalSearchConfigured`, `fhirStoreConfigured`, `dicomStoreConfigured`, `abdmBridgeReady`, `modelArmorConfigured`, `cloudTtsConfigured`, `airQualityConfigured`, `nimConfigured`, `bedrockConfigured`, `contextCacheConfigured`, `audioTranscribeConfigured`, `phiDeidentifyConfigured`, `clinicalOntologiesConfigured`, `sseStreamingEnabled`, `medgemmaConfigured`, `txgemmaConfigured`, `medEncodersConfigured` | `200 JSON` |
| 4 | `POST /api/fhir/sync` | Firebase RS256 JWT | IP 30 / UID 20 | 2 MB | Sanitizes FHIR R4 Bundle (max 150 entries; 7 allowed types), pins tenant prefix `u-<16hex(SHA256(uid))>`, executes idempotent `PUT` transaction on Cloud Healthcare FHIR (`asia-south1`) | `200`, `X-AI-Provider: cloud-healthcare-fhir`; `400/401/413/429/499/502/503` |
| 5 | `GET /api/fhir/status` | Firebase RS256 JWT | IP 30 / UID 20 | N/A | Checks `Patient/{prefix}-self` + parallel `_summary=count` for `Observation`, `DiagnosticReport`, `DocumentReference` | `200 { configured, synced, counts }`; `401/429/499/502/503` |
| 6 | `DELETE /api/fhir/records` | Firebase RS256 JWT | IP 30 / UID 20 | N/A | Searches up to 100 resources/type, verifies `id.startsWith(prefix + "-")`, executes cascading FHIR transaction `DELETE` (children then `Patient`) | `200 { status: "deleted", deletedCount }`; `401/429/499/502/503` |
| 7 | `GET/POST /api/dicom/studies`, `GET /api/dicom/studies/:studyUid/metadata`, `GET /api/dicom/studies/:studyUid/rendered`, `DELETE /api/dicom/studies/:studyUid` | Firebase RS256 JWT | IP 30 / UID 20 | 20 MB upload / 4 MB rendered | Zero-IDOR Mumbai Cloud Healthcare DICOMweb (`asia-south1`, `aegis-dicom-store`) with Part 10 `DICM` magic-byte check, FHIR-pinned tenant ownership (`404` for non-owners), WADO-RS JPEG preview, and DPDP deletion | `200/201`, `Cache-Control: no-store, private`; `400/401/404/413/429/502` |
| 8 | `GET /api/abdm/status`, `POST /api/abdm/v3/m1/otp/request`, `POST /api/abdm/v3/m1/otp/verify`, `POST /api/abdm/v3/m2/care-contexts/link`, `POST /api/abdm/v3/m3/consent/notify` | Firebase RS256 JWT | IP 30 / UID 20 | 64 KB | NHA ABDM v3 Edge Gateway Bridge (host allowlisted to NHA endpoints; simulation mode when credentials absent) with server-computed SHA-256 provenance receipts | `200`, `X-Request-Id` |
| 9 | `POST /api/audio/synthesize` | Firebase RS256 JWT | IP 30 / UID 20 | 16 KB | Strips markdown, caps 3,000 chars, clamps `speakingRate [0.75, 1.75]`, 10 Indic languages -> `texttospeech.googleapis.com/v1/text:synthesize` (`MP3`) | `200 { audioContent, contentType: "audio/mpeg", provider }`; `X-AI-Provider: google-cloud-tts` |
| 10 | `POST /api/audio/transcribe` | Firebase RS256 JWT | IP 30 / UID 20 | 12 MB | Ambient Indic OPD Audio Scribe (`en-IN`, `hi-IN`, `mr-IN`, Hinglish): primary Vertex AI multimodal transcribe with automatic failover to Mumbai Bedrock `mistral.voxtral-small-24b-2507` on Vertex 5xx | `200 { transcript, language, provider }`; `X-AI-Provider` |
| 11 | `POST /api/environment/air-quality` | Firebase RS256 JWT | IP 30 / UID 20 | 4 KB | Validates `latitude [-90,90]`, `longitude [-180,180]` -> `airquality.googleapis.com/v1/currentConditions:lookup` | `200 { aqi, category, dominantPollutant, pm25, pm10, healthAdvice }`; `X-AI-Provider: google-air-quality` |
| 12 | `POST /api/turnstile/verify` | None | IP 30 | 8 KB | Verifies `body.token` or `X-Turnstile-Token` via `challenges.cloudflare.com/turnstile/v0/siteverify` + hostname allowlist | `200 { success: true }`, `400`, `413`, `429`, `500` |
| 13 | `POST /api/ai/generate`, `POST /api/ai/stream`, `POST /api/ai/context-cache` | Firebase RS256 JWT (+ optional Turnstile) | IP 60 / UID 40 | 6 MB | Model Armor -> Vertex AI (`gemini-4-hydrogen` / `gemini-4-argon`, Context Caching, true token-by-token SSE with sentence-buffered Specialist Dosing Guard) -> AI Studio fallback; tools restricted to `googleSearch` | `X-Auth-Method`, `X-Request-Id`, `X-AI-Provider`, `X-AI-Gateway`, `X-Aegis-Output-Guard`, `X-Model-Armor` |
| 14 | `POST /api/ai/medgemma` | Firebase RS256 JWT | IP 30 / UID 20 | 10 MB | Model Armor + mandatory pre-send Indian PHI De-ID + Google OIDC JWT -> private `aegis-medgemma-l4` (`google/medgemma-2-26B-A4B-it` MoE on L4 GPU) + Specialist Dosing Guard on chat/lounge outputs | `200`, `X-AI-Provider: cloudrun-medgemma`, `X-Model-Armor`, `X-Aegis-Output-Guard` |
| 15 | `POST /api/ai/txgemma` | Firebase RS256 JWT | IP 30 / UID 20 | 256 KB | Model Armor + mandatory pre-send Indian PHI De-ID + Google OIDC JWT -> private `aegis-txgemma-l4` (`google/txgemma-9b-chat` Q6_K on L4 GPU) + deterministic renal/hepatic/CYP3A4 flags + **always-on Specialist Dosing Guard** | `200`, `X-AI-Provider: cloudrun-txgemma`, `X-Model-Armor`, `X-Aegis-Output-Guard` |
| 16 | `POST /api/ai/med-image-triage`, `POST /api/ai/respiratory-screen` | Firebase RS256 JWT | IP 30 / UID 20 | 10 MB | Google OIDC JWT -> private `aegis-med-encoders-l4` (`google/medsiglip-448` zero-shot scan triage + longitudinal delta; `google/hear` 10s cough/breath acoustics + AQI) | `200`, `X-AI-Provider: cloudrun-med-encoders` |
| 17 | `POST /api/ai/clinical-search` | Firebase RS256 JWT | IP 60 / UID 40 | 16 KB | Vertex AI Discovery Engine (`aegis-clinical-search`, `global`); strips HTML tags via linear-time `sanitizeDiscoverySnippet` | `200 { query, engine, totalSize, summary, references, results }`; `X-AI-Provider: discovery-engine` |
| 18 | `POST /api/clinical/deidentify`, `POST /api/clinical/normalize-codes` | Firebase RS256 JWT | IP 30 / UID 20 | 256 KB | Server-side Indian PHI scrubbing (Aadhaar, PAN, phone, names, dates) + Amazon Comprehend Medical (`SNOMED CT`, `ICD-10-CM`, `RxNorm`) strictly on de-identified clinical phrases | `200 JSON` |
| 19 | `POST /api/ai/nim` | Firebase RS256 JWT | Shared `ai` IP 60 / UID 40 | 1 MB | Model Armor + strict NIM model allowlist (`nemotron-3.5-lightning-30b-a3b`, `nemotron-3.5-content-safety`, `nemotron-3.5-super-vl-120b-a12b`, `gliner2-pii`) + Specialist Dosing Guard on lounge calls | Upstream status/body; `X-Provider: nvidia-nim`, `X-Request-Id` |
| 20 | `GET /api/ai/bedrock/models`, `POST /api/ai/bedrock`, `POST /api/bedrock/converse` | GET: None · POST: Firebase RS256 JWT | Shared `ai` IP 60 / UID 40 | 4 MB | Native AWS Bedrock Mumbai (`ap-south-1`) Converse API (with Mantle fallback) with strict allowlist (`global.anthropic.claude-sonnet-4-6`, `global.amazon.ergo-1.0`, `mistral.mistral-large-3-675b-instruct` vision, `qwen.qwen3-vl-235b-a22b`, `moonshotai.kimi-k2.5`, `mistral.voxtral-small-24b-2507`, `openai.gpt-oss-safeguard-120b`) + Model Armor + Dosing Guard | Upstream status/body; `X-Provider: aws-bedrock`, `X-Model-Used` |
| 21 | `POST /api/integrations/lab/webhook` | HMAC-SHA256 (`X-Lab-Signature-256` or `X-Webhook-Signature` vs `LAB_WEBHOOK_SECRET`) | IP 60 | 256 KB | Constant-time HMAC verification (for full transactional Firestore persistence into `users/{uid}/inboundLabReports`, partner labs post directly to Gen 2 `inboundLabWebhook` in `asia-south1`) | `200`, `400/401/413/429/503` |
| 22 | Fallback `*` | None | None | N/A | Unmatched routes | `404 { error: "Not Found", request_id }` |

### 3.3 Scale-to-Zero Cloud Run NVIDIA L4 GPU Microservices (`cloudrun/`, `asia-southeast1`)
All three services deploy strictly `--no-allow-unauthenticated --min-instances=0 --max-instances=1 --no-gpu-zonal-redundancy --clear-secrets` (`$0/hr` idle, `HTTP 403` unauthenticated), with `roles/run.invoker` granted exclusively to `aegis-edge-ai@aegis-health-app-90697.iam.gserviceaccount.com`:

| Service & Live Revision | Endpoint(s) | Hosted Model & Runtime |
| --- | --- | --- |
| **`aegis-medgemma-l4`** (`00006-9j5`) | `GET /status`, `POST /v1/medgemma/infer` | `google/medgemma-2-26B-A4B-it` MoE (`UD-Q4_K_XL` 15.84 GB + `mmproj-BF16` 1.11 GB on `llama.cpp` CUDA) + deterministic Python calculators (CKD-EPI 2021, FIB-4, HOMA-IR) |
| **`aegis-txgemma-l4`** (`00001-2kt`) | `GET /status`, `POST /v1/txgemma/infer` | `google/txgemma-9b-chat` (near-lossless `Q6_K` 7.59 GB on `llama.cpp` CUDA) + deterministic renal, hepatic, CYP3A4, NSAID-bleed, and levothyroxine-spacing flags |
| **`aegis-med-encoders-l4`** (`00006-t4f`) | `GET /status`, `POST /v1/medsiglip/triage`, `POST /v1/hear/screen` | `google/medsiglip-448` (L4 BF16 zero-shot CXR/Derm/ECG + longitudinal cosine) + CPU-isolated `google/hear` (512-dim respiratory embedding + AQI context) |

---

## 4. Firebase Cloud Functions v2 (`functions/src/`)

All Gen 2 Cloud Functions run Node 22 (`us-central1` default; `inboundLabWebhook` pinned to `asia-south1`).

| Export | Trigger Type | Auth / Verification | Secrets / Env | Behavior & Contract |
| --- | --- | --- | --- | --- |
| `verifyRecaptcha` (`functions/src/index.ts`) | `onCall` | Unauthenticated; proto-guarded plain object | `RECAPTCHA_SECRET_KEY` | Calls Google `recaptcha/api/siteverify`; requires `success && score >= 0.5`. Returns `{ verified: true }`. |
| `linkFounderPhoneNumber` (`index.ts`) | `onCall` | Firebase Auth + `email === "dhurianiket@gmail.com"` + `email_verified === true` | None | Deletes any orphaned UID holding founder phone and updates founder UID's `phoneNumber`. |
| `beforeCreate` (`index.ts`) | `beforeUserCreated` Auth Blocking | Identity Platform hook | None | Blocks password/email signups with malformed addresses, RFC 2606 reserved domains, reserved TLDs, and 16 disposable email domains (OWASP A07:2025). |
| `sendClinicalEmail` (`index.ts`) | `onCall` | Firebase Auth + **`request.auth.token.admin === true`** | `RESEND_API_KEY` | Accepts `{ to, subject, text }` (rejects raw `html`), escapes HTML, wraps in `renderEmailLayout`, sends via Resend (`care@aegishealthai.co.in`). |
| `notifyLogin` (`index.ts`) | `onCall` | Firebase Auth + `token.email` | `RESEND_API_KEY` | Sends login notification email strictly to caller's verified `token.email`. |
| `requestDpdpErasure` (`index.ts`) | `onCall` | Firebase Auth (`request.auth.uid`) + validated `profileId`/`receiptId` | None | Persists tamper-proof DPDP Act 2023 Sec 12 receipt to `users/{uid}/erasureRequests/{receiptId}` (72h SLA) and supports immediate cascading Firestore + Storage deletion. |
| `createRazorpayOrder` (`billingFunctions.ts`) | `onCall` | Firebase Auth (`request.auth.uid`) | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Server-side Razorpay Order creation with verified plan pricing (eliminates client-forged order amounts). |
| `verifyRazorpayPayment` (`billingFunctions.ts`) | `onCall` | Firebase Auth + HMAC-SHA256 Razorpay signature check | `RAZORPAY_KEY_SECRET` | Verifies checkout signature and updates server-only `users/{uid}/subscription/main`. |
| `razorpayWebhook` (`billingFunctions.ts`) | `onRequest` HTTP | Constant-time HMAC-SHA256 (`x-razorpay-signature`) | `RAZORPAY_WEBHOOK_SECRET` | Handles asynchronous Razorpay payment/subscription lifecycle events idempotently. |
| `redeemLaunchCoupon` (`billingFunctions.ts`) | `onCall` | Firebase Auth (`request.auth.uid`) | None | Transactional Firestore coupon redemption updating locked `users/{uid}/subscription/main`. |
| `inboundLabWebhook` (`labWebhook.ts`) | `onRequest` HTTP (`asia-south1`) | Constant-time HMAC-SHA256 + `±300s` replay guard | `LAB_WEBHOOK_SECRET` | Persists verified NABL partner lab reports transactionally into locked `users/{uid}/inboundLabReports/{deliveryId}` with deterministic idempotency keys and immutable audit logs. |
| `handleGitHubWebhook` (`julesWebhook.ts`) | `onRequest` HTTP | Constant-time HMAC-SHA256 (`x-github-signature-256`) | `GITHUB_WEBHOOK_SECRET`, `GEMINI_API_KEY`, `JULES_AUTH_TOKEN` | On GitHub `issues` `labeled` (`jules-fix` \| `jules-feature`), creates a Jules session and logs to `users/developer_agent_jules/julesSessions/{sessionId}`. |

### Non-Trigger Modules Exported from `functions/src/`
- **`PaperclipJulesCoordinator` (`paperclipJulesCoordinator.ts`):** Plain ES class (not a deployed HTTP/callable trigger) orchestrating Jules session creation, plan validation via `@google/genai`, polling, and Hermes failover. *(Known bugs: polling/approval calls send `GEMINI_API_KEY` as Bearer token to `jules.googleapis.com`; failover URL `/api/hermes/fallback` does not exist; `validateJulesPlan` fails open on exception.)*
- **`emailService.ts`:** Resend SDK wrapper (`care@aegishealthai.co.in`) with `escapeHtml`, `sanitizeEmailUrl` (`https:`/`mailto:` only), and 5 templates (`sendLoginNotificationEmail`, `sendWelcomeEmail`, `sendPhlebotomyRequisitionEmail`, `sendLabAnalysisReadyEmail`, `sendCriticalTriageAlertEmail`). Currently only `sendTransactionalEmail` and `sendLoginNotificationEmail` are wired to Cloud Functions.

---

## 5. Local Express Server (`server.ts`) & Client External APIs

- **Express Server (`server.ts:1-54`):** Binds `process.env.HOST || "127.0.0.1"` on hardcoded port `3000`. Disables `x-powered-by`, applies `express-rate-limit` (15m window: `100` prod / `5000` dev) and `express.json({ limit: "1mb" })`, exposes `GET /api/health` (`200 { status: "ok", timestamp }`), mounts Vite middleware in dev, or serves `dist/` + `index.html` fallback in prod.
- **Direct Client External APIs:**
  - **NLM RxNav (`drugInteractionService.ts`):** `GET https://rxnav.nlm.nih.gov/REST/approximateTerm.json` & `rxcui.json` (1.5s timeout, `localStorage` cache).
  - **OpenFDA (`drugInteractionService.ts`):** `GET https://api.fda.gov/drug/event.json` & `label.json` (1.5s timeout, `localStorage` cache).
  - **Razorpay Checkout (`razorpayService.ts`):** Loads `https://checkout.razorpay.com/v1/checkout.js`.

---

## 6. Auto-Synced Routes, Worker Config & Cloud Functions Matrix

<!-- AUTO-SYNC:START:api-routes-matrix -->
### Cloudflare Worker Runtime Config (`workers/aegishealthai-edge/wrangler.json`)
| Property | Verified Value |
| --- | --- |
| Name & Entry | `aegishealthai-edge` -> `src/index.ts` |
| Mounted Routes | `api.aegishealthai.co.in/*` (zone `aegishealthai.co.in`), `aegishealthai.co.in/.well-known/security.txt` (zone `aegishealthai.co.in`) |
| `workers_dev` / `preview_urls` | `false` / `false` |
| Smart Placement & Compat | `smart` · `2026-09-20` · `nodejs_compat`, `enable_request_signal` |
| CORS `ALLOWED_ORIGINS` | `https://aegishealthai.co.in`, `https://www.aegishealthai.co.in`, `https://aegis-health-app-90697.web.app`, `https://aegis-health-app-90697.firebaseapp.com`, `http://localhost:5173`, `http://localhost:4173` |
| CORS `Access-Control-Allow-Methods` | `POST, GET, DELETE, OPTIONS` |
| Detected Worker Path Literals | `/.well-known/security.txt`, `/api/abdm/status`, `/api/abdm/v3/m1/otp/request`, `/api/abdm/v3/m1/otp/verify`, `/api/abdm/v3/m2/care-contexts/link`, `/api/abdm/v3/m3/consent/notify`, `/api/ai/bedrock`, `/api/ai/bedrock/models`, `/api/ai/clinical-search`, `/api/ai/context-cache`, `/api/ai/generate`, `/api/ai/med-image-triage`, `/api/ai/medgemma`, `/api/ai/nim`, `/api/ai/respiratory-screen`, `/api/ai/stream`, `/api/ai/txgemma`, `/api/audio/synthesize`, `/api/audio/transcribe`, `/api/bedrock/converse`, `/api/clinical/deidentify`, `/api/clinical/normalize-codes`, `/api/dicom/studies`, `/api/environment/air-quality`, `/api/fhir/records`, `/api/fhir/status`, `/api/fhir/sync`, `/api/health`, `/api/integrations/lab/webhook`, `/api/turnstile/verify`, `/health`, `/security.txt` |

### Worker Plaintext `vars` (`wrangler.json`)
| Variable | Value |
| --- | --- |
| `FIREBASE_PROJECT_ID` | `aegis-health-app-90697` |
| `CLOUDFLARE_ACCOUNT_ID` | `ca163e8753d019d7dfa1937535d7ea57` |
| `CF_AI_GATEWAY_ID` | `aegishealthai` |
| `BEDROCK_REGION` | `ap-south-1` |
| `BEDROCK_MANTLE_ENDPOINT` | `https://bedrock-mantle.us-east-1.api.aws/v1` |
| `GCP_VERTEX_LOCATION` | `global` |
| `DISCOVERY_ENGINE_ID` | `aegis-clinical-search` |
| `DISCOVERY_ENGINE_LOCATION` | `global` |
| `HEALTHCARE_LOCATION` | `asia-south1` |
| `HEALTHCARE_DATASET_ID` | `aegis-health-india` |
| `HEALTHCARE_FHIR_STORE_ID` | `aegis-fhir-r4` |
| `HEALTHCARE_DICOM_STORE_ID` | `aegis-dicom-store` |
| `ABDM_CM_ID` | `sbx` |
| `ABDM_HIP_ID` | `IN2710001824` |
| `MODEL_ARMOR_LOCATION` | `asia-south1` |
| `MODEL_ARMOR_TEMPLATE_ID` | `aegis-clinical-guard` |
| `MEDGEMMA_ENABLED` | `true` |
| `TXGEMMA_ENABLED` | `true` |
| `MED_ENCODERS_ENABLED` | `true` |

### Deployed Firebase Cloud Functions Triggers (`functions/src/`)
| Exported Function | Gen 2 Trigger | Source File |
| --- | --- | --- |
| `verifyRecaptcha` | `onCall` | `functions/src/index.ts` |
| `linkFounderPhoneNumber` | `onCall` | `functions/src/index.ts` |
| `beforeCreate` | `beforeUserCreated` | `functions/src/index.ts` |
| `sendClinicalEmail` | `onCall` | `functions/src/index.ts` |
| `notifyLogin` | `onCall` | `functions/src/index.ts` |
| `requestDpdpErasure` | `onCall` | `functions/src/index.ts` |
| `handleGitHubWebhook` | `onRequest` | `functions/src/julesWebhook.ts` |
| `inboundLabWebhook` | `onRequest` | `functions/src/labWebhook.ts` |
| `createRazorpayOrder` | `onCall` | `functions/src/razorpay.ts` |
| `verifyRazorpayPayment` | `onCall` | `functions/src/razorpay.ts` |
| `razorpayWebhook` | `onRequest` | `functions/src/razorpay.ts` |
| `redeemLaunchCoupon` | `onCall` | `functions/src/razorpay.ts` |
<!-- AUTO-SYNC:END:api-routes-matrix -->

---

## 7. Standard API Contract & Error Envelope Rules

### Standard Error Response Shape (Edge Worker)
```json
{
  "error": "Prompt Rejected by Security Policy",
  "message": "Human-readable safe summary (zero stack traces or PHI)",
  "code": "MODEL_ARMOR_BLOCKED",
  "request_id": "cf-ray-or-trace-id"
}
```

### Mandatory API Design Rules
1. **Authenticate Every Protected Route:** All Edge Worker clinical/AI/FHIR/TTS/AQI/Search endpoints MUST verify RS256 Firebase JWT (`Authorization: Bearer <idToken>`) against Google JWKS; webhook endpoints MUST enforce constant-time HMAC-SHA256 verification.
2. **Validate & Sanitize All Payloads:** Parse JSON strictly through `payloadSecurity.ts` (blocking `__proto__`, `constructor`, `prototype` keys and enforcing size ceilings).
3. **Zero PHI Caching or Logging:** Return `Cache-Control: no-store, private` on all sensitive endpoints and pass `cf-aig-collect-log-payload: false` + `cf-aig-skip-cache: true` to Cloudflare AI Gateway.
4. **Strict CORS Allowlist:** Only serve origins explicitly listed in `ALLOWED_ORIGINS` (never wildcard `*` on authenticated clinical routes).
5. **Consistent Safe Errors:** Never expose upstream credentials, GCP service-account details, or raw internal stack traces in HTTP error responses (see [`ERROR_HANDLING.md`](ERROR_HANDLING.md)).

# Complete API Reference — `Aegis-health-ai-`

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`SECURITY.md`](SECURITY.md) · [`ERROR_HANDLING.md`](ERROR_HANDLING.md) · [`ENVIRONMENT.md`](ENVIRONMENT.md)

---

## 1. Backend Surface Overview

Aegis Health AI exposes **three distinct backend runtimes** plus direct public clinical/payment APIs from the browser:

1. **Cloudflare Edge Worker (`workers/aegishealthai-edge` at `https://api.aegishealthai.co.in`):** Production API gateway handling all AI inference, Model Armor, Dosing Guard, Cloud Healthcare FHIR R4, Vertex Clinical Search, Cloud TTS, Air Quality, Turnstile verification, NVIDIA NIM, AWS Bedrock Mantle, and HMAC Lab Webhooks (16 routes total).
2. **Firebase Cloud Functions Gen 2 (`functions/src/`, default `us-central1`):** **7** deployed triggers handling Auth Blocking (`beforeUserCreated`), Resend transactional/login emails, reCAPTCHA v3 verification, founder phone linking, DPDP Act 2023 Sec 12 server-side erasure (`requestDpdpErasure`), and GitHub -> Jules webhooks.
3. **Local Express Shell (`server.ts`, `127.0.0.1:3000`):** Minimal Node 22 dev/static host (`GET /api/health` + Vite middleware / `dist/` static fallback). Contains **zero** AI, FHIR, or business logic.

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

### 3.2 Complete Edge Worker Route Table (All 16 Routes)

| # | Method & Path | Auth | Rate Limits (60s) | Max Body | Upstream & Key Behavior | Status / Diagnostic Headers |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `OPTIONS *` | None | None | N/A | CORS preflight (`204`) | `Access-Control-Allow-*` |
| 2 | `ANY /.well-known/security.txt`, `/security.txt` | None | None | N/A | Static RFC 9116 security policy (also bound to apex `aegishealthai.co.in/.well-known/security.txt`) | `200 text/plain`, `max-age=86400` |
| 3 | `ANY /api/health`, `/health` | None | None | N/A | Readiness flags: `vertexAiConfigured`, `clinicalSearchConfigured`, `fhirStoreConfigured`, `fhirRegion`, `modelArmorConfigured`, `cloudTtsConfigured`, `airQualityConfigured` | `200 JSON` |
| 4 | `POST /api/fhir/sync` | Firebase RS256 JWT | IP 30 / UID 20 | 2 MB | Sanitizes FHIR R4 Bundle (max 150 entries; 7 allowed types), pins tenant prefix `u-<16hex(SHA256(uid))>`, executes idempotent `PUT` transaction on Cloud Healthcare FHIR (`asia-south1`) | `200`, `X-AI-Provider: cloud-healthcare-fhir`; `400/401/413/429/499/502/503` |
| 5 | `GET /api/fhir/status` | Firebase RS256 JWT | IP 30 / UID 20 | N/A | Checks `Patient/{prefix}-self` + parallel `_summary=count` for `Observation`, `DiagnosticReport`, `DocumentReference` | `200 { configured, synced, counts }`; `401/429/499/502/503` |
| 6 | `DELETE /api/fhir/records` | Firebase RS256 JWT | IP 30 / UID 20 | N/A | Searches up to 100 resources/type, verifies `id.startsWith(prefix + "-")`, executes cascading FHIR transaction `DELETE` (children then `Patient`) | `200 { status: "deleted", deletedCount }`; `401/429/499/502/503` |
| 7 | `POST /api/audio/synthesize` | Firebase RS256 JWT | IP 30 / UID 20 | 16 KB | Strips markdown, caps 3,000 chars, clamps `speakingRate [0.75, 1.75]`, 10 Indic languages -> `texttospeech.googleapis.com/v1/text:synthesize` (`MP3`) | `200 { audioContent, contentType: "audio/mpeg", provider }`; `X-AI-Provider: google-cloud-tts` |
| 8 | `POST /api/environment/air-quality` | Firebase RS256 JWT | IP 30 / UID 20 | 4 KB | Validates `latitude [-90,90]`, `longitude [-180,180]` -> `airquality.googleapis.com/v1/currentConditions:lookup` | `200 { aqi, category, dominantPollutant, pm25, pm10, healthAdvice }`; `X-AI-Provider: google-air-quality` |
| 9 | `POST /api/turnstile/verify` | None | IP 30 | 8 KB | Verifies `body.token` or `X-Turnstile-Token` via `challenges.cloudflare.com/turnstile/v0/siteverify` + hostname allowlist | `200 { success: true }`, `400`, `413`, `429`, `500` |
| 10 | `POST /api/ai/generate` | Firebase RS256 JWT (+ optional Turnstile) | IP 60 / UID 40 | 6 MB | Model Armor -> Vertex AI (CF AI Gateway -> direct; auto-degrades `carbon`/`neon` 403 -> `argon`) -> AI Studio fallback; Lounge dosing guard + 4096 token cap when `aegisFeature === "specialist"`; tools restricted strictly to `googleSearch`; `cachedContent` project-pinned | `X-Auth-Method`, `X-Request-Id`, `X-AI-Provider`, `X-AI-Gateway`, `X-AI-Cache-Status`, `X-Turnstile-Status`, `X-Aegis-Output-Guard`, `X-Model-Armor` |
| 11 | `POST /api/ai/clinical-search` | Firebase RS256 JWT | IP 60 / UID 40 | 16 KB | Vertex AI Discovery Engine (`aegis-clinical-search`, `global`); strips HTML tags via linear-time `sanitizeDiscoverySnippet` | `200 { query, engine, totalSize, summary, references, results }`; `X-AI-Provider: discovery-engine` |
| 12 | `POST /api/ai/nim` | Firebase RS256 JWT | Shared `ai` IP 60 / UID 40 | 1 MB | Proxies directly to `https://integrate.api.nvidia.com/v1/chat/completions` (`messages` 1..100, `max_tokens <= 16384`; no Model Armor or Dosing Guard) | Upstream status/body; `X-Provider: nvidia-nim`, `X-Request-Id` |
| 13 | `GET /api/ai/bedrock/models` | **None** | **None** | N/A | Returns hardcoded catalog of 8 Bedrock Mantle models (`deepseek.v3.2`, `mistral-large-3`, `glm-5`, `glm-4.7-flash`, `kimi-k2-thinking`, `palmyra-vision-7b`, `qwen3-vl-235b`, `gpt-oss-safeguard-120b`) | `200 { models, count: 8, status: "available" }` |
| 14 | `POST /api/ai/bedrock`, `/api/bedrock/converse` | Firebase RS256 JWT | Shared `ai` IP 60 / UID 40 | 1 MB | OpenAI-compatible `chat/completions` proxy to `${BEDROCK_MANTLE_ENDPOINT}/chat/completions` (default `deepseek.v3.2`; no Model Armor or Dosing Guard) | Upstream status/body; `X-Provider: aws-bedrock-mantle`, `X-Model-Used` |
| 15 | `POST /api/integrations/lab/webhook` | HMAC-SHA256 (`X-Lab-Signature-256` or `X-Webhook-Signature` vs `LAB_WEBHOOK_SECRET`) | IP 60 | 256 KB | Constant-time signature verification; **currently a logging stub** (`telemetrySyncStatus: "QUEUED_FOR_FHIR_INGESTION"`) | `200 { status: "received", partner, bookingId, processedAt }`, `400/401/413/429/503` |
| 16 | Fallback `*` | None | None | N/A | Unmatched routes | `404 { error: "Not Found", request_id }` |

---

## 4. Firebase Cloud Functions v2 (`functions/src/`)

All Gen 2 Cloud Functions deploy to default region **`us-central1`** (Node 22 runtime). Zero Firestore triggers and zero scheduled/PubSub functions exist.

| Export | Trigger Type | Auth / Verification | Secrets / Env | Behavior & Contract |
| --- | --- | --- | --- | --- |
| `verifyRecaptcha` (`functions/src/index.ts:76-97`) | `onCall` | Unauthenticated; proto-guarded plain object | `RECAPTCHA_SECRET_KEY` | Calls Google `recaptcha/api/siteverify` (URL-encoded); requires `success && score >= 0.5`. Returns `{ verified: true }`. *(Currently unused by `UploadCenter.tsx`.)* |
| `linkFounderPhoneNumber` (`index.ts:104-156`) | `onCall` | Firebase Auth + `email === "dhurianiket@gmail.com"` + `email_verified === true` | None | Deletes any orphaned UID holding `+919969330257` and updates founder UID's `phoneNumber`. |
| `beforeCreate` (`index.ts:165-233`) | `beforeUserCreated` Auth Blocking | Identity Platform hook | None | Blocks password/email signups with malformed addresses, RFC 2606 reserved domains (`example.com`, `example.org`, `example.net`), reserved TLDs (`.invalid`, `.test`, `.example`, `.localhost`), and 16 disposable email domains (OWASP A07:2025). |
| `sendClinicalEmail` (`index.ts:238-291`) | `onCall` | Firebase Auth + **`request.auth.token.admin === true`** | `RESEND_API_KEY` | Accepts `{ to, subject, text }` (explicitly rejects raw `html`), escapes HTML, wraps in `renderEmailLayout`, sends via Resend (`care@aegishealthai.co.in`). |
| `notifyLogin` (`index.ts:293-325`) | `onCall` | Firebase Auth + `token.email` | `RESEND_API_KEY` | Sends login notification email strictly to caller's verified `token.email` with `{ deviceType?, userAgent? }`. |
| `requestDpdpErasure` (`index.ts:333-428`) | `onCall` | Firebase Auth (`request.auth.uid`) + proto-guarded plain object + validated `profileId` / `receiptId` | None | Persists tamper-proof DPDP Act 2023 Sec 12 erasure receipt to `users/{uid}/erasureRequests/{receiptId}` (72h SLA). When `immediate: true`, deletes profile-scoped Firestore records (`documents`, `labResults`, `medications`, `summaries`, `wearableTelemetry`), owned Firebase Storage blobs (`users/{uid}/...`), and recursively deletes `users/{uid}/profiles/{profileId}`, updating status to `COMPLETED`. |
| `handleGitHubWebhook` (`julesWebhook.ts:42-202`) | `onRequest` HTTP | Constant-time HMAC-SHA256 on `req.rawBody` (`x-github-signature-256`) | `GITHUB_WEBHOOK_SECRET`, `GEMINI_API_KEY` (+ runtime `GCP_PROJECT_ID`, `JULES_AUTH_TOKEN`/`GOOGLE_ADC_TOKEN`) | On GitHub `issues` `labeled` (`jules-fix` \| `jules-feature`), fails closed `503` if Jules token missing; otherwise creates a Jules session and logs to `users/developer_agent_jules/julesSessions/{sessionId}`. |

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

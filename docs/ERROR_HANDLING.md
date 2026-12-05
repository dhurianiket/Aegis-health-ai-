# Error Handling & Resilience Architecture — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`API.md`](API.md) · [`SECURITY.md`](SECURITY.md) · [`OBSERVABILITY.md`](OBSERVABILITY.md)

---

## 1. Error Handling Philosophy

In a clinical health application, failures must **fail safely, preserve patient data, isolate blast radius, and never display raw stack traces or leak PHI**. Every runtime layer (UI, Service Worker, Firestore, AI Client, Edge Worker, Cloud Functions) has an explicit recovery contract.

---

## 2. 4-Tier React Error Boundary Hierarchy

| Tier | Component | Scope | Recovery Behavior |
| --- | --- | --- | --- |
| **Tier 1 (Root)** | `GlobalErrorBoundary` (`src/main.tsx:13-30`) | Entire React tree | Renders full-screen safe fallback with manual reload button |
| **Tier 2 (Workspace Shell)** | `ErrorBoundary` (`src/components/ErrorBoundary.tsx`) | `MainApp` tab container | Logs via `logger.error`; detects stale deployment chunk/MIME errors (`Failed to fetch dynamically imported module`, `Loading chunk`, `not a valid JavaScript MIME type`) and auto-reloads **once** via `sessionStorage["aegis_reloaded_from_chunk_error"]` |
| **Tier 3 (Tab Isolation)** | `SectionErrorBoundary` (`src/components/ui/SectionErrorBoundary.tsx`) | Every individual workspace tab (`#home`, `#upload`, `#reports`, etc.) | Displays tab-scoped recovery card (`Retry Loading` / `Refresh Application`) without crashing navigation or other tabs |
| **Tier 4 (AI Surface Isolation)** | `AIErrorBoundary` (`src/components/ui/AIErrorBoundary.tsx`) | `SBARPreview` & `ChatCoach` | Calm neutral styling (*"This section is temporarily unavailable — Your data is safe."*), resets component cleanly via React `key` increment (`sbarKey` / `chatKey`) |

---

## 3. HTTP & Edge Worker API Error Taxonomy (`workers/aegishealthai-edge`)

All Edge Worker error responses return structured JSON (`{ error, message?, code?, request_id }`) with zero upstream stack traces or secret echoes:

| HTTP Status | Meaning | Typical Trigger | Client Behavior |
| --- | --- | --- | --- |
| **`400`** | Validation / Safety Block | Invalid JSON, prototype-pollution key (`__proto__`/`constructor`/`prototype`), invalid parameters, or `MODEL_ARMOR_BLOCKED` prompt firewall match | Show actionable inline validation/rephrasing guidance; do not retry blindly |
| **`401`** | Authentication Required | Missing, malformed, or expired Firebase RS256 JWT (`Authorization: Bearer <idToken>`), or invalid HMAC lab webhook signature (`index.ts:2307`) | Refresh Firebase ID token via `authTokenProvider.ts`; prompt sign-in if session expired |
| **`403`** | Permission / Bot Verification Denied | Invalid/missing `X-Turnstile-Token` (when `TURNSTILE_ENFORCE === "true"`), upstream Vertex AI model permission denial, or Firestore Security Rules denial *(note: non-allowlisted CORS origins do not return HTTP 403 — Worker falls back `Access-Control-Allow-Origin` to `https://aegishealthai.co.in`, enforced by the browser)* | Display clear permission/verification error; never bypass client-side |
| **`404`** | Route or Model Not Found | Unknown Edge path or unavailable upstream model ID | `geminiClient.ts` triggers bidirectional Hydrogen ↔ Argon failover on model `404` |
| **`413`** | Payload Too Large | Request body exceeds Edge cap or Storage file exceeds `25 MiB` | Prompt user to compress/split file (client canvas auto-compresses photos `> 4 MB`) |
| **`429`** | Rate Limit Exceeded | Per-IP or per-UID Edge rate limit reached | Surface calm cooldown message with retry guidance |
| **`500`** | Unexpected Internal Error | Unhandled Edge/Function/GCP upstream fault | Show generic safe message; log anonymized error context |
| **`502` / `503` / `504`** | Upstream / Edge PoP Transient Fault | Vertex AI capacity spike, PoP timeout, or upstream gateway reset | Automatic PoP retry (up to 3×) + Vertex AI → AI Studio failover + Hydrogen ↔ Argon swap |

---

## 4. Resilience & Graceful Degradation Patterns

### 4.1 AI Inference Failover (`src/lib/geminiClient.ts` & Edge Worker)
1. **Model Alias Normalization:** Retired Flash/Pro IDs automatically map to `gemini-4-hydrogen` / `gemini-4-argon`.
2. **Edge PoP Retry:** `callEdgeWithPoPRetry()` retries up to 3 times on `502`/`504` and network errors.
3. **Provider Failover (Edge):** Primary Vertex AI (`us`/`global` via Cloudflare AI Gateway `aegishealthai`) fails over automatically to Google AI Studio (`v1beta`) on `403`/`404`/`5xx`.
4. **Bidirectional Model Fallback (Client):** `generateWithFallback()` swaps `gemini-4-hydrogen` ↔ `gemini-4-argon` on `502`/`503`/`504`/`404`.
5. **Model Armor Fail-Open (`3.5s` Timeout):** If Google Cloud Model Armor (`asia-south1`) times out beyond `3.5s`, Edge fails open so patient care workflows aren't paralyzed while preserving downstream Dosing Guard and client safety checks.
6. **Multi-Model Quorum Degradation:** If optional NVIDIA NIM or AWS Bedrock Mantle is unconfigured or returns a transient upstream error, `consensusExtractionService.ts` degrades cleanly to primary Gemini extraction.

### 4.2 Clinical Safety Failure Handling
- **Pre-LLM Emergency Triage:** Acute symptoms (EN/HI/Hinglish) short-circuit LLM calls immediately, display `112` / `108` emergency instructions, and exclude the message from RAG memory.
- **Specialist Dosing Guard:** Edge intercepts prescriptive dosing instructions in model output and replaces them with a safe clinician-referral directive.
- **Public Clinical API Timeouts:** NLM RxNav and OpenFDA calls enforce a `1.5s` timeout + `localStorage` cache + curated offline fallback database (`medicationInteractionDB.ts`).

### 4.3 Authentication, Offline, Service Worker & 3D WebGL Fallbacks
- **Auth Redirect Settling:** `getRedirectResult(auth)` is guarded by a 20s timeout + 6s bot-safety timer so auth never hangs infinitely.
- **Offline Firestore & PWA (`public/sw.js`):**
  - Multi-tab IndexedDB persistence (`persistentLocalCache`) keeps previously synced records readable offline.
  - Service Worker v4 catches all aborted OAuth/navigation fetches (`catch(() => {})`), returns cached shell or `503 Offline` for navigations, and returns `408` benign fallback for background asset fetches.
- **Fail-Closed Family Profile Scoping:** On Firestore listener error in `useClinicalContext.ts`, state resets strictly to `[]` (never leaks another family member's records).
- **3D Digital Twin WebGL & WASM Fallbacks:**
  - If Meshopt WASM decoding is blocked (e.g., iOS Lockdown Mode) or exceeds `2.5s`, automatically loads uncompressed `.v3.raw.glb`.
  - WebGL context loss or initialization errors render `AtlasLoadingOverlay` with manual retry (Dashboard also offers `coronal-slice` 2D SVG mode).
- **Regional Voice TTS Fallback:** If Edge Cloud TTS fails or is offline, `regionalVoiceService.ts` degrades to native browser `window.speechSynthesis`.

---

## 5. Known Operational Failure Modes & Troubleshooting

| Symptom | Verified Root Cause | Remediation |
| --- | --- | --- |
| `DELETE /api/fhir/records` fails with browser CORS error | Outdated Edge Worker deployment missing `DELETE` in `Access-Control-Allow-Methods` (fixed in source at `workers/aegishealthai-edge/src/index.ts:465`) | Redeploy Worker via `cd workers/aegishealthai-edge && npx wrangler deploy` |
| Updated 3D anatomy GLB serves stale mesh | `firebase.json` serves `*.glb` with `max-age=31536000, immutable` | Bump `.vN.glb` & `.vN.raw.glb` filenames and update `src/lib/three/anatomy.ts` |
| Signed-out clinician gets permission denied on `/dashboard?share=&uid=` | `src/services/export/qrCodeService.ts:33` now routes to `/dashboard?share=&uid=`, but `firestore.rules:155-158` restricts `users/{uid}/shares/*` reads to owner/admin | Add a token-scoped share-read Cloud Function (tracked in `ROADMAP.md` & `SECURITY.md` §7) |
| `npm run test:rules` skips tests | `FIRESTORE_EMULATOR_HOST` unset when running raw `vitest` | Always run via `npm run test:rules` |
| `POST /api/ai/generate` returns `400 MODEL_ARMOR_BLOCKED` | Prompt matched Model Armor `pi_and_jailbreak` or `malicious_uris` filter | Rephrase benign clinical query or inspect `aegis-clinical-guard` template in GCP `asia-south1` (never log PHI) |
| Google Forms iframe cookie error (`expected pattern` / `atob`) | Browser third-party cookie sandboxing | Catch exception and offer "Open in new tab" breakout action |

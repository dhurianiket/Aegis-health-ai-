# Security, Privacy & Clinical Safety Architecture — `Aegis-health-ai-`

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`SECURITY.md` (Root Policy)](../SECURITY.md) · [`ENVIRONMENT.md`](ENVIRONMENT.md) · [`ERROR_HANDLING.md`](ERROR_HANDLING.md) · [`ROADMAP.md`](ROADMAP.md)

---

## 1. End-to-End Defense-in-Depth Architecture

```mermaid
flowchart TB
    subgraph L1["Layer 1: Identity, Perimeter & Bot Defense"]
        Auth["Firebase Auth (Google OAuth + Phone OTP + Email/Password)"]
        AuthBlock["Gen2 beforeUserCreated (OWASP A07: blocks reserved TLDs, example.com/org/net & 16 disposable domains)"]
        TokenIso["authTokenProvider.ts (no window.auth exposure) + RS256 Edge JWT Verify (Google JWKS 6h)"]
        BotDef["Cloudflare Turnstile (interaction-only) + Firebase App Check (reCAPTCHA v3 on FB SDK)"]
        CSP["Firebase Hosting CSP + HSTS Preload + Permissions-Policy + COOP + X-Frame-Options"]
    end

    subgraph L2["Layer 2: Edge API Hardening & PHI Hygiene"]
        Proto["payloadSecurity.ts & functions/validation.ts (__proto__/constructor/prototype block)"]
        NoCache["Cache-Control: no-store, private + CF AI Gateway cf-aig-collect-log-payload: false & skip-cache"]
        Rate["CF-Connecting-IP + Per-UID Rate Limiting (60/40 AI; 30/20 FHIR/TTS/AQI)"]
        FHIRIso["Cloud FHIR R4 Tenant Isolation: SHA-256 u-<16hex> prefix + Cascading DELETE"]
        HMAC["Constant-Time HMAC-SHA256 on Lab & GitHub Webhooks"]
    end

    subgraph L3["Layer 3: Data Access, Consent & Multi-Profile Isolation"]
        Rules["firestore.rules (isOwner / token.admin == true + Strict Lounge, Immutable auditLogs & DPDP erasureRequests)"]
        Storage["storage.rules (Owner-only write, <25MiB, SVG blocked)"]
        Scope["clinicalContextScope.ts (Fail-Closed Multi-Profile Family Isolation)"]
        Consent["Lounge Fail-Closed Consent (version 2026-09-27.v1 + Minor Guardian Check) + DPDP Sec 9 Metadata"]
        Pseudo["pseudonymise.ts (Withholds name; redacts Aadhaar, ABHA, Phones, Emails, UHID/MRN)"]
    end

    subgraph L4["Layer 4: 8-Layer Clinical AI Safety Architecture"]
        Triage["1. Pre-LLM EN/HI/Hinglish Emergency Triage (9 categories -> 112 / 108 / Tele-MANAS 14416)"]
        Armor["2. GCP Model Armor Prompt-Injection & Malicious URI Firewall (asia-south1)"]
        Core["3. 10-Rule SAFETY_CORE + <patient_data> / <user_content> Trust Boundaries"]
        Dose["4. Edge Specialist Dosing Output Guard (EN/HI/Hinglish -> SAFE_DOSING_REPLY)"]
        Guard["5. Post-LLM Client Safety Guardrail + 6. 24 Curated Clinical Guidelines (cite:id)"]
        Determ["7. Deterministic Drug-Lab Engine + 2-of-3 OCR Quorum + 8. No-AI-Doctor Test Suite"]
    end

    subgraph L5["Layer 5: Supply Chain & Secret Leak Prevention"]
        BuildStrip["vite.config.ts strips VITE_*SECRET/TOKEN/PRIVATE/PASSWORD"]
        EnvCheck["scripts/check-client-env.mjs (prebuild src/ + postbuild dist/ 9 Secret Patterns)"]
        GG["ggshield v1.55.0 (local pre-commit, pre-push, GitHub Actions)"]
    end

    L1 --> L2 --> L3 --> L4
    L5 -. "Enforced across build & git" .-> L1
```

---

## 2. Authentication, Identity & Perimeter Controls

- **Providers (`src/context/AuthContext.tsx`, `AuthLoginModal.tsx`, `IdentityLinkingCard.tsx`):**
  - Google OAuth (`browserLocalPersistence`, `signInWithPopup` 45s timeout with automatic `signInWithRedirect` fallback on popup-blocked/iframe). Google OAuth access token is kept strictly in `sessionStorage["google_access_token"]` (legacy `localStorage` key actively purged).
  - Phone OTP (`+91` E.164 normalization, invisible `RecaptchaVerifier`).
  - Email/Password (min 8 chars + automatic `sendEmailVerification`).
  - Multi-provider account linking (`linkWithPopup`, `linkWithCredential`, safe `unlink` blocked at `<= 1` provider) + founder-only `linkFounderPhoneNumber` callable.
  - Session-guarded `notifyLogin` callable dispatches Resend security emails strictly to `request.auth.token.email`.
- **OWASP A07 Auth Blocking (`functions/src/index.ts:165-233`):** `beforeUserCreated` intercepts email/password signups, NFKC-normalizes email, and rejects malformed addresses, RFC 2606 reserved domains (`example.com`, `example.org`, `example.net`), reserved TLDs (`.invalid`, `.test`, `.example`, `.localhost`), and 16 disposable email domains.
- **Zero-Window-Exposure Token Architecture (`src/lib/authTokenProvider.ts`, `src/lib/firebase/config.ts:71-78`):** `auth` is never attached to `window`; `geminiClient.ts` retrieves fresh Firebase ID tokens via registered callback and attaches `Authorization: Bearer <token>`. Edge Worker verifies RS256 signatures with WebCrypto against Google's JWK set (`securetoken@system.gserviceaccount.com`, 6h cache), enforcing `alg`, `kid`, `iss`, `aud`, `sub`, `exp`, `iat`, and `auth_time`.
- **Admin Privilege Enforcement:** `firestore.rules:47-49`, `storage.rules:8`, and `functions/src/index.ts:249` strictly check Firebase Auth custom claim `request.auth.token.admin === true`. Non-admins are explicitly prevented from setting/mutating `users/{uid}.role` (`firestore.rules:116-117`).
- **Bot Protection:**
  - **Cloudflare Turnstile (`useTurnstile.ts`, `turnstileTokenProvider.ts`, Worker `index.ts:249-307`):** Explicit `interaction-only` widget; Edge Worker verifies against `siteverify` and `ALLOWED_TURNSTILE_HOSTNAMES`. Rejects invalid tokens when `TURNSTILE_SECRET` is configured; requires presence when `TURNSTILE_ENFORCE === "true"`.
  - **Firebase App Check (`src/lib/firebase/config.ts:44-64`):** Configured with `ReCaptchaV3Provider(RECAPTCHA_SITE_KEY)` for Firebase SDK services (note: not sent to or verified by the Cloudflare Edge Worker).

---

## 3. Privacy, Consent, Pseudonymisation & Cryptography

### 3.1 Specialist Lounge Privacy & Consent (`src/services/lounge/`)
- **Per-Profile, Per-Purpose Consent (`loungeConsent.ts`, `firestore.rules:75-85, 130-133`):** Stored at `users/{uid}/profiles/{pid}/consents/specialist_lounge_ai` (version `"2026-09-27.v1"`). Fail-closed gate blocks Lounge access until accepted (including explicit minor guardian confirmation verified both in UI and in `firestore.rules:83`).
- **Best-Effort PHI Pseudonymisation (`pseudonymise.ts`, `loungePrompt.ts:93-115`):** Withholds profile name (`includeName: false`), normalizes Unicode NFC in 50 KB chunks, replaces full name with first name / `"the user"` and non-stopword surnames with `[surname removed]`, and regex-redacts ABHA addresses/numbers, Aadhaar numbers, emails, Indian mobile/landline numbers, and labelled UHID/MRN headers. Strips injected `<patient_data>` / `</patient_data>` tags before wrapping untrusted records in user-role `<patient_data>`.
- **180-Day TTL & Hard Delete Cascade (`loungeStorage.ts:216-249`):** Every immutable message sets `expireAt = createdAt + 180d` (capped at `<= 400d` by `firestore.rules:69`). `deleteLoungeData()` sweeps all 10 known specialist chat subcollections, `activeReferrals`, and profile-scoped `SpecialistSummary_*` `cachedReports` in 400-doc batches while preserving the consent audit record.

### 3.2 DPDP Act 2023 Paediatric Protections (`src/services/privacy/dpdpPaediatricService.ts`)
- Timezone-safe `calculateAge(dob)` detects minors (`< 18`) and attaches `paediatricConsent` (`strictNoAiTraining: true`, `noBehavioralTracking: true`, `dataRetentionPolicy: '72h_erasure_on_demand'`) inside `users/{uid}/profiles/{profileId}` during onboarding and profile management.
- Enforced server-side on Specialist Lounge consent writes (`firestore.rules:83`: `!d.isMinorProfile || d.guardianConfirmed == true`).
- **Server-Side Erasure Flow (`request72HourErasure()` -> `requestDpdpErasure`):** Invokes authenticated Gen 2 callable `requestDpdpErasure` (`functions/src/index.ts:333-428`), persisting tamper-proof receipts under `users/{uid}/erasureRequests/{receiptId}` (validated by `firestore.rules:146-150`, with direct Firestore write fallback + `localStorage` audit mirror) and executing immediate cascading Firestore + Storage deletion when `options?.immediate === true`. *(Remaining limitations: `guardianConsentId` uses a 32-bit JS hash, and a periodic Cloud Scheduler sweeper for queued `PENDING_SCHEDULED_PURGE` docs is tracked in §7.)*

### 3.3 Zero-Knowledge WebCrypto Scope (`src/services/privacy/zeroKnowledgeCryptoService.ts`)
- Implements browser-native WebCrypto **`AES-256-GCM`** (12-byte IV, 128-bit auth tag) with **`PBKDF2-SHA256`** (`100,000` iterations, 16-byte random salt, `extractable: false`).
- **Critical Scope Reality (Zero-Hallucination Disclosure):** `encryptZeroKnowledge()` and `decryptZeroKnowledge()` are currently invoked **only inside `src/components/Settings/ZeroKnowledgeVaultModal.tsx` (interactive WebCrypto demo/tester) and unit tests**. Production Firestore clinical documents and Firebase Storage files are **not** client-side encrypted with this service — they rely on TLS in transit, Google Cloud encryption at rest, and Firebase Security Rules.

### 3.4 Audit Logging Architecture
Three logging layers exist with clear boundaries:
1. **`src/lib/auditLogger.ts`:** Writes `{ action, resourceId, timestamp: serverTimestamp(), actor }` to `users/{uid}/auditLogs/{autoId}` on consent, medication edits, PDF/FHIR exports, emergency mode, and profile deletion. Strictly enforced as **append-only and immutable** by `firestore.rules:137-141` (`isValidAuditLog` `L87-98`, `allow update, delete: if false;`, excluded from wildcard via `isStrictlyValidatedPath`).
2. **`src/services/privacy/auditLogService.ts`:** Computes WebCrypto **SHA-256 hash-chained** records via `previousHash` (rooted at `GENESIS_HASH = '0'.repeat(64)`), exposes `verifyAuditChain()`, stamps `ipAddressHash: "client-session (WebCrypto Hash-Chained)"`, stores up to 100 entries in `localStorage["aegis_security_audit_logs"]` for `SecurityAuditViewer.tsx`, and mirrors every authenticated event into immutable Firestore `users/{uid}/auditLogs`. *(Client cache caveat: `clearAuditLogs()` clears only the localStorage cache, not the immutable Firestore mirror; `getAuditLogs()` returns 2 sample entries when localStorage is empty.)*
3. **`src/services/uploadPipeline.ts:26-31`:** Local `DEV`-only `console.log` stub.

---

## 4. 8-Layer Clinical AI Safety Architecture

| Layer | File(s) | Deterministic / Model Mechanism |
| --- | --- | --- |
| **1. Pre-LLM Emergency Triage** | `src/services/ai/safety/triage.ts`, `SpecialistLounge.tsx:402` | Synchronous scan across 9 prioritized crisis categories (`self_harm`, `overdose`, `unconscious`, `cardiac`, `stroke`, `breathing`, `anaphylaxis`, `seizure`, `bleeding`) in English, Hindi (Devanagari), and Hinglish. Never negates `self_harm`. Short-circuits Gemini, shows **112 / 108 / Tele-MANAS 14416**, tags turn `kind: "triage"` so history never replays crisis text to Gemini. |
| **2. Edge Prompt Firewall** | `workers/aegishealthai-edge/src/modelArmor.ts` | Google Cloud Model Armor (`asia-south1`, `aegis-clinical-guard`, 3.5s fail-open) blocks `pi_and_jailbreak` and `malicious_uris` (`400 MODEL_ARMOR_BLOCKED`). |
| **3. Trust-Boundary Prompting** | `safetyCore.ts`, `loungePrompt.ts`, `promptFramework.ts` | 10-rule `SAFETY_CORE` prepended verbatim to all 10 guides; untrusted OCR/records isolated in user-role `<patient_data>` / `<user_content>` blocks. |
| **4. Edge Dosing Output Guard** | `workers/aegishealthai-edge/src/dosingGuard.ts` | On `aegisFeature === "specialist"`, caps `maxOutputTokens <= 4096` and replaces entire reply with bilingual `SAFE_DOSING_REPLY` on per-kg dosing, therapy-change + dose, or unrecorded administer + dose (ignores lab concentrations like `mg/dL`, `IU/L`). |
| **5. Post-LLM Client Guardrail** | `src/services/ai/safetyGuardrail.ts`, `useCoach.ts` | Scrubs 6 forbidden diagnostic/discontinuation phrases, checks/appends India `112`/`108` emergency fallback disclaimers, and appends DPDP Sec 9 paediatric notices when `useCoach.ts:90-91` passes `{ isMinor: true }` (fails closed on error). |
| **6. Curated Clinical Grounding** | `sourceGroundedService.ts`, `CitationBadge.tsx` | 24 vetted Indian + International guidelines (ICMR/RSSDI/CSI/ISG/IADVL/IOA/NCG/Tele-MANAS + ACC/AHA/ESC/ADA/GOLD/KDIGO/NCCN); URLs resolved solely from static map + `sanitizeHref()`. |
| **7. Deterministic Clinical Rules & Quorum** | `drugLabEngine.ts`, `drugInteractionService.ts`, `consensusExtractionService.ts` | 6 drug-lab contraindication rules, RxNav/OpenFDA checks, wearable RHR/SpO2 triage, and 2-of-3 multi-model OCR quorum (1% tolerance) for decimal-shift detection. |
| **8. "No AI Doctor" Invariants & HITL Referrals** | `noAiDoctorWording.test.ts`, `personaSafety.test.ts`, `referrals.ts` | Automated tests ban doctor impersonation/dosing wording; `[REFERRAL: ...]` tags are stripped and require explicit user click to save. |

---

## 5. Firebase Hosting Security Headers & CSP (Auto-Synced)

<!-- AUTO-SYNC:START:hosting-config-matrix -->
### Firebase Hosting Rewrites (`firebase.json`)
| Source | Destination |
| --- | --- |
| `/dashboard` | `/dashboard.html` |
| `/demo` | `/demo.html` |
| `/diagnostics` | `/diagnostics.html` |
| `/specialists` | `/specialists.html` |
| `/how-it-works` | `/how-it-works.html` |
| `/about` | `/about.html` |
| `/security` | `/security.html` |
| `/engineering-playbook` | `/engineering-playbook.html` |
| `/blog-hba1c` | `/blog-hba1c.html` |
| `/blog-cbc` | `/blog-cbc.html` |
| `/blogs` | `/blogs.html` |
| `/blog-vitamin-d-india` | `/blog-vitamin-d-india.html` |
| `/blog-fatty-liver-sgpt-fib4` | `/blog-fatty-liver-sgpt-fib4.html` |
| `/blog-thyroid-tsh-india` | `/blog-thyroid-tsh-india.html` |
| `/blog-creatinine-egfr-kidney` | `/blog-creatinine-egfr-kidney.html` |
| `/tools` | `/tools.html` |
| `/tools/egfr-calculator-india` | `/tools/egfr-calculator-india.html` |
| `/tools/hba1c-calculator-india` | `/tools/hba1c-calculator-india.html` |
| `/tools/fib4-fatty-liver-calculator` | `/tools/fib4-fatty-liver-calculator.html` |
| `/tools/homa-ir-calculator` | `/tools/homa-ir-calculator.html` |
| `/tools/icmr-south-asian-bmi` | `/tools/icmr-south-asian-bmi.html` |
| `/tools/indian-lab-unit-converter` | `/tools/indian-lab-unit-converter.html` |
| `/privacy-policy` | `/privacy-policy.html` |
| `/terms-of-service` | `/terms-of-service.html` |
| `**` | `/index.html` |

### Security & Cache Headers (`firebase.json`)
| Source Glob | Header | Value |
| --- | --- | --- |
| `**/*.@(html\|json)` | `Cache-Control` | `no-cache, no-store, must-revalidate` |
| `**/*.@(html\|json)` | `Cross-Origin-Resource-Policy` | `same-origin` |
| `/sitemap.xml` | `Content-Type` | `application/xml; charset=utf-8` |
| `/sitemap.xml` | `Cache-Control` | `public, max-age=3600, must-revalidate` |
| `/rss.xml` | `Content-Type` | `application/rss+xml; charset=utf-8` |
| `/rss.xml` | `Cache-Control` | `public, max-age=3600, must-revalidate` |
| `**/*.@(js\|css\|svg\|png\|jpg\|jpeg\|webp\|woff2\|woff\|ttf\|ico\|glb\|mp3)` | `Cache-Control` | `public, max-age=31536000, immutable` |
| `/@(apple-touch-icon*\|icon-*\|favicon*).@(png\|svg\|ico)` | `Cache-Control` | `no-cache, no-store, must-revalidate` |
| `/sw.js` | `Cache-Control` | `no-cache, no-store, must-revalidate` |
| `/sw.js` | `Content-Type` | `application/javascript; charset=utf-8` |
| `/.well-known/security.txt` | `Content-Type` | `text/plain; charset=utf-8` |
| `/.well-known/security.txt` | `Cache-Control` | `public, max-age=3600, must-revalidate` |
| `**` | `X-Content-Type-Options` | `nosniff` |
| `**` | `X-Frame-Options` | `SAMEORIGIN` |
| `**` | `X-XSS-Protection` | `1; mode=block` |
| `**` | `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `**` | `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` |
| `**` | `Cross-Origin-Resource-Policy` | `same-origin` |
| `**` | `Strict-Transport-Security` | `max-age=31536000; includeSubDomains; preload` |
| `**` | `Permissions-Policy` | `camera=(self), microphone=(self), geolocation=(self)` |
| `**` | `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://challenges.cloudflare.com https://apis.google.com https://www.gstatic.com https://*.gstatic.com https://www.googleapis.com https://maps.googleapis.com https://*.googleapis.com https://www.google.com https://*.firebaseapp.com https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/ https://static.cloudflareinsights.com https://www.googletagmanager.com https://www.google-analytics.com https://ssl.google-analytics.com https://checkout.razorpay.com; worker-src 'self' blob:; child-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://api.fontshare.com; font-src 'self' https://fonts.gstatic.com https://cdn.fontshare.com; img-src 'self' data: blob: https://lh3.googleusercontent.com https://*.googleusercontent.com https://maps.gstatic.com https://maps.googleapis.com https://www.googletagmanager.com https://www.google-analytics.com https://firebasestorage.googleapis.com https://storage.googleapis.com; connect-src 'self' https://challenges.cloudflare.com https://api.aegishealthai.co.in https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.googleapis.com https://maps.googleapis.com https://*.gstatic.com https://*.firebaseapp.com https://*.cloudfunctions.net https://rxnav.nlm.nih.gov https://api.fda.gov https://www.google.com/recaptcha/ https://www.google-analytics.com https://analytics.google.com https://region1.google-analytics.com https://stats.g.doubleclick.net https://www.googletagmanager.com https://lumberjack.razorpay.com; frame-src 'self' https://challenges.cloudflare.com https://accounts.google.com https://docs.google.com https://*.google.com https://*.firebaseapp.com https://www.google.com/recaptcha/ https://api.razorpay.com; frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests;` |
| `/__/**` | `X-Robots-Tag` | `noindex, nofollow` |
| `**/*.@(png\|jpg\|jpeg\|webp\|svg\|ico)` | `Cross-Origin-Resource-Policy` | `cross-origin` |
<!-- AUTO-SYNC:END:hosting-config-matrix -->

---

## 6. Secret Scanning & Supply-Chain Security

- **Vite Build Strip (`vite.config.ts:18-23`):** Deletes ambient `VITE_.*(SECRET|TOKEN|BEARER|PRIVATE|PASSWORD)` env vars before build.
- **Client Bundle Guard (`scripts/check-client-env.mjs`):** Runs automatically on `prebuild` and `postbuild --dist` (`npm run check:secrets`), scanning `src/`, `.env*`, referenced `process.env`, and `dist/` text files for 9 secret formats (`PRIVATE_KEY_BLOCK`, GitHub PATs, `whsec_`, Stripe/Razorpay live keys, Slack tokens, `AKIA*`, `GOCSPX-*`). Never prints secret values.
- **GitGuardian `ggshield` `v1.55.0`:** Configured in `.git/hooks/pre-commit`, `.git/hooks/pre-push`, `.pre-commit-config.yaml`, `.gitguardian.yaml` (narrow ignores only), and `.github/workflows/ggshield.yml`.
- **Vulnerability Disclosure:** Served at `/.well-known/security.txt` (both Hosting and Edge Worker apex route; expires `2027-12-31`).

---

## 7. Verified Code-Level Security & Hardening Backlog

Every item below was directly verified in source files during codebase audit:

| Severity | Finding | Exact File Reference |
| --- | --- | --- |
| **High** | **Zero-Knowledge Crypto Scope:** `zeroKnowledgeCryptoService.ts` is only wired to `ZeroKnowledgeVaultModal.tsx` (interactive tester); clinical Firestore/Storage records are not client-side encrypted. | `src/services/privacy/zeroKnowledgeCryptoService.ts`, `ZeroKnowledgeVaultModal.tsx:49,65` |
| **High** | **Client-Writable Subscription & Unverified Razorpay Order:** `users/{uid}/subscription/main` is owner-writable; `PricingModal.tsx:72` creates `orderId` client-side and writes subscription directly without server HMAC verification (requires provisioning `RAZORPAY_KEY_SECRET` server-side). | `firestore.rules`, `src/services/billing/usageService.ts:182`, `PricingModal.tsx:72` |
| **Medium** | **External Share Read & Legacy Client Path Mismatches:** Root `feedback` (`FeedbackWidget.tsx:44`) and `coupons/{code}` (`couponService.ts:94`) are denied by rules; `users/{uid}/shares/{shareId}` (`SharedProfile.tsx:23`) remains intentionally owner-only until a token-scoped read Cloud Function is introduced (`qrCodeService.ts` now emits `/dashboard?share=&uid=`). | `firestore.rules`, `FeedbackWidget.tsx:44`, `couponService.ts:94`, `SharedProfile.tsx:23` |
| **Medium** | **Unverified Bot Tokens:** `UploadCenter.tsx:827` fetches reCAPTCHA v3 token without calling `verifyRecaptcha` Cloud Function; Worker does not verify `X-Firebase-AppCheck`. | `UploadCenter.tsx:827`, `workers/aegishealthai-edge/src/index.ts:9,466` |
| **Medium** | **Cloudflare Rate Limiter Bindings Unbound:** `IP_RATE_LIMITER` / `USER_RATE_LIMITER` are referenced in Worker code but not declared in `wrangler.json` (falling back to per-isolate Maps). | `workers/aegishealthai-edge/wrangler.json`, `src/index.ts:81-82` |
| **Low** | **Scheduled 72h Auto-Purge Trigger:** `requestDpdpErasure` callable now persists & executes server-side erasure immediately on demand; adding a periodic Cloud Scheduler sweeper for queued `PENDING_SCHEDULED_PURGE` docs remains queued pending Scheduler IAM setup. | `functions/src/index.ts` |

---

## 8. Security Review Checklist (Per PR / Release)

- [ ] Authentication enforced server-side (Firebase RS256 JWT on Edge Worker / `request.auth` in Firestore & Cloud Functions)
- [ ] Authorization & multi-profile isolation verified (`clinicalContextScope.ts` fail-closed + `firestore.rules` owner/admin checks)
- [ ] All payloads validated with Zod / `payloadSecurity.ts` (prototype-pollution safe)
- [ ] Zero secrets in `VITE_*`, source code, tests, docs, or `dist/` (`npm run check:secrets` + `ggshield`)
- [ ] File upload rules respected (`< 25 MiB`, SVG forbidden, MIME checked)
- [ ] Clinical AI safety layers intact (Pre-LLM triage, pseudonymisation, Model Armor, Dosing Guard, `(AI)` suffix, disclaimers)
- [ ] Error responses and logs contain zero PHI, tokens, or internal stack traces
- [ ] Dependencies and `package.json` overrides synchronized in `package-lock.json`

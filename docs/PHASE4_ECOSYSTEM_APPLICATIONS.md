# Phase 4 — Ecosystem Credits, NHA ABDM Onboarding & B2B Diagnostic Pilot Pack

> **Status (6 Dec 2026):** All Phase 4 technical infrastructure is live in production (`aegis-dicom-store` in Mumbai `asia-south1`, Cloudflare Edge DICOMweb & ABDM v3 Bridge, `inboundLabWebhook` Cloud Function with locked Firestore Rules, and AMIE-Inspired 5-Stage Clinical Intake State Machine). This pack contains the ready-to-submit founder applications and B2B integration specs for external partner gates.

---

## 1. Non-Dilutive Startup Cloud Credit Applications (Submit Immediately)

### 1.1 Cloudflare for Startups (Target: \$5,000–\$250,000 Credits)
- **Portal:** https://www.cloudflare.com/forstartups/
- **What it unlocks:** Cloudflare Workers Paid plan (removes 10 ms CPU ceiling), native distributed `IP_RATE_LIMITER` / `USER_RATE_LIMITER` bindings, zero-egress R2 storage for encrypted clinical PDFs/DICOM thumbnails, and AI Gateway analytics.
- **Copy-Paste Technical Pitch:**
  > Aegis Health AI (`https://aegishealthai.co.in`) is a DPDP Act 2023-compliant Indian clinical intelligence platform serving patients and diagnostic clinics. Our entire API perimeter (`https://api.aegishealthai.co.in`) runs on Cloudflare Workers (`aegishealthai-edge`), performing RS256 Firebase JWT verification, Turnstile anti-bot checks, strict multi-cloud AI allowlisting, Model Armor prompt-injection screening, sentence-buffered SSE Specialist Dosing Guards, Mumbai Cloud Healthcare FHIR/DICOM proxying, and NHA ABDM v3 bridging. Moving from the Workers Free tier to Workers Paid + R2 + native Rate Limiting via Cloudflare for Startups will let us scale B2B diagnostic-center PDF/DICOM ingestion across India with zero egress overhead.

### 1.2 Microsoft for Startups Founders Hub (Target: \$1,000–\$150,000 Azure Credits)
- **Portal:** https://www.microsoft.com/en-us/startups
- **What it unlocks:** Free Azure AI Foundry credits to benchmark and host Microsoft Healthcare open imaging models (`MedImageInsight`, `BiomedParse`, `CXRReportGen`) alongside our live Google HAI-DEF stack (`MedGemma 2 26B-A4B`, `TxGemma 9B`, `MedSigLIP-448`, `HeAR`) and AWS Bedrock Mumbai models (`Claude Sonnet 4.6`, `Amazon Ergo-1.0`, `Qwen3-VL-235B`, `Mistral Large 3 675B`).
- **Copy-Paste Product Summary:**
  > Aegis Health AI transforms unstructured Indian pathology reports, prescriptions, and radiology scans into longitudinal HL7 FHIR R4 timelines, deterministic clinical risk scores (CKD-EPI 2021 eGFR, FIB-4, HOMA-IR, ICMR South Asian BMI), and AMIE-guided pre-visit SBAR summaries. Already backed by Google for Startups Cloud, AWS Activate, and NVIDIA Inception, we are applying to Microsoft Founders Hub to evaluate Azure AI Healthcare models (`MedImageInsight` & `BiomedParse`) for multi-vendor radiology triangulation in our diagnostic-center pilots.

### 1.3 Pvt Ltd Incorporation + DPIIT Startup India → IndiaAI Compute Portal & Google Scale (\$200k–\$350k)
- **Trigger:** Upon Private Limited incorporation & DPIIT recognition certificate (`https://www.startupindia.gov.in/`).
- **What it unlocks:**
  1. **IndiaAI Compute Portal:** Subsidized Indian NVIDIA H100/H200 GPU hours for LoRA fine-tuning `google/medgemma-2-26b-a4b-it` on de-identified Indian NABL pathology & vernacular Hinglish clinical datasets.
  2. **Google for Startups Cloud Scale Tier (\$200k–\$350k):** Upgrades `aegis-health-app-90697` from Start Tier (\$2k/yr) to Scale Tier, unlocking Mumbai (`asia-south1`) dedicated L4/H100 GPU capacity and `gemini-4-carbon`/`gemini-4-neon` access.

---

## 2. NHA ABDM Sandbox M1 / M2 / M3 Live Cutover Checklist

Our Cloudflare Edge Worker already exposes the live NHA ABDM v3 bridge routes (`/api/abdm/status`, `/api/abdm/v3/m1/otp/request`, `/api/abdm/v3/m1/otp/verify`, `/api/abdm/v3/m2/care-contexts/link`, `/api/abdm/v3/m3/consent/notify`). Until NHA issues your Sandbox `clientId` and `clientSecret`, `/api/abdm/status` transparently reports `mode: "simulation"` while still generating server-signed SHA-256 provenance receipts.

Once NHA Sandbox approval (`https://sandbox.abdm.gov.in/`) arrives, enable live NHA traffic in 60 seconds with **zero code changes**:
```bash
cd workers/aegishealthai-edge
npx wrangler secret put ABDM_CLIENT_ID
npx wrangler secret put ABDM_CLIENT_SECRET
# Optional for production cutover (default is https://dev.abdm.gov.in, CM ID = sbx):
# Set ABDM_BASE_URL="https://live.abdm.gov.in" and ABDM_CM_ID="abdm" in wrangler.json
npx wrangler deploy
```

---

## 3. B2B Diagnostic Center & Radiology Pilot Integration Spec

### 3.1 Cloud Healthcare DICOM Store (`asia-south1`, Mumbai)
- **Resource:** `projects/aegis-health-app-90697/locations/asia-south1/datasets/aegis-health-india/dicomStores/aegis-dicom-store`
- **Edge Endpoints (Firebase JWT required, zero-IDOR tenant ownership bound via Mumbai FHIR R4):**
  - `POST https://api.aegishealthai.co.in/api/dicom/studies` — Accepts raw `Content-Type: application/dicom` (Part 10 `.dcm`, ≤ 15 MB) OR JSON `{ dicomBase64, fileName, modality, studyDescription }`. Validates `DICM` magic bytes, uploads via STOW-RS, and binds tenant ownership.
  - `GET https://api.aegishealthai.co.in/api/dicom/studies` — Lists only studies owned by the authenticated user.
  - `GET https://api.aegishealthai.co.in/api/dicom/studies/:studyUid/metadata` — Returns summarized non-PHI DICOMweb metadata.
  - `DELETE https://api.aegishealthai.co.in/api/dicom/studies/:studyUid` — DPDP Act 2023 Section 12 cascading erasure of both DICOM study and FHIR pointer.

### 3.2 Inbound NABL Diagnostic Lab Webhook Persistence
- **Endpoint (Gen-2 Cloud Function, `asia-south1`):** `POST https://asia-south1-aegis-health-app-90697.cloudfunctions.net/inboundLabWebhook`
- **Edge Fallback (FHIR R4 Persistence):** `POST https://api.aegishealthai.co.in/api/integrations/lab/webhook`
- **Authentication Headers:**
  - `X-Aegis-Lab-Timestamp`: Unix epoch seconds (enforces `±300s` replay protection)
  - `X-Aegis-Lab-Signature`: `sha256=<HMAC_SHA256(LAB_WEBHOOK_SECRET, "${timestamp}.${rawBody}")>`
- **Idempotency & Security:**
  - Deterministic `deliveryId = lab_<sha256(partnerId:externalOrderId)>` prevents duplicate reports on retries.
  - Written exclusively via Firebase Admin SDK into `users/{uid}/inboundLabReports/{deliveryId}` (client creates blocked in `firestore.rules`) with an immutable audit entry in `users/{uid}/auditLogs`.
  - Appears immediately in the patient's **Vault & Analytics → Direct Partner Lab Deliveries** inbox for 1-click review and import.

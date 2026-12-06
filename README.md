# Aegis Health AI

<div align="center">

[![Live Website](https://img.shields.io/badge/Live%20Production%20Site-aegishealthai.co.in-0ea5e9?style=for-the-badge&logo=google-chrome&logoColor=white)](https://aegishealthai.co.in)
[![Status](https://img.shields.io/badge/Status-Online%2024%2F7-10b981?style=for-the-badge)](https://aegishealthai.co.in)
[![Google Cloud](https://img.shields.io/badge/Google%20Cloud-Vertex%20AI%20%26%20FHIR%20R4-4285F4?style=for-the-badge&logo=googlecloud&logoColor=white)](https://console.cloud.google.com/gen-app-builder/engines?project=aegis-health-app-90697)
[![NVIDIA Inception](https://img.shields.io/badge/NVIDIA%20Inception-Member-76B900?style=for-the-badge&logo=nvidia&logoColor=white)](https://www.nvidia.com/en-us/startups/)

[![Version](https://img.shields.io/badge/version-2.0.0%20%2F%203.5.0-blue.svg)](https://github.com/dhurianiket/Aegis-health-ai-)
[![GitGuardian](https://img.shields.io/badge/GitGuardian-Protected-000000.svg)](https://www.gitguardian.com/)
[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](https://www.apache.org/licenses/LICENSE-2.0)

**Your health intelligence, decoded.**  
*Clinical-Grade Health Intelligence PWA, Interactive NIH HRA 3D Digital Twin, Deterministic Safety Engines & Grounded Multi-Specialist AI*

[Access Live Application: aegishealthai.co.in](https://aegishealthai.co.in) · [Developer Guide & Technical Manual](./DEVELOPER_GUIDE.md)

</div>

---

## Overview

**Aegis Health AI** is a personal and family clinical-grade health intelligence Progressive Web App (PWA). Built on a **zero-client-secret** five-plane architecture (**React 19 + Vite 6 SPA**, **Cloudflare Edge Worker `aegishealthai-edge`**, **Scale-to-Zero Cloud Run NVIDIA L4 GPU Google HAI-DEF Fleet**, **Firebase Auth/Firestore/Storage/Cloud Functions v2**, and **Google Cloud Vertex AI + Mumbai Cloud Healthcare FHIR R4 & DICOM Store + AWS Mumbai Bedrock & Comprehend Medical**), Aegis turns fragmented lab reports, prescriptions, hospital DICOM studies, scans, and home vitals into structured longitudinal insights, interactive 3D organ risk views, TxGemma 9B pharmacology safety checks, and 1-page physician SBAR handoffs.

---

## Key Capabilities

- **Interactive NIH HRA v3 3D Digital Twin (`BodyAtlas3D`, `ThreeBodyScanner3D`):** Real-time WebGL Male & Female 3D anatomical models with 10 interactive organ meshes, 6 deterministic organ scores, physiological animations, and automatic `.raw.glb` fallback when WASM is restricted.
- **Multimodal Report OCR & Tri-Model Consensus (`UploadCenter`):** PDF & camera photo ingestion (`> 4 MB` client compression) validated with Zod schemas (`UnifiedExtractionResultSchema`) over Vertex AI Gemini 4 (`gemini-4-hydrogen` / `gemini-4-argon` with Context Caching) + AWS Mumbai Bedrock (`ap-south-1`: Claude Sonnet 4.6, Amazon Ergo-1.0, Mistral Large 3 675B, Qwen3-VL 235B, Kimi K2.5) + deterministic Cross-Lab Sanity Guard & ICMR-NIN 2024 Kitchen Guide.
- **4-Model Scale-to-Zero Google HAI-DEF L4 GPU Suite (`asia-southeast1`, `$0/hr` idle):** Private OIDC-authenticated Cloud Run L4 microservices powering **`MedGemma 2 26B-A4B` MoE** (multimodal clinical audits & DICOM/scan review), **`TxGemma 9B Chat`** (pharmacology, ADME, CYP450 & drug–lab organ safety with deterministic flags), **`MedSigLIP-448`** (zero-shot CXR/Dermatology/ECG scan triage + longitudinal delta), and **`HeAR`** (10-second cough/breath acoustics + Google Air Quality AQI).
- **10-Specialist AI Lounge, AMIE 5-Stage Intake & Ambient OPD Scribe:** Grounded in 24 curated clinical guidelines (ICMR, RSSDI, CSI, IHCI, NCG, ACC/AHA, ADA, KDIGO, ESC, GOLD, NCCN) with true SSE streaming, sentence-buffered Specialist Dosing Guards, NVIDIA NIM real-time Safety Auditor, 112/108/14416 emergency triage, and Hindi/Marathi/Hinglish Ambient OPD Audio Scribe (`Vertex Transcribe` + Mumbai `Voxtral 24B` fallback).
- **Pharmacy Safety Matrix (`TxGemma 9B` + RxNav + OpenFDA + `drugLabEngine.ts`):** Real-time profile-scoped medication registry pairing Google HAI-DEF TxGemma 9B pharmacology reviews with NLM RxNav, OpenFDA, deterministic renal/hepatic/CYP450 rules, and Indian meal/chai spacing checks.
- **Mumbai DICOM Vault, Clinical Exports, Zero-Login `/tools` & `/blogs`:** Zero-IDOR Mumbai Cloud Healthcare DICOM (`STOW-RS`/`QIDO-RS`/`WADO-RS` inline viewer) & FHIR R4 sync (`asia-south1`), NHA ABDM v3 Bridge, 15-second Home Vitals piped into SBAR & 1-page OPD PDFs, 60-second vernacular `.mp3` audio briefs (10 Indian languages), zero-login deterministic clinical calculators (`/tools/*`), and 6 searchable Indian clinical guides (`/blogs` + `/rss.xml`).
- **Guest Demo Mode & Offline PWA:** Try `/demo`, `/dashboard`, or `/tools` immediately with zero login; multi-tab offline Firestore IndexedDB persistence + Service Worker v4 + GA4 Consent Mode v2.

---

## Tech Stack

| Plane | Technologies |
| --- | --- |
| **Frontend SPA & PWA** | React 19, Vite 6, TypeScript `~5.8`, Tailwind CSS v4, React Router v7, Three.js, Recharts, Zod, `@chenglou/pretext`, Service Worker v4 |
| **Edge API Gateway** | Cloudflare Workers (`aegishealthai-edge` at `api.aegishealthai.co.in`), Smart Placement, Cloudflare AI Gateway (`aegishealthai`), RS256 JWKS auth, Turnstile |
| **AI & Clinical Cloud** | Google Vertex AI (`gemini-4-hydrogen` / `gemini-4-argon` + Context Cache), Model Armor (`asia-south1`), Mumbai Cloud Healthcare FHIR R4 & DICOM Store, Discovery Engine, Cloud TTS/Transcribe, Air Quality, NVIDIA NIM Safety Auditor, AWS Mumbai Bedrock (`ap-south-1`: Claude Sonnet 4.6, Ergo-1.0, Mistral Large 3, Qwen3-VL, Kimi K2.5, Voxtral) + Comprehend Medical |
| **Scale-to-Zero L4 GPU HAI-DEF** | 3 private Cloud Run NVIDIA L4 GPU microservices (`asia-southeast1`, `$0/hr` idle, OIDC IAM): `aegis-medgemma-l4` (`MedGemma 2 26B-A4B`), `aegis-txgemma-l4` (`TxGemma 9B`), `aegis-med-encoders-l4` (`MedSigLIP-448` + `HeAR`) |
| **Platform & Backend** | Firebase Authentication, Cloud Firestore (multi-tab offline persistence + 180d Lounge TTL + locked append-only rules), Firebase Storage, Firebase Hosting (24 prerendered SEO routes), Cloud Functions Gen 2 (12 triggers, Node 22), Resend, Razorpay |
| **Security & QA** | `ggshield` pre-commit/CI, `scripts/check-client-env.mjs`, Vitest (`154` active suites · `1,283` tests), Firestore Rules Emulator (`25` tests — `1,308` total), 30-case offline Indian clinical eval (`evals/run-eval.mjs`), Playwright E2E, `scripts/sync-docs.mjs`, `scripts/graphify.ts` |

---

## Quick Start

**Prerequisite:** Node.js `22` (pinned in [`.nvmrc`](.nvmrc))

```bash
# 1. Install dependencies
npm ci

# 2. Configure public local environment variables (NEVER put server secrets in VITE_*)
cp .env.example .env.local

# 3. Start local Express + Vite dev server at http://127.0.0.1:3000
npm run dev
```

### Verification Commands

```bash
npm run lint          # TypeScript check (tsc --noEmit)
npm test              # Full Vitest SPA + Edge Worker suites
npm run test:rules    # Firestore Security Rules Emulator tests
npm run build         # prebuild secret guard -> vite build -> prerender -> dist secret scan
npm run docs:check    # Verify zero documentation drift across DEVELOPER_GUIDE.md & docs/
npm run graphify      # Refresh full-stack GRAPHIFY.md AST knowledge graph
node evals/run-eval.mjs --mode offline  # 30-case deterministic Indian clinical benchmark
ggshield secret scan pre-commit
```

---

## Documentation Hub (17-Document Blueprint)

Start with **[`DEVELOPER_GUIDE.md`](./DEVELOPER_GUIDE.md)** for the live auto-synced codebase snapshot and system diagrams, or jump directly to any canonical document in [`docs/`](./docs/):

- **Product & UX:** [`docs/PRD.md`](docs/PRD.md) · [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) · [`docs/UX_FLOWS.md`](docs/UX_FLOWS.md)
- **Technical Architecture:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/DATABASE.md`](docs/DATABASE.md) · [`docs/API.md`](docs/API.md) · [`docs/SECURITY.md`](docs/SECURITY.md)
- **Engineering & Agents:** [`docs/CODE_STYLE.md`](docs/CODE_STYLE.md) · [`docs/TESTING.md`](docs/TESTING.md) · [`docs/AGENTS.md`](docs/AGENTS.md) · [`GRAPHIFY.md`](GRAPHIFY.md)
- **Operations & Governance:** [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md) · [`docs/ERROR_HANDLING.md`](docs/ERROR_HANDLING.md) · [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) · [`docs/OBSERVABILITY.md`](docs/OBSERVABILITY.md) · [`docs/DECISIONS.md`](docs/DECISIONS.md) · [`docs/ROADMAP.md`](docs/ROADMAP.md) · [`docs/CHANGELOG.md`](docs/CHANGELOG.md)
- **Policies & Deep-Dive Specs:** [`SECURITY.md`](SECURITY.md) · [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`docs/specs/LOUNGE_STORAGE_AND_CONSENT.md`](docs/specs/LOUNGE_STORAGE_AND_CONSENT.md) · [`docs/specs/pretext-usage.md`](docs/specs/pretext-usage.md)

---

## Production Links

- **Production Web App:** [https://aegishealthai.co.in](https://aegishealthai.co.in)
- **Production Edge API Health:** [https://api.aegishealthai.co.in/api/health](https://api.aegishealthai.co.in/api/health)
- **Firebase Hosting Fallback:** [https://aegis-health-app-90697.web.app](https://aegis-health-app-90697.web.app)

# Aegis Health AI

<div align="center">

[![Live Website](https://img.shields.io/badge/Live%20Production%20Site-aegishealthai.co.in-0ea5e9?style=for-the-badge&logo=google-chrome&logoColor=white)](https://aegishealthai.co.in)
[![Status](https://img.shields.io/badge/Status-Online%2024%2F7-10b981?style=for-the-badge)](https://aegishealthai.co.in)
[![Google Cloud](https://img.shields.io/badge/Google%20Cloud-Vertex%20AI%20%26%20FHIR%20R4-4285F4?style=for-the-badge&logo=googlecloud&logoColor=white)](https://console.cloud.google.com/gen-app-builder/engines?project=aegis-health-app-90697)
[![NVIDIA Inception](https://img.shields.io/badge/NVIDIA%20Inception-Member-76B900?style=for-the-badge&logo=nvidia&logoColor=white)](https://www.nvidia.com/en-us/startups/)

[![Version](https://img.shields.io/badge/version-2.0.0%20%2F%203.4.17-blue.svg)](https://github.com/dhurianiket/Aegis-health-ai-)
[![GitGuardian](https://img.shields.io/badge/GitGuardian-Protected-000000.svg)](https://www.gitguardian.com/)
[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](https://www.apache.org/licenses/LICENSE-2.0)

**Your health intelligence, decoded.**  
*Clinical-Grade Health Intelligence PWA, Interactive NIH HRA 3D Digital Twin, Deterministic Safety Engines & Grounded Multi-Specialist AI*

[Access Live Application: aegishealthai.co.in](https://aegishealthai.co.in) · [Developer Guide & Technical Manual](./DEVELOPER_GUIDE.md)

</div>

---

## Overview

**Aegis Health AI** is a personal and family clinical-grade health intelligence Progressive Web App (PWA). Built on a **zero-client-secret** four-plane architecture (**React 19 + Vite 6 SPA**, **Cloudflare Edge Worker `aegishealthai-edge`**, **Firebase Auth/Firestore/Storage/Cloud Functions v2**, and **Google Cloud Vertex AI / Cloud Healthcare FHIR R4 / Model Armor / Discovery Engine**), Aegis turns fragmented lab reports, prescriptions, and wearable telemetry into structured longitudinal insights, interactive 3D organ risk views, deterministic medication safety matrices, and 3-tier SBAR doctor handoffs.

---

## Key Capabilities

- **Interactive NIH HRA v3 3D Digital Twin (`BodyAtlas3D`, `ThreeBodyScanner3D`):** Real-time WebGL Male & Female 3D anatomical models with 10 interactive organ meshes, 6 deterministic organ scores, physiological animations, and automatic `.raw.glb` fallback when WASM is restricted.
- **Multimodal Report OCR & Quorum Extraction (`UploadCenter`):** PDF & camera photo ingestion (`> 4 MB` client compression) validated with Zod schemas (`UnifiedExtractionResultSchema`) over Vertex AI Gemini 4 (`gemini-4-hydrogen` / `gemini-4-argon`), with optional NVIDIA NIM & AWS Bedrock consensus.
- **10-Specialist AI Lounge & Aura AI Coach:** Grounded in 24 curated clinical guidelines (ICMR, RSSDI, CSI, IHCI, NCG, ACC/AHA, ADA, KDIGO, ESC, GOLD, NCCN) with 8-layer clinical safety (Pre-LLM EN/HI/Hinglish emergency triage `112`/`108`, PII pseudonymisation, GCP Model Armor, Edge Specialist Dosing Guard, 180-day TTL, and per-profile DPDP consent).
- **Deterministic Medication, Drug–Lab & Food Safety Matrix:** Real-time `onSnapshot` fail-closed multi-profile scoping cross-checked against NLM RxNav, OpenFDA, deterministic drug–lab contraindications (`drugLabEngine.ts`), and Indian dietary interaction rules.
- **Clinical Exports & Spotlight Search (`Cmd+K` / `Ctrl+K`):** 3-Tier SBAR handovers, sanitized OPD Consultation & Phlebotomy Requisition PDFs, HL7 FHIR R4 Cloud Healthcare sync (`asia-south1`), 10-language Indian Cloud TTS, and Vertex AI Discovery Engine clinical protocol search.
- **Guest Demo Mode & Offline PWA:** Try `/demo` or `/dashboard` immediately with synthetic adult and paediatric profiles; multi-tab offline Firestore IndexedDB persistence + Service Worker v4.

---

## Tech Stack

| Plane | Technologies |
| --- | --- |
| **Frontend SPA & PWA** | React 19, Vite 6, TypeScript `~5.8`, Tailwind CSS v4, React Router v7, Three.js, Recharts, Zod, `@chenglou/pretext`, Service Worker v4 |
| **Edge API Gateway** | Cloudflare Workers (`aegishealthai-edge` at `api.aegishealthai.co.in`), Smart Placement, Cloudflare AI Gateway (`aegishealthai`), RS256 JWKS auth, Turnstile |
| **AI & Clinical Cloud** | Google Vertex AI (`gemini-4-hydrogen` / `gemini-4-argon`), Google AI Studio fallback, Model Armor (`asia-south1`), Cloud Healthcare FHIR R4, Discovery Engine, Cloud TTS, Air Quality, NVIDIA NIM, AWS Bedrock Mantle |
| **Platform & Backend** | Firebase Authentication, Cloud Firestore (multi-tab offline persistence + 180d Lounge TTL), Firebase Storage, Firebase Hosting, Cloud Functions Gen 2 (Node 22), Resend |
| **Security & QA** | `ggshield` pre-commit/CI, `scripts/check-client-env.mjs`, Vitest (130 suites), Firestore Rules Emulator, Playwright E2E, `scripts/sync-docs.mjs` |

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

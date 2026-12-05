# CLAUDE.md — Claude Coding Agent Context (`Aegis-health-ai-`)

> **Source of Truth:** Always follow **[`AGENTS.md`](AGENTS.md)**, **[`docs/AGENTS.md`](docs/AGENTS.md)**, and **[`DEVELOPER_GUIDE.md`](DEVELOPER_GUIDE.md)** before making changes.

---

## Project Snapshot

- **App:** Aegis Health AI (`https://aegishealthai.co.in`) — clinical-grade personal & family health intelligence PWA.
- **Frontend:** React 19 + TypeScript `~5.8` (strict) + Vite 6 + Tailwind CSS v4 + React Router v7 + Three.js (NIH HRA v3 3D Digital Twin) + Recharts (`h-[300px]` envelope) + `@chenglou/pretext` + `react-window`. *(Strictly SPA — NO Next.js, NO Firebase App Hosting, NO Vite `manualChunks`.)*
- **Edge API Gateway:** Cloudflare Worker `aegishealthai-edge` (`workers/aegishealthai-edge/` at `https://api.aegishealthai.co.in`) — Firebase RS256 JWT auth, Turnstile, GCP Model Armor, Specialist Dosing Guard, Vertex AI (`gemini-4-hydrogen` / `gemini-4-argon`) with AI Studio fallback, Cloud Healthcare FHIR R4 (`asia-south1`), Vertex Discovery Engine Search, Cloud TTS (10 Indic langs), Air Quality, NVIDIA NIM, AWS Bedrock Mantle, and HMAC Lab Webhooks.
- **Firebase Platform (`aegis-health-app-90697`):** Firebase Hosting (12 prerendered SEO routes), Auth (Google OAuth, Phone OTP, Email/Password + Gen 2 `beforeUserCreated`), Cloud Firestore (multi-tab offline persistence + 180d Lounge TTL), Storage (`<25 MiB`, no SVG), and Cloud Functions v2 (`functions/src/`, Node 22).

## Where to Look First

| Topic | Authoritative File |
| --- | --- |
| Master overview & live metrics | [`DEVELOPER_GUIDE.md`](DEVELOPER_GUIDE.md) |
| Full agent rules & invariants | [`docs/AGENTS.md`](docs/AGENTS.md) |
| AST symbol/dependency map | [`GRAPHIFY.md`](GRAPHIFY.md) |
| Product & UX | [`docs/PRD.md`](docs/PRD.md), [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md), [`docs/UX_FLOWS.md`](docs/UX_FLOWS.md) |
| Architecture, Data, API, Security | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/DATABASE.md`](docs/DATABASE.md), [`docs/API.md`](docs/API.md), [`docs/SECURITY.md`](docs/SECURITY.md) |
| Code Style, Testing & Ops | [`docs/CODE_STYLE.md`](docs/CODE_STYLE.md), [`docs/TESTING.md`](docs/TESTING.md), [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md), [`docs/ERROR_HANDLING.md`](docs/ERROR_HANDLING.md), [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) |
| Decisions, Roadmap & History | [`docs/DECISIONS.md`](docs/DECISIONS.md), [`docs/ROADMAP.md`](docs/ROADMAP.md), [`docs/CHANGELOG.md`](docs/CHANGELOG.md) |

## Required Workflow

1. Read relevant `/docs/*.md` files and consult `GRAPHIFY.md`.
2. Make focused, minimal edits following [`docs/CODE_STYLE.md`](docs/CODE_STYLE.md) and [`docs/SECURITY.md`](docs/SECURITY.md) (zero secrets in `VITE_*` or docs; preserve `LandingPage` unless asked).
3. Validate with `npm run lint`, `npm test`, `npm run build`, `npm run docs:sync && npm run docs:check`, and `ggshield`.
4. If `functions/` changed, run `npm --prefix functions run build`. If `firestore.rules` changed, run `npm run test:rules`. If `package.json` changed, sync `package-lock.json`.
5. Update any affected `/docs/*.md` files before concluding.

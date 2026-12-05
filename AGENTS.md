# AGENTS.md — Root AI Coding Agent Entrypoint (`Aegis-health-ai-`)

> **Canonical Rulebook:** The complete AI agent operating manual and architectural invariants live in **[`docs/AGENTS.md`](docs/AGENTS.md)**. Read this quick-start entrypoint and the relevant `/docs/*.md` files before modifying code.

---

## 1. Mandatory Session Start (Read First)

1. **[`DEVELOPER_GUIDE.md`](DEVELOPER_GUIDE.md)** — Master technical index, architecture diagram, and live auto-synced codebase snapshot.
2. **[`GRAPHIFY.md`](GRAPHIFY.md)** (and `graphify-out/graph.json` via `graphify query "<question>"`) — AST knowledge graph for fast symbol/dependency navigation without blind searches.
3. **[`docs/AGENTS.md`](docs/AGENTS.md)** — Full operating rules, workflow, clinical safety guardrails, and auth/viewport invariants.
4. **Domain Blueprint Docs in [`docs/`](docs/):** `PRD.md`, `DESIGN_SYSTEM.md`, `UX_FLOWS.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `SECURITY.md`, `CODE_STYLE.md`, `TESTING.md`, `ENVIRONMENT.md`, `ERROR_HANDLING.md`, `DEPLOYMENT.md`, `OBSERVABILITY.md`, `DECISIONS.md`, `ROADMAP.md`, `CHANGELOG.md`.

*Do not read [`docs/archive/`](docs/archive/README.md) as active specifications.*

---

## 2. Non-Negotiable Quick Invariants

- **Strict Stack:** React 19 + Vite 6 + TypeScript `~5.8` + Tailwind CSS v4 + Firebase (Auth, Firestore, Storage, Hosting, Functions v2 Node 22) + Cloudflare Edge Worker (`aegishealthai-edge` at `https://api.aegishealthai.co.in`). **No Next.js. No Firebase App Hosting. No Vite `manualChunks`.**
- **Zero Client Secrets & `ggshield`:** Never commit, log, or embed API keys, service accounts, or private tokens in code, docs, `VITE_*`, or `dist/`. Redact as `[REDACTED_SECRET_<TYPE>]`. Never run `git commit --no-verify`.
- **Edge AI & Clinical Safety:** All browser Gemini/Vertex/FHIR/TTS/Search calls go through `src/lib/geminiClient.ts` → `aegishealthai-edge` (Firebase RS256 JWT). Preserve all 8 clinical AI safety layers, `(AI)` guide suffixes, and non-dismissible disclaimers.
- **Auth & Zero-Blank-Screen Guarantee:** Always await `getRedirectResult(auth)` before settling `authLoading = false`; never apply HTTP Referrer restrictions to the Firebase web API key; never render a blank authenticated state; keep Service Worker v4 (`public/sw.js`) abort-safe.
- **Fail-Closed Family Privacy & Zero Fake Vitals:** Scope all clinical records strictly via `clinicalContextScope.ts` (`onSnapshot`) and never fabricate vitals when no wearable is connected.
- **UI Fidelity:** Do not alter `LandingPage` unless requested; use semantic CSS tokens in `src/index.css` (respecting `[data-light-surface]` & `[data-landing-dark]`); wrap Recharts in `h-[300px]`; use `@chenglou/pretext` for dynamic text measurement.

---

## 3. Mandatory Verification Before Completion

```bash
npm run lint                   # TypeScript typecheck (and npm --prefix functions run build if functions/ touched)
npm test                       # Vitest SPA + Edge Worker suites (and npm run test:rules if firestore.rules touched)
npm run build                  # prebuild secret guard -> vite build -> prerender -> postbuild dist scan
npm run docs:sync && npm run docs:check
npm run graphify               # Refresh GRAPHIFY.md after structural changes
ggshield secret scan pre-commit
```

See **[`docs/AGENTS.md`](docs/AGENTS.md)** for full details on planning, implementation, validation, and conflict handling.

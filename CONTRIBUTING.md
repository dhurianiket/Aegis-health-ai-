# Contributing to Aegis Health AI

Thank you for contributing! Before opening a PR, please review the canonical project documentation in [`DEVELOPER_GUIDE.md`](DEVELOPER_GUIDE.md) and [`docs/`](docs/).

## 1. Local Setup

1. Ensure Node.js `22` (`.nvmrc`) is active.
2. Install dependencies: `npm ci`
3. Copy `.env.example` to `.env.local` and fill in public `VITE_*` keys only (see [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md)).
4. Install pre-commit secret scanning & doc-sync hooks:
   ```bash
   pip install pre-commit ggshield && pre-commit install
   ```
5. Start the local dev server (`http://127.0.0.1:3000`): `npm run dev`

## 2. Engineering & Style Standards

- Follow [`docs/CODE_STYLE.md`](docs/CODE_STYLE.md) and [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md).
- Keep all code strictly typed in TypeScript (`strict: true`); use `React.lazy()` for non-initial routes/tabs (never Vite `manualChunks`); wrap tabs in `SectionErrorBoundary` and AI surfaces in `AIErrorBoundary`.
- Preserve all clinical AI safety guardrails and fail-closed multi-profile scoping documented in [`docs/SECURITY.md`](docs/SECURITY.md) and [`docs/AGENTS.md`](docs/AGENTS.md).
- Synchronize `package-lock.json` (`npm install`) whenever modifying `package.json`.

## 3. Verification & Pull Request Checklist

```bash
npm run lint                         # TypeScript typecheck
npm --prefix functions run build     # If functions/ modified
npm test                             # Vitest SPA + Edge Worker suites
npm run test:rules                   # If firestore.rules modified
npm run build                        # Full build + prerender + dist secret scan
npm run docs:sync && npm run docs:check
ggshield secret scan pre-commit
```

- Never bypass hooks with `git commit --no-verify`.
- Update relevant `/docs/*.md` files when behavior, schemas, routes, or security controls change.
- See [`SECURITY.md`](SECURITY.md) for our binding secrets policy and vulnerability reporting process.

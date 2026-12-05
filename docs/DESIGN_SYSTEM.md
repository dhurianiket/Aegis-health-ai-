# Design System — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`PRD.md`](PRD.md) · [`UX_FLOWS.md`](UX_FLOWS.md) · [`CODE_STYLE.md`](CODE_STYLE.md) · [`specs/pretext-usage.md`](specs/pretext-usage.md)

> **Source of Truth:** Visual tokens, contrast guardrails, motion curves, and surface utilities documented here are verified directly against [`src/index.css`](../src/index.css), [`index.html`](../index.html), and the Brand DNA heritage archived in [`archive/BRAND_DNA.md`](archive/BRAND_DNA.md).

---

## 1. Design Direction

- **Style:** Soft Clinical Modernism + Aurora Data-Glassmorphism (Apple HIG precision blended with luminous dark-canvas telemetry).
- **Mood:** Calm, protective, high-clarity, empathetic, and medically credible — never sterile hospital beige/green and never aggressive alarmism unless clinically critical.
- **Core Design Principles:**
  1. **Radical Clarity:** Translate complex lab numbers into glanceable status pills, plain-language prose, and progressive 3-tier disclosure.
  2. **Dark-First, Dual-Theme Excellence:** Default `<html class="dark">` with first-class WCAG AA Light Mode support and pre-hydration theme sync (zero FOUC).
  3. **Tactile & Fluid Motion:** Apple HIG spring/easing curves, immediate press feedback (`scale(0.97)`), and strict `prefers-reduced-motion: reduce` compliance.
  4. **Zero Layout Shift:** Synchronous canvas-backed text sizing via `@chenglou/pretext` and strict `h-[300px]` envelopes on Recharts containers.
  5. **Anti-Aesthetic (Never Use):** Generic doctor stock photos, unbranded default Tailwind grays that violate contrast, clipboard clip-art, or aggressive red banners for non-critical metrics.

---

## 2. Brand Identity & Voice

- **Brand Name:** **Aegis Health AI** — wordmark always styled cleanly; shield + luminous neural/biometric spark icon scaled legibly down to 16×16 favicon and iOS squircle (`border-radius: 24px`).
- **Tagline:** *"Your health intelligence, decoded."*
- **Tone of Voice:** Confident, Warm, Precise — like a brilliant, empathetic specialist explaining your charts clearly.
  - **UI Microcopy:** Gentle progress (*"Analyzing your report..."*, *"Your health summary is ready."*).
  - **Clinical Copy:** Objective, cited, plain-language (*"Your LDL cholesterol decreased by 12% since your prior report."*). Never impersonate a licensed human physician; always carry the `(AI)` suffix for specialist guides.

---

## 3. Color Palette & Semantic CSS Tokens (`src/index.css`)

Always prefer semantic CSS variables and helper classes (`.bg-theme`, `.bg-surface`, `.border-surface`, `.text-theme`, `.text-muted`, `.text-faint`, `.text-primary`, `.bg-primary`) over hard-coded grays.

| Token | CSS Variable | Light Mode (`:root`) | Dark Mode (`.dark`) | Usage |
| --- | --- | --- | --- | --- |
| **Background** | `--color-bg` | `#f8fafc` (Clinical Frost) | `#090d16` (Obsidian Slate) | Global app canvas |
| **Surface** | `--color-surface` | `#ffffff` | `#111827` | Cards, panels, modals |
| **Border** | `--color-border` | `rgba(15, 23, 42, 0.12)` | `rgba(255, 255, 255, 0.14)` | Hairline borders & dividers |
| **Primary Accent** | `--color-primary` | `#0f766e` (Clinical Teal) | `#2dd4bf` (Luminous Teal) | Primary interactive accent, active nav, focus rings |
| **Brand Heritage Blue** | Brand / Gradients | `#2B6CB0` / `#0284c7` | `#38bdf8` / `#818cf8` | Aurora gradients, brand shield, 3D Digital Twin highlights |
| **Success / Vitality** | `--color-success` | `#059669` | `#34d399` | Normal ranges, positive trends, completed states |
| **Warning** | `--color-warning` | `#b45309` | `#fbbf24` | Borderline biomarkers, moderate drug interactions |
| **Critical / Danger** | `--color-critical` | `#dc2626` | `#f87171` | Critical biomarker flags, emergency triage alerts |
| **Info** | `--color-info` | `#2563eb` | `#60a5fa` | Clinical guidance, informational citations |
| **Primary Text** | `--color-text` | `#0f172a` | `#f8fafc` | Headings and primary body copy |
| **Muted Text** | `--color-text-muted` | `#334155` | `#cbd5e1` | Secondary labels, timestamps, metadata |
| **Faint Text** | `--color-text-faint` | `#334155` | `#94a3b8` | Subtle captions (WCAG AA compliant) |

### High-Contrast Clinical Badge Utilities (`src/index.css:870-917`)
- `.badge-high-contrast-success` — Light: `#d1fae5` bg / `#065f46` text · Dark: `rgba(6, 78, 59, 0.85)` bg / `#a7f3d0` text
- `.badge-high-contrast-warning` — Light: `#fef3c7` bg / `#92400e` text · Dark: `rgba(120, 53, 15, 0.85)` bg / `#fde68a` text
- `.badge-high-contrast-critical` — Light: `#fee2e2` bg / `#991b1b` text · Dark: `rgba(127, 29, 29, 0.85)` bg / `#fecaca` text
- `.badge-high-contrast-info` — Light: `#dbeafe` bg / `#1e40af` text · Dark: `rgba(30, 58, 138, 0.85)` bg / `#bfdbfe` text

### Mandatory Contrast Opt-Out Attributes (`src/index.css:789-868`)
Global WCAG AA overrides protect readability across light and dark modes, with two explicit opt-out boundaries:
1. **`data-light-surface`** — Apply to intentionally white paper/document previews rendered inside Dark Mode (e.g., Raw Lab PDF preview in `ProblemReveal.tsx`) so dark-mode text overrides do not wash out dark ink on white paper.
2. **`data-landing-dark="true"`** — Apply to intentionally dark-canvas landing and info pages so Light Mode pastel-darkening overrides do not degrade readability on obsidian backgrounds.

---

## 4. Typography

- **Primary Font Stack (`--font-sans`):** `"Satoshi", "Inter", sans-serif` (only `Satoshi` is loaded as a webfont via Fontshare in `index.html:67-70`; `Inter` is a system/fallback entry in `--font-sans`, and `"Space Grotesk"` is used only as a Pretext canvas measurement font string in `MasonryLabCards.tsx:20-21`).
- **Optical & Layout Rules (`src/index.css:115-168, 402-417`):**
  - Headings (`h1`–`h6`, `.section-title`): `text-wrap: balance`.
  - Paragraphs (`p`): `text-wrap: pretty` (`L119-121`); `p, label`: `line-height: 1.5` (`L161-163`).
  - Form inputs (`input`, `textarea`, `select`): `font-size: 16px` minimum to prevent iOS Safari auto-zoom.
  - Numeric telemetry (`.hero-number`, `L402-406`): `font-size: clamp(2.5rem, 5vw, 4rem)`, `font-weight: 700`, `font-variant-numeric: tabular-nums`.
  - Section titles (`.section-title`, `L408-411`): `font-size: clamp(1.125rem, 2vw, 1.5rem)`, bold, tight tracking.
  - Uppercase labels (`.label-caps`, `L413-417`): `0.75rem`, uppercase, `tracking-widest`, `font-semibold`, `var(--color-text-muted)`.
- **Aurora Gradient Text:** `.text-glow-gradient` and `.aegis-aurora-text` (`#2dd4bf` → `#38bdf8` → `#818cf8` → `#c084fc`).

---

## 5. Spacing, Border Radius & Elevation

- **Base Grid:** `4px` Tailwind spacing scale (`4, 8, 12, 16, 24, 32, 48, 64, 96px`).
- **Safe Area Insets (iOS Notch / Home Bar):** `.pt-safe`, `.pb-safe`, `.mb-safe` using `env(safe-area-inset-*)`.
- **Border Radius Scale:**
  - Compact controls / chips / buttons: `12px` (`rounded-xl`) to `9999px` (`rounded-full`)
  - HUD / inner cards (`.cyber-hud-card`): `16px`
  - Standard Glass Cards (`.glass-card`, `.glass-card-3d`, `.apple-squircle`): `24px`
  - Hero / Ultra-3D Bento Panels (`.glass-card-ultra-3d`, Error Fallback cards): `28px`–`32px`
- **Glassmorphism & Surface Classes:**
  - `.glass-card` — 24px blur surface tied to `--color-surface` and `--color-border`.
  - `.glass-card-3d` / `.glass-card-ultra-3d` — layered inset specular highlights + hover lift (`translateY(-2px/-3px)`).
  - `.aegis-spotlight-card` — pointer-reactive radial teal spotlight bento card (`--mouse-x`, `--mouse-y`).
  - `.aegis-hairline-surface` — obsidian-aurora gradient with 1px hairline border for 3D Digital Twin stage.
  - `.apple-blur-nav` & `.apple-blur-dock` — translucent `blur(24px) saturate(190%)` header and mobile dock bars.

---

## 6. Motion & Animation System

- **Standard Easing Tokens (`src/index.css:9-12`):**
  - `--ease-apple`: `cubic-bezier(0.16, 1, 0.3, 1)` (primary UI transitions & card lifts)
  - `--ease-out`: `cubic-bezier(0.23, 1, 0.32, 1)` (fine hover lifts)
  - `--ease-in-out`: `cubic-bezier(0.77, 0, 0.175, 1)`
  - `--ease-drawer`: `cubic-bezier(0.32, 0.72, 0, 1)` (bottom sheets & side drawers)
- **Tactile Press Feedback:** Global `button:active` & `.apple-pressable:active` scale to `0.97` (`75ms–120ms`).
- **Biometric & 3D Telemetry Keyframes:** `cardiacPulse`, `pulmonaryBreathing`, `ecgDash`, `vascularFlow`, `neuralImpulse`, `hologramScan`, `aegisConicSpin`, `shimmer`.
- **Reduced Motion Mandate:** `@media (prefers-reduced-motion: reduce)` collapses all CSS animations/transitions to `0.01ms` (`src/index.css:920-929`), and `useGraphicsTier()` steps WebGL down to Tier 1.

---

## 7. Core UI Components & Patterns

- **Buttons:**
  - **Primary CTA:** High-contrast clinical teal (`#0f766e` with `#ffffff` text in both light & dark modes — enforced at `src/index.css:783-787` for WCAG AA 5.50:1 contrast).
  - **Secondary / Ghost:** Translucent surface + hairline border (`border-surface`).
  - **Danger / Destructive:** `--color-critical` with explicit confirmation modal for deletions or erasure.
  - **Touch Target Rule:** Minimum `44×44px` (`.touch-target-44`) on all mobile interactive elements.
- **Inputs & Textareas:** Always `>= 16px` font size, high-contrast placeholder (`#64748b` light / `#94a3b8` dark), visible focus rings; multi-line adaptive chat inputs use `@chenglou/pretext` via `AutoSizeTextarea`.
- **Charts (Recharts Invariant):** Every `<ResponsiveContainer>` MUST sit inside an explicit `h-[300px]` container to prevent flex-box height collapse. SVG tick/legend contrast is enforced globally in `src/index.css:763-780`.
- **Navigation:**
  - **Desktop (`md:flex w-64`):** Fixed left sidebar (`AppNav.tsx`) listing all 13 workspace tabs + Aura AI trigger + NVIDIA Inception badge.
  - **Mobile (`< md`):** Translucent bottom dock (`.apple-blur-dock`, `.pb-safe`) with 6 items (`Home`, `Reports`, FAB `Upload`, `Trends`, `Aura AI`, `More` bottom sheet).
- **Icons:** `lucide-react` (`^0.546.0`), geometric 2px stroke, default `16px–20px` (`w-4 h-4` / `w-5 h-5`).

---

## 8. States & Responsive Rules

| State | Standard Presentation |
| --- | --- |
| **Loading** | Centered `Loader2` spinner (`animate-spin text-teal-400`) or `.animate-shimmer` skeleton cards matching target geometry |
| **Empty** | Empathetic explanation + single primary CTA (e.g., "Upload your first lab report") + zero fake vitals (`--` when wearable disconnected) |
| **Error** | Scoped `SectionErrorBoundary` / `AIErrorBoundary` recovery card with retry button; never collapses entire app shell |
| **Success** | 3-second auto-dismiss `ToastProvider` notification + live Firestore UI update |
| **Offline** | Persistent `OfflineIndicator` banner; cached Firestore reads remain accessible |

- **Responsive Breakpoints (Tailwind Mobile-First):**
  - Mobile: `< 768px` (default single-column `.flex-col`, bottom dock, stacked card layouts `md:hidden block` for dense matrices/tables)
  - Tablet / Desktop: `md >= 768px` (sidebar visible, multi-column bento grid), `lg >= 1024px`, `xl >= 1280px`
  - Container Queries: `.bento-card-container` switches `.bento-adaptive-row` from column to row at `min-width: 380px`.

---

## 9. Accessibility (WCAG 2.2 AA & Apple HIG)

- Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<footer>`) and proper heading hierarchy.
- Keyboard navigation: visible focus rings on all interactive elements, `Cmd+K` / `Ctrl+K` Spotlight Search, `Escape` closes all modals.
- Minimum `4.5:1` contrast ratio for normal text and `3:1` for large text/UI components across Light and Dark themes.
- Never convey clinical severity by color alone — always pair color with explicit badge text (`NORMAL`, `WARNING`, `CRITICAL`) and icons.
- Respect `prefers-reduced-motion` and never trap keyboard focus outside open dialogs.

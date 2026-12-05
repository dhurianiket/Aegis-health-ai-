# User Experience Flows (UX_FLOWS) — Aegis Health AI

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Related: [`PRD.md`](PRD.md) · [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) · [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`ERROR_HANDLING.md`](ERROR_HANDLING.md)

---

## 1. End-to-End Application Journey Map

```mermaid
flowchart TD
    Landing["/ — Public Landing Page + Interactive 3D Body Atlas"]
    Demo["/demo or /dashboard (Signed-Out Guest Demo Mode)"]
    Auth["AuthLoginModal (Google OAuth Popup/Redirect · Phone OTP · Email/Password)"]
    Transition["PostLoginTransition + ConsentScreen Gate (non-exempt users)"]
    Workspace["/dashboard — 13-Tab Clinical Workspace"]

    Landing -- "Upload your report — free / /demo" --> Demo
    Landing -- "Sign in" --> Auth
    Demo -- "Sign In to Save Records" --> Auth
    Auth -- "Auth Settled (getRedirectResult + onAuthStateChanged)" --> Transition
    Transition -- "Consent Granted (or Admin/Reviewer Exempt)" --> Workspace

    Workspace --> T1["#home — Pulse Dashboard + 3D Digital Twin + 6-Organ Scores"]
    Workspace --> T2["#upload — Multimodal OCR Upload & Quorum Extraction"]
    Workspace --> T3["#reports — Lab Reports Vault & Biomarker Comparisons"]
    Workspace --> T4["#trends — Longitudinal Timeline & +30/60/90d Trajectories"]
    Workspace --> T5["#medications — Rx Room + Drug-Drug / Drug-Lab / Food Matrix"]
    Workspace --> T6["#specialist — 10-Specialist AI Lounge (v2 Consent + Triage)"]
    Workspace --> T7["#sbar — Clinical Handover (3-Tier SBAR) & PDF/FHIR Exports"]
    Workspace --> T8["#family / #profile / #caremap / #calendar / #settings / #admin"]
    Workspace --> Overlay1["Cmd+K — Spotlight Clinical Protocol Search"]
    Workspace --> Overlay2["Floating Aura AI Coach Chat Drawer"]
```

---

## 2. Core User Flows

### Flow 1 — First-Time Landing & Guest Demonstration Mode
1. Unauthenticated visitor loads `/` (`PublicLandingPageRoute`).
2. `LandingPage` renders the dark-canvas Aurora landing showcase with immediate `requestAnimationFrame` hydration of the 3D NIH HRA `BodyAtlas3D` (6 interactive biomarker pins + 18 EN/HI/MR audio explanations).
3. Visitor clicks **Upload your report — free** (navigates to `/dashboard`), visits `/demo`, or uses one of the 10 `WORKSPACE_HASHES` (`#home`, `#upload`, `#reports`, `#trends`, `#sbar`, `#specialist`, `#medications`, `#settings`, `#profile`, `#admin` — `src/App.tsx:21-32`, redirecting `/#<tab>` to `/dashboard#<tab>`).
4. `MainApp` detects `!user` and boots **Guest Demonstration Mode** with synthetic profiles: `DEMO_PROFILE` (Aarav Sharma, 38M) and `DEMO_PAEDIATRIC_PROFILE` (Vihaan Sharma, 10M), plus synthetic `DEMO_SBAR`, biomarkers, and medications.
- **Loading State:** Dark `#040B16` full-screen `Loader2` spinner during initial `authLoading` settlement.
- **Error State:** If WebGL fails to initialize on `BodyAtlas3D`, displays `AtlasLoadingOverlay` with manual retry button.
- **Success State:** Interactive exploration of all workspace tabs without creating an account; destructive writes prompt sign-in.

### Flow 2 — Authentication, Redirect Settling & Consent Gate
1. User clicks **Sign in** → opens `AuthLoginModal` (Google OAuth, Phone OTP, or Email/Password).
2. Google OAuth uses `signInWithRedirect` directly when embedded in an iframe (`window !== window.parent`); in standard desktop and mobile browsers, it attempts `signInWithPopup` (45s timeout) and falls back to `signInWithRedirect` on `popup-blocked` / `unsupported-browser` / `internal-error` / timeout, returning early without calling `navigate('/dashboard')`.
3. `AuthContext.initializeAuth()` evaluates `getRedirectResult(auth)` (with 20s safety timeout + 6s bot-safety timer) before setting `authLoading = false`.
4. Upon authentication:
   - Exempt admin/reviewer accounts (`dhurianiket@gmail.com`, `reviewer@aegishealthai.co.in`) bypass `ConsentScreen` and auto-hydrate clinical telemetry.
   - Standard users with `isConsentGranted === false || null` see `<ConsentScreen>` (never a blank/black viewport).
5. Once consent is accepted, `PostLoginTransition` plays and `/dashboard` mounts deterministically.
- **Failure State:** Disposable email domains and RFC 2606 reserved domains (`example.com`/`org`/`net`, `.invalid`, `.test`, `.example`, `.localhost`) blocked by Gen 2 `beforeCreate` (`beforeUserCreated`, `functions/src/index.ts:165-233`) return an inline Auth error message; network timeout surfaces retry CTA.

### Flow 3 — Medical Report Upload & Multimodal OCR Extraction (`#upload`)
1. User opens `#upload` (`UploadCenter.tsx`), selects or drags a PDF, JPEG, PNG, WebP, HEIC, or HEIF file (`<= 4 MB` post-compression client cap; `< 25 MiB` in `storage.rules`) or captures a photo via device camera.
2. Client validates MIME type/size (SVG, HTML, XML, JS blocked) and auto-compresses images `> 4 MB` via HTML5 Canvas (`maxDim = 2048px`, JPEG `0.85`).
3. Client acquires reCAPTCHA/Turnstile tokens, uploads the binary to Firebase Storage (`users/{uid}/documents/{stableId}_{sanitizedFileName}`, `UploadCenter.tsx:862`), and invokes `extractMedicalReports()` via `geminiClient.ts` → `POST /api/ai/generate` (Vertex AI `gemini-4-hydrogen`, escalating to `gemini-4-argon` + optional 2-of-3 quorum via NIM + Bedrock).
4. Extracted payload is validated against Zod `UnifiedExtractionResultSchema` (biomarkers, reference ranges, medications, summary).
5. Structured `MedicalDocument`, `labResults`, `medications`, and `usage/stats` records persist to Firestore (`users/{uid}/documents`, tagged with active `profileId`).
6. `useClinicalContext` receives the live `onSnapshot` delta, updating 6-organ scores, trends, drug–lab alerts, and AI context immediately.
- **Loading State:** Step-by-step `EXTRACTION_STEPS` progress indicator (`Uploading...` → `Extracting with AI...` → `Saving...` → `Done ✅`).
- **Error State:** `400 MODEL_ARMOR_BLOCKED`, `429` rate limit, or OCR schema failure displays actionable plain-language message with retry/manual entry fallback.
- **Success State:** Toast confirmation + report appears immediately in `#reports` and `#home`.

### Flow 4 — Interactive 3D Digital Twin Exploration (`#home`)
1. User views `#home` (`Dashboard.tsx`), rendering `HolographicBodyScanner` (which owns the `3d-webgl` / `coronal-slice` 2D SVG toggle and wraps `ThreeBodyScanner3D`) beside 6-organ health cards, critical flags, and `WearableCoachWidget`.
2. `useGraphicsTier()` selects Tier 1 or Tier 2 quality; loader fetches versioned Male/Female `.v3.glb` (falling back to `.v3.raw.glb` if WASM is blocked).
3. Organ meshes glow with semantic rose/amber emissive states when biomarkers cross warning/critical thresholds; clicking an organ opens its linked biomarkers, FTU insights, and specialist recommendation.
- **Empty State:** If no reports are uploaded yet, displays baseline neutral anatomy + CTA to upload first lab report. If no wearable is connected, vitals display `--` (Zero-Fake-Vitals Invariant).

### Flow 5 — 10-Specialist AI Lounge Consultation (`#specialist`)
1. User opens `#specialist` (`SpecialistLounge.tsx`) and selects one of 10 `(AI)` Specialist Health Information Guides (e.g., *Heart Health Guide (AI)*).
2. If the active profile has not granted Specialist Lounge consent (or is a minor `< 18` requiring guardian consent), the per-profile consent gate prompts before chat starts.
3. User enters a question (or speaks via Web Speech API) and submits.
4. **Safety Pipeline Execution:**
   - **Pre-LLM Triage (`triage.ts`):** Checks EN/HI/Hinglish text for emergency red flags (chest pain, stroke signs, suicidal ideation, severe dyspnea, critical hypoglycemia). If triggered → halts LLM call, renders high-contrast `112` / `108` Emergency Guidance card, and excludes turn from RAG memory.
   - **Pseudonymisation:** Strips names/identifiers before sending context to Edge Worker.
   - **Edge Inference:** `POST /api/ai/generate` enforces Firebase JWT, Turnstile, Model Armor, and Specialist Dosing Output Guard.
   - **Response Rendering:** Virtualized chat list (`VirtualizedChatList` + `@chenglou/pretext` height sizing) displays Markdown + interactive `CitationBadge` pills (ICMR, ACC/AHA, ADA, KDIGO, ESC) + optional 10-language Cloud TTS playback.
5. Messages persist to `users/{uid}/profiles/{profileId}/specialistChats/{specialistId}/messages/{id}` with 180-day `expireAt` TTL.
- **Error State:** `AIErrorBoundary` isolates rendering failures; 502/503/504 errors automatically retry across Edge PoPs and swap Hydrogen ↔ Argon before surfacing a retry prompt.

### Flow 6 — Medication & Contraindication Review (`#medications`)
1. User opens `#medications` (`Medications.tsx`), views active prescriptions (real-time `onSnapshot` scoped strictly to active `profileId`), or adds a new medication.
2. System runs deterministic `evaluateDrugLabContraindications()` + `foodInteractionService` + cached RxNav/OpenFDA checks (`drugInteractionService.ts`) + optional NIM biochemical clash check.
3. `InteractionMatrix.tsx` displays desktop compatibility grid / mobile stacked cards (`md:hidden block`) with plain-language safety advisories and a button to ask Aura AI Coach.
- **Empty State:** Clean prompt to add medications manually or upload a prescription.

### Flow 7 — Clinical Handover (SBAR), PDF & FHIR R4 Export (`#sbar` & Export Modal)
1. User opens `#sbar` (`ClinicalHandover.tsx` + `SBARPreview.tsx`) or triggers `ExportModal`.
2. System loads cached SBAR (`v2.1`) or generates a fresh 3-tier SBAR (Tier 1 Triage Radar → Tier 2 SBAR Summary → Tier 3 Grounded Evidence).
3. User copies SBAR text, downloads sanitized OPD Consultation Card PDF (with ABDM Scan & Share QR) or Phlebotomy Requisition PDF, or syncs/exports HL7 FHIR R4 Bundle via Cloud Healthcare FHIR R4 (`POST /api/fhir/sync`).
- **Known Limitation (Tracked in [`ROADMAP.md`](ROADMAP.md)):** `src/services/export/qrCodeService.ts:33` now emits `/dashboard?share=<id>&uid=<uid>` so `SharedProfile` mounts directly, but `users/{uid}/shares/*` reads remain owner/admin-only until a token-scoped read Cloud Function is added for external clinicians.

### Flow 8 — Multi-Profile Family & Paediatric Management (`#family` / `#profile`)
1. Caregiver opens `FamilyHub` (available in both desktop sidebar and mobile `More` BottomSheet, `AppNav.tsx:300-308`) to create or switch profiles (e.g., *Myself*, *Mother*, *Child*).
2. Switching profile triggers confirmation if unsaved state exists, updates `ProfileContext.activeProfile`, and immediately re-scopes all Firestore listeners (`where('profileId', '==', profileId)` — fail-closed on ambiguity or error).
3. For minor profiles (`age < 18`), `dpdpPaediatricService.ts` enforces guardian consent verification and provides the DPDP Act 2023 Sec 12 erasure workflow backed by Gen 2 callable `requestDpdpErasure` and `users/{uid}/erasureRequests/{receiptId}`.

### Flow 9 — Spotlight Clinical Protocol Search (`Cmd+K` / `Ctrl+K`)
1. User presses `Cmd+K` (Mac) or `Ctrl+K` (Windows/Linux) or taps the header search button from any workspace tab.
2. `ClinicalProtocolSearchModal` opens with category filters (*Cardiology*, *Metabolic*, *Pharmacology*, *Safety & Triage*, *Clinical Communication*).
3. Queries execute against curated institutional guidelines and `POST /api/ai/clinical-search` (Vertex AI Discovery Engine).
4. User expands the reader drawer to inspect cutoffs/sources or clicks **Ask AI** / **Ask AI Health Coach** to pre-fill `ChatCoach` with that protocol context. Pressing `Escape` closes the expanded protocol reader first, then closes the Spotlight modal (`ClinicalProtocolSearchModal.tsx:219-233`).

---

## 3. Workspace Tab & Navigation Inventory (13 Tabs)

| Hash / `?tab=` | Label | Primary Component | Desktop Sidebar | Mobile Bottom Dock |
| --- | --- | --- | --- | --- |
| `#home` | Pulse Dashboard | `Dashboard.tsx` | Yes | Dock slot 1 |
| `#reports` | Reports Vault | `LabReportsSection.tsx` | Yes | Dock slot 2 |
| `#upload` | Upload Center | `UploadCenter.tsx` | Yes | Center FAB (slot 3) |
| `#trends` | Health Timeline | `Timeline.tsx` | Yes | Dock slot 4 |
| `#specialist` | Specialist Lounge | `SpecialistLounge.tsx` | Yes | `More` BottomSheet |
| `#medications` | Medications | `Medications.tsx` | Yes | `More` BottomSheet |
| `#sbar` | Clinical Handover | `ClinicalHandover.tsx` + `SBARPreview.tsx` | Yes | `More` BottomSheet |
| `#caremap` | Care Map | `CareMap.tsx` | Yes | `More` BottomSheet |
| `#calendar` | Calendar Sync | `CalendarSync.tsx` | Yes | `More` BottomSheet |
| `#family` | Family Hub | `FamilyHub.tsx` | Yes | `More` BottomSheet |
| `#profile` | Profile | `ProfileManagement.tsx` | Yes | `More` BottomSheet |
| `#settings` | Settings | `SettingsPage.tsx` | Yes | `More` BottomSheet (incomplete-profile `"Update"` badge; red dot on `More` dock icon) |
| `#admin` | Admin | `AdminDashboard.tsx` | Admin email only | Admin email only |

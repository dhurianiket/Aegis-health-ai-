# Database (Cloud Firestore) & Firebase Storage Architecture — `Aegis-health-ai-`

Back to [`DEVELOPER_GUIDE.md`](../DEVELOPER_GUIDE.md) · Deep-dive Lounge v2 spec: [`specs/LOUNGE_STORAGE_AND_CONSENT.md`](specs/LOUNGE_STORAGE_AND_CONSENT.md) · Related: [`SECURITY.md`](SECURITY.md) · [`TESTING.md`](TESTING.md)

---

## 1. Firestore Client Configuration & Persistence

- **Project & Bucket:** `aegis-health-app-90697` / `aegis-health-app-90697.firebasestorage.app`.
- **Offline Multi-Tab Cache (`src/lib/firebase/config.ts:79-89`):**
  - `initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }), experimentalAutoDetectLongPolling: true })`, with fallback to `getFirestore(app)`.
- **Write Sanitization (`src/lib/firebase/firestore.ts:99-101`):** `sanitizeData()` strips `undefined` values to `null` before writes.
- **In-Memory Sorting Pattern:** Queries filtered by `profileId` in `src/lib/firebase/firestore.ts` and `LabReportsSection.tsx` omit Firestore `orderBy()` and sort in memory via Schwartzian transforms to avoid composite index dependency failures on client reads.

---

## 2. Firestore Entity-Relationship Topology

```mermaid
erDiagram
    users ||--o{ profiles : "users/{uid}/profiles/{pid}"
    users ||--o{ documents : "users/{uid}/documents/{docId}"
    users ||--o{ labResults : "users/{uid}/labResults/{labId}"
    users ||--o{ medications : "users/{uid}/medications/{medId}"
    users ||--o{ drugInteractions : "users/{uid}/drugInteractions/{id}"
    users ||--o{ insights : "users/{uid}/insights/{id}"
    users ||--o{ scores : "users/{uid}/scores/{id}"
    users ||--o{ summaries : "users/{uid}/summaries/{id}"
    users ||--o{ conversations : "users/{uid}/conversations/{id}"
    users ||--o{ reportHistory : "users/{uid}/reportHistory/{id}"
    users ||--o{ wearableTelemetry : "users/{uid}/wearableTelemetry/{id}"
    users ||--o{ cachedReports : "users/{uid}/cachedReports/{id}"
    users ||--o{ reminders : "users/{uid}/reminders/{id}"
    users ||--o{ familyRelations : "users/{uid}/familyRelations/{id}"
    users ||--o{ shares : "users/{uid}/shares/{shareId}"
    users ||--o{ userConsents : "users/{uid}/consents/{id}"
    users ||--o{ auditLogs : "users/{uid}/auditLogs/{id}"
    users ||--o{ userFeedback : "users/{uid}/feedback/{id}"
    users ||--|| subscription : "users/{uid}/subscription/main"
    users ||--|| usageStats : "users/{uid}/usage/stats"

    profiles ||--o{ specialistChats : "specialistChats/{specialistId}"
    specialistChats ||--o{ loungeMessages : "messages/{msgId} (immutable, 180d TTL)"
    profiles ||--|| loungeConsent : "consents/specialist_lounge_ai (strict)"
    profiles ||--|| coachChat : "coachChat/session"
    profiles ||--o{ activeReferrals : "activeReferrals/{refId}"
    profiles ||--o{ cycleLogs : "cycleLogs/{logId}"
```

---

## 3. Complete Firestore Collection & Subcollection Catalog

### 3.1 Root Collections (5 Paths)
| Collection / Doc Path | Doc ID | Key Fields / TS Interface | Readers / Writers | Rules Status (`firestore.rules`) |
| --- | --- | --- | --- | --- |
| `users/{userId}` | Firebase UID | `email`, `displayName`, `photoURL`, `lastActive`, `role` (`"admin" \| "user"`) | W: `usageService.ts`; R: `AdminDashboard.tsx`, `usageService.ts` | Owner/Admin read & delete; non-admin blocked from setting/mutating `role` (`L44-48`) |
| `analytics/globalStats` | `globalStats` | Platform user/doc/storage/token/cost aggregates | R/W: `usageService.ts`, `AdminDashboard.tsx` | **Admin only** (`L75-77`); non-admin client writes fail and are caught silently |
| `globalStats/{statId}` | Arbitrary | Legacy global metrics | None active | **Admin only** (`L90-92`) |
| `feedback/{feedbackId}` | Auto-ID | `userId`, `userEmail`, `rating`, `category`, `message`, `pageUrl`, `userAgent`, `createdAt` | W: `FeedbackWidget.tsx:44` | **Rules Mismatch (Denied):** No match block; falls back to `localStorage["aegis_pending_feedback"]` |
| `coupons/{normalizedCode}` | Uppercase code (`AEGIS100`, `LAUNCH100`, `FREE100`) | `CouponData` (`code`, `discountType`, `durationMonths`, `maxRedemptions`, `currentRedemptions`, `expiresAt`, `active`) | R/W: `couponService.ts:94-118` | **Rules Mismatch (Denied):** No match block; caught and swallowed while client still writes `users/{uid}/subscription/main` |

### 3.2 User-Scoped Clinical, Profile & Operational Subcollections (`users/{uid}/...`)
| Subcollection Path | Doc ID Format | Key Fields / Interface | Rules Coverage |
| --- | --- | --- | --- |
| `profiles/{profileId}` | Auto-ID | `UserProfile` (`fullName`, `dob`, `gender`, `bloodType`, `height`, `weight`, `bmi`, `chronicConditions[]`, `allergies[]`, `reproductiveProfile?`, `paediatricConsent?`, `avatarConfig?`) | Owner/Admin wildcard (`L68-71`) |
| `profiles/{pid}/specialistChats/{chatId}` | `SpecialistId` (10 known IDs) | v2 metadata only (`specialistId`, `profileId`, `userId`, `schemaVersion: 2`, `updatedAt`, `migratedAt?`; legacy v1 `messages[]` lazily migrated & deleted) | Owner/Admin wildcard (`L68-71`) |
| `profiles/{pid}/specialistChats/{chatId}/messages/{messageId}` | `<13d epoch>-<3d seq>-<6ch rand>` or `legacy-<5d idx>` | `LoungeMessageRecord` (`role: 'user'\|'assistant'`, `content <= 20000`, `createdAt`, `expireAt` [+180d, rule max 400d], `seq` 0..99999, `schemaVersion: 2`, optional `kind: 'triage'`) | **Strict Rule (`L53-57`)**: Owner/Admin R/D; Owner-only Create with `isValidLoungeMessage`; **Update = `false` (immutable)** |
| `profiles/{pid}/consents/{purpose}` | `specialist_lounge_ai` | `LoungeConsentRecord` (`purpose`, `version: "2026-09-27.v1"`, `accepted: true`, `isMinorProfile`, `guardianConfirmed`, `acceptedAt == request.time`) | **Strict Rule (`L60-63`)**: Owner/Admin R/D; Owner-only C/U enforcing minor guardian check (`L39`) |
| `profiles/{pid}/coachChat/session` | `session` | `userId`, `profileId`, `messages[]` (capped at last 50), `updatedAt` | Owner/Admin wildcard |
| `profiles/{pid}/activeReferrals/{refId}` | Auto-ID | `ClinicalReferral` (`fromAgent`, `toSpecialist`, `reason`, `status`, `timestamp`, `resolvedAt?`) | Owner/Admin wildcard |
| `profiles/{pid}/cycleLogs/{logId}` | Auto-ID | `CycleLog` (`date`, `eventType`, `symptoms?[]`, `flowIntensity?`, `source: 'manual'`) | Owner/Admin wildcard |
| `profile/main` | `main` | Legacy profile email fallback (`usageService.ts:490`) | Owner/Admin wildcard |
| `documents/{docId}` | `doc_${Date.now()}` or deterministic `doc_<b64_32>` | `MedicalDocument` (`profileId`, `type`, `date`, `extractedDate`, `uploadedAt`, `fileName`, `fileUrl`, `storagePath`, `fileSize`, `isProcessed`, `extractedData`, `aiSummary`, `tags[]`) | Owner/Admin wildcard + Admin `collectionGroup("documents")` read (`L85-87`) |
| `labResults/{labId}` | Auto-ID or `${stableId}_lab_${i}` | `LabResult` (`profileId`, `docId`, `markerName`, `value`, `numeric_value`, `display_value`, `unit`, `referenceRange`, `status`) | Owner/Admin wildcard |
| `medications/{medId}` | Auto-ID or `${stableId}_med_${i}` | `Medication` (`name`/`genericName`, `brandName`, `rxcui`, `dosage`, `frequency`, `startDate`, `endDate`, `profileId`, `addedAt`) | Owner/Admin wildcard |
| `drugInteractions/{id}` | Auto-ID | `DrugInteraction` (`drugA`, `drugB`, `rxcuiA`, `rxcuiB`, `severity`, `description`, `plainSummary`, `source: 'rxnorm'`) | Owner/Admin wildcard |
| `insights/{insightId}` | Auto-ID | `SpecialistInsight` (`specialty`, `content`, `confidence`, `flags[]`, `sourceDocIds[]`) | Owner/Admin wildcard |
| `scores/{scoreId}` | Auto-ID | `HealthScore` (`overall`, `systems: { blood, heart, liver, kidney, metabolic, inflammation }`) | Owner/Admin wildcard |
| `summaries/{summaryId}` | Auto-ID | `ClinicalSummaryRecord` (`profileId`, `markdown`, `dataHash`, `createdAt`) | Owner/Admin wildcard |
| `conversations/{convId}` | Auto-ID | `Conversation` (`profileId`, `messages[]`, `title`, `lastUpdated`) | Owner/Admin wildcard |
| `familyRelations/{relId}` | Auto-ID | `relatedEmail`, `relationType`, `accessLevel`, `status` | Owner/Admin wildcard |
| `reportHistory/{histId}` | `hist_${Date.now()}` | `ReportHistoryEntry` (`profileId`, `docId`, `fileName`, `uploadedAt`, `extractedDate`, `markerCount`) | Owner/Admin wildcard + Composite Index `(profileId ASC, uploadedAt DESC)` |
| `wearableTelemetry/{telemetryId}` | `biometrics.id` | `WearableBiometrics` (`heartRate`, `rhr`, `hrv`, `spo2`, `steps`, `sleep`, `connectionStatus`) | Owner/Admin wildcard |
| `cachedReports/{cacheId}` | `${patientId}_${reportType}` | `CachedReport` (`sourceHash` SHA-256, `content`, `modelUsed`, `promptVersion`, `status`) | Owner/Admin wildcard |
| `reminders/{reminderId}` | Auto-ID | `LabReminder` (`testName`, `dueDate`, `reason`, `status`, `sourceReportId`, `snoozedUntil`) | Owner/Admin wildcard |
| `shares/{shareId}` | Auto-ID | `ShareOptions` + `expiresAt`, `viewCount`, `active` | **Owner/Admin Only (`L68-71`)** — blocks external QR recipients! |
| `consents/{consentId}` | Auto-ID | Initial onboarding consent (`type: "initial_consent"`, `textVersion: "v2.0"`, `items[]`, `grantedAt`) | Owner/Admin wildcard |
| `auditLogs/{logId}` | Auto-ID | `action`, `resourceId`, `timestamp`, `actor` (`src/lib/auditLogger.ts:14`) | Owner/Admin wildcard (**not immutable** — owner can update/delete) |
| `feedback/{fbId}` | Auto-ID | User-scoped copy of feedback submission (`FeedbackWidget.tsx:41`) | Owner/Admin wildcard |
| `subscription/main` | `main` | `UserSubscription` (`planId`, `status`, `scansUsedThisMonth`, `monthlyScanLimit`, `expiresAt`, `paymentId?`) | Owner/Admin wildcard (**owner-writable** — client can self-modify) |
| `usage/stats` | `stats` | Token counters (`prompt`, `response`, `thinking`), `documentsUploaded`, `totalStorageBytes`, `featureUsage{}`, `monthlyUsage{}` | Owner/Admin wildcard + Admin `collectionGroup("usage")` read (`L80-82`) |

### 3.3 Cloud Functions Developer Agent Subcollections (Admin SDK)
Written strictly server-side by `functions/src/julesWebhook.ts` and `functions/src/paperclipJulesCoordinator.ts` (bypassing client rules):
- `users/developer_agent_jules/julesSessions/{sessionId}` — tracks GitHub-triggered Jules sessions (`issueNumber`, `status`, `prUrl?`).
- `users/developer_agent_jules/systemOrchestrator/locks` — failover mutex release state.
- `users/developer_agent_jules/tasks/{taskId}` — blocked task failover diagnostics.

---

## 4. Firebase Storage & Dual Upload Pipelines

### 4.1 Storage Path & Rules Summary (`storage.rules:1-17`)
- **Scoped Path:** `/users/{userId}/{allPaths=**}` (all other paths denied).
- **Read / Delete:** Owner (`request.auth.uid == userId`) OR custom-claim Admin (`request.auth.token.admin == true`).
- **Create / Update:** **Owner-only**, strictly `< 25 * 1024 * 1024` bytes (< 25 MiB), and MIME allowlist (`image/(jpeg|jpg|png|webp|heic|heif|gif)`, `application/pdf`, `application/json`, `text/plain`, `audio/(mpeg|mp3|mp4|wav|webm|ogg|aac)`). **`image/svg+xml` is explicitly excluded** to prevent stored XSS.

### 4.2 Dual Upload Flows
1. **Interactive UI Upload (`src/components/Upload/UploadCenter.tsx`):**
   - Stricter client allowlist: only `pdf`, `jpeg`, `png`, `webp`, `heic`, `heif`; rejects `svg`, `html`, `xml`, `js`.
   - Auto-compresses images > 4 MB via Canvas (`maxDim = 2048px`, JPEG `0.85`); enforces 4 MB post-compression cap (staying under the Edge Worker's 6 MB JSON body limit).
   - Uploads to `users/${uid}/documents/${stableId}_${sanitizedFileName}` via `uploadBytes` -> `getDownloadURL`, runs `extractMedicalReports` + `reconcileDualModelConsensus`, and persists `documents`, `labResults`, `medications`, and `usage/stats`.
   - **Deletion Caveat (`src/lib/firebase/firestore.ts:328-340`):** `deleteDocumentRecord` deletes only the Firestore doc and skips `deleteObject` in Firebase Storage, leaving orphaned PHI binaries in Storage.
2. **Programmatic Pipeline (`src/services/uploadPipeline.ts`):**
   - Operates on in-memory base64 payloads (does not upload to Firebase Storage): `classifyDocument` (`confidence >= 0.7`) -> `extractLabData` -> `reconcileDualModelConsensus` -> writes `documents`, `labResults`, `reportHistory` -> computes trends, alerts, 90-day `reminders`, RxNorm DDI -> generates and stores `SBAR` (`aiSummary`).

---

## 5. Firestore Rules, Storage Rules & Indexes (Auto-Synced)

<!-- AUTO-SYNC:START:firestore-rules-matrix -->
**Firestore Helper Functions (`firestore.rules`):** `isAdmin()`, `isOwner(userId)`, `isStrictlyValidatedPath(p)`, `isValidLoungeMessage(d)`, `isValidConsent(purpose, d)`, `isValidAuditLog(userId, d)`, `isValidErasureRequest(d)`

### Firestore Match Blocks (`firestore.rules`)
| Match Path | Rules |
| --- | --- |
| `/users/{userId}/profiles/{profileId}/specialistChats/{chatId}/messages/{messageId}` | `read, delete`: `isOwner(userId) \|\| isAdmin()` ; `create`: `isOwner(userId) && isValidLoungeMessage(request.resource.data)` ; `update`: `false` |
| `/users/{userId}/profiles/{profileId}/consents/{purpose}` | `read, delete`: `isOwner(userId) \|\| isAdmin()` ; `create, update`: `isOwner(userId) && isValidConsent(purpose, request.resource.data)` |
| `/users/{userId}/auditLogs/{logId}` | `read`: `isOwner(userId) \|\| isAdmin()` ; `create`: `isOwner(userId) && isValidAuditLog(userId, request.resource.data)` ; `update, delete`: `false` |
| `/users/{userId}/erasureRequests/{requestId}` | `read`: `isOwner(userId) \|\| isAdmin()` ; `create`: `isOwner(userId) && isValidErasureRequest(request.resource.data)` ; `update, delete`: `isAdmin()` |
| `/users/{userId}/{document=**}` | `read`: `isOwner(userId) \|\| isAdmin()` ; `write`: `(isOwner(userId) \|\| isAdmin()) && !isStrictlyValidatedPath(document)` |
| `/users/{userId}` | `read`: `isOwner(userId) \|\| isAdmin()` ; `create`: `isOwner(userId) && (!('role' in request.resource.data) \|\| request.resource.data.role != 'admin' \|\| isAdmin())` ; `update`: `isOwner(userId) && (!request.resource.data.diff(resource.data).affectedKeys().hasAny(['role']) \|\| isAdmin()) \|\| isAdmin()` ; `delete`: `isOwner(userId) \|\| isAdmin()` |
| `/analytics/globalStats` | `read, write`: `isAdmin()` |
| `/{path=**}/usage/{usageId}` | `read`: `isAdmin()` |
| `/{path=**}/documents/{docId}` | `read`: `isAdmin()` |
| `/globalStats/{statId}` | `read, write`: `isAdmin()` |

### Composite Indexes (`firestore.indexes.json`)
| Collection Group | Scope | Fields |
| --- | --- | --- |
| `reportHistory` | `COLLECTION` | `profileId` (ASCENDING), `uploadedAt` (DESCENDING) |

### Firebase Storage Rules (`storage.rules`)
| Storage Path | Rules |
| --- | --- |
| `/users/{userId}/{allPaths=**}` | `read, delete`: `request.auth != null && ( request.auth.uid == userId \|\| request.auth.token.admin == true )` ; `create, update`: `request.auth != null && request.auth.uid == userId && request.resource.size < 25 * 1024 * 1024 && request.resource.contentType.matches('image/(jpeg\|jpg\|png\|webp\|heic\|heif\|gif)\|application/pdf\|application/json\|audio/(mpeg\|mp3\|mp4\|wav\|webm\|ogg\|aac)\|text/plain')` |
<!-- AUTO-SYNC:END:firestore-rules-matrix -->

### Index & TTL Notes
- **Firestore TTL Policy (Out-of-Band GCP Config):** Collection group `messages` field `expireAt` must have TTL enabled via `gcloud firestore fields ttls update expireAt --collection-group=messages --enable-ttl` (not declarable inside `firestore.indexes.json`).
- **Missing Composite Index Candidate:** `src/services/clinical/medicationService.ts:74-78` queries `users/{uid}/medications` with `where('endDate', '==', null)` + `orderBy('addedAt', 'desc')`, which has no matching composite index in `firestore.indexes.json`.
- **Rules Test Coverage (`tests/rules/firestore.rules.test.ts`):** Run via `npm run test:rules` against the Firestore Emulator; verifies 8 invariants across Lounge message schemas, 400-day TTL cap, immutability, cross-user isolation, and minor guardian consent enforcement.

---

## 6. Data Governance, Conventions & Lifecycle Rules

### 6.1 Naming Conventions
- **Collections & Subcollections:** `camelCase` (`labResults`, `specialistChats`, `wearableTelemetry`, `drugInteractions`, `auditLogs`).
- **Document Fields:** `camelCase` (`profileId`, `createdAt`, `updatedAt`, `expireAt`, `isMinor`).
- **Tenant Isolation Path:** Strictly under `users/{uid}/...` for personal/family PHI; global collections are limited to tightly scoped operational records (`clinicalProtocols`, `coupons`, `feedback`).

### 6.2 Retention, Soft Delete & TTL Policy
- **Specialist Lounge Messages:** Immutable per-message documents with mandatory `expireAt` timestamp capped at `<= 400 days` in `firestore.rules` (application default: **180 days**) purged automatically via Firestore TTL policy (`gcloud firestore fields ttls update expireAt --collection-group=messages --enable-ttl`).
- **Clinical Documents & Storage Cleanup:** Deleting a document record in `users/{uid}/documents` must also plan removal of its paired Storage blob in `users/{uid}/uploads/` (tracked in [`ROADMAP.md`](ROADMAP.md)).
- **DPDP Act 2023 Paediatric Erasure:** Minor (`< 18`) erasure requests are captured via `dpdpPaediatricService.ts`; automated 72-hour server-side cascading deletion across Firestore, Storage, and Cloud Healthcare FHIR R4 is tracked as a P0 item in [`ROADMAP.md`](ROADMAP.md).

### 6.3 Sensitive Data (PHI) & Auditing
- All lab biomarkers, uploaded PDFs/images, prescriptions, family profiles, and Specialist Lounge chats are classified as Sensitive Personal Health Information (PHI).
- Client-side pseudonymisation (`src/services/lounge/pseudonymise.ts`) redacts Aadhaar, ABHA, phone numbers, emails, and UHID/MRN before LLM inference.
- Audit events are written via `src/lib/auditLogger.ts` to `users/{uid}/auditLogs` (hardening to append-only rules is tracked in [`SECURITY.md`](SECURITY.md#7-verified-code-level-security--hardening-backlog)).

### 6.4 Schema Evolution & Migration Rules
1. Document every new collection, subcollection, or required field in `docs/DATABASE.md`.
2. Update `firestore.rules` and `firestore.indexes.json` alongside schema changes (deploy indexes explicitly via `firebase deploy --only firestore:indexes`).
3. Prefer backward-compatible lazy migrations (e.g., Specialist Lounge v1 array → v2 message subcollection) to avoid breaking existing production user documents.
4. Verify security boundaries with `npm run test:rules` against the Firestore Emulator before shipping.

### 6.5 Demo & Seed Data
- Signed-out Guest Demo Mode uses static in-memory synthetic fixtures in [`src/data/sandboxDemoData.ts`](../src/data/sandboxDemoData.ts) (`DEMO_PROFILE` Aarav Sharma 38M, `DEMO_PAEDIATRIC_PROFILE` Vihaan Sharma 10M, `DEMO_SBAR`, sample biomarkers & medications). Never seed fake vitals into authenticated user Firestore paths (Zero-Fake-Vitals Invariant).

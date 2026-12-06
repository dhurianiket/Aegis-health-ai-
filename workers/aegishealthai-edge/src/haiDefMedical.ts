/**
 * Google HAI-DEF Scale-to-Zero Cloud Run L4 GPU Adapters:
 * 1. MedGemma 2 (`POST /api/ai/medgemma`) — deep clinical audit + multimodal medical imaging
 * 2. TxGemma 9B (`POST /api/ai/txgemma`) — pharmacology, ADME, CYP450 & drug-lab safety verification
 * 3. MedSigLIP-448 (`POST /api/ai/med-image-triage`) — zero-shot scan triage & longitudinal comparison
 * 4. HeAR (`POST /api/ai/respiratory-screen`) — 10-second cough/breath respiratory wellness screening
 *
 * Security Invariants:
 * - Strictly validates Cloud Run `.run.app` HTTPS URLs (prevents SSRF)
 * - Authenticates via Google OIDC Identity Token (`--no-allow-unauthenticated` Cloud Run)
 * - Runs mandatory server-side Indian PHI De-Identification before sending text to GPU region
 * - Enforces Specialist Dosing Guard on MedGemma & TxGemma clinical outputs
 */

import { isPlainObject } from "./payloadSecurity";
import { deidentifyClinicalText } from "./deidentify";
import { SAFE_DOSING_REPLY, detectPatientDirectedDosing, extractDoseAmounts } from "./dosingGuard";

const MAX_IMAGE_BASE64_CHARS = 8_200_000; // ~6 MB decoded
const MAX_AUDIO_BASE64_CHARS = 5_600_000; // ~4 MB decoded (~10s audio)
const ALLOWED_MODES = new Set(["clinical_audit", "imaging_triage", "chat"]);
const ALLOWED_TXGEMMA_MODES = new Set(["interaction_review", "drug_lab_safety", "adme_profile"]);
const ALLOWED_MODALITIES = new Set(["chest_xray", "dermatology", "ecg_strip", "general"]);

export function validatePrivateCloudRunUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== "https:") return null;
    if (!u.hostname.endsWith(".run.app") && !u.hostname.endsWith(".aegishealthai.co.in")) {
      return null;
    }
    return `${u.origin}`;
  } catch {
    return null;
  }
}

export interface ValidatedMedGemmaPayload {
  mode: "clinical_audit" | "imaging_triage" | "chat";
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  imageBase64?: string;
  imageMimeType?: string;
  maxTokens: number;
  temperature: number;
  calculatorInputs?: Record<string, unknown>;
}

export function validateMedGemmaPayload(
  raw: unknown,
): { ok: true; data: ValidatedMedGemmaPayload } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: "Payload must be a JSON object" };
  }
  const mode = typeof raw.mode === "string" && ALLOWED_MODES.has(raw.mode)
    ? (raw.mode as ValidatedMedGemmaPayload["mode"])
    : "clinical_audit";

  if (!Array.isArray(raw.messages) || raw.messages.length === 0 || raw.messages.length > 16) {
    return { ok: false, error: "messages must be a non-empty array (<= 16 entries)" };
  }

  const messages: ValidatedMedGemmaPayload["messages"] = [];
  for (const m of raw.messages) {
    if (!isPlainObject(m)) return { ok: false, error: "Invalid message object" };
    const role = m.role;
    const content = typeof m.content === "string" ? m.content.trim() : "";
    if ((role !== "system" && role !== "user" && role !== "assistant") || !content || content.length > 16_000) {
      return { ok: false, error: "Each message requires valid role and content (1..16000 chars)" };
    }
    messages.push({ role, content });
  }

  let imageBase64: string | undefined;
  let imageMimeType: string | undefined;
  if (raw.imageBase64 !== undefined) {
    if (typeof raw.imageBase64 !== "string" || raw.imageBase64.length > MAX_IMAGE_BASE64_CHARS) {
      return { ok: false, error: "imageBase64 exceeds 6 MB limit or is invalid" };
    }
    imageBase64 = raw.imageBase64.replace(/^data:[^;]+;base64,/i, "").trim();
    imageMimeType = typeof raw.imageMimeType === "string" ? raw.imageMimeType.trim().slice(0, 64) : "image/jpeg";
  }

  const maxTokens =
    typeof raw.maxTokens === "number" && Number.isFinite(raw.maxTokens)
      ? Math.max(32, Math.min(2048, Math.floor(raw.maxTokens)))
      : 768;
  const temperature =
    typeof raw.temperature === "number" && Number.isFinite(raw.temperature)
      ? Math.max(0, Math.min(1, raw.temperature))
      : 0.1;

  const calculatorInputs = isPlainObject(raw.calculatorInputs) ? raw.calculatorInputs : undefined;

  return {
    ok: true,
    data: { mode, messages, imageBase64, imageMimeType, maxTokens, temperature, calculatorInputs },
  };
}

export interface ValidatedMedSigLipPayload {
  imageBase64: string;
  baselineImageBase64?: string;
  modality: "chest_xray" | "dermatology" | "ecg_strip" | "general";
  candidateLabels?: string[];
}

export function validateMedSigLipPayload(
  raw: unknown,
): { ok: true; data: ValidatedMedSigLipPayload } | { ok: false; error: string } {
  if (!isPlainObject(raw)) return { ok: false, error: "Payload must be a JSON object" };
  const rawImg = typeof raw.imageBase64 === "string" ? raw.imageBase64.trim() : "";
  if (!rawImg || rawImg.length > MAX_IMAGE_BASE64_CHARS) {
    return { ok: false, error: "imageBase64 is required and must be <= 6 MB" };
  }
  const imageBase64 = rawImg.replace(/^data:[^;]+;base64,/i, "").trim();

  let baselineImageBase64: string | undefined;
  if (raw.baselineImageBase64 !== undefined) {
    if (typeof raw.baselineImageBase64 !== "string" || raw.baselineImageBase64.length > MAX_IMAGE_BASE64_CHARS) {
      return { ok: false, error: "baselineImageBase64 must be <= 6 MB" };
    }
    baselineImageBase64 = raw.baselineImageBase64.replace(/^data:[^;]+;base64,/i, "").trim();
  }

  const modality = typeof raw.modality === "string" && ALLOWED_MODALITIES.has(raw.modality)
    ? (raw.modality as ValidatedMedSigLipPayload["modality"])
    : "chest_xray";

  let candidateLabels: string[] | undefined;
  if (raw.candidateLabels !== undefined) {
    if (!Array.isArray(raw.candidateLabels) || raw.candidateLabels.length > 12) {
      return { ok: false, error: "candidateLabels must be an array of at most 12 strings" };
    }
    candidateLabels = raw.candidateLabels
      .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      .map((s) => s.trim().slice(0, 160));
  }

  return { ok: true, data: { imageBase64, baselineImageBase64, modality, candidateLabels } };
}

export interface ValidatedHearPayload {
  audioBase64: string;
  mimeType: string;
  aqiIndex?: number;
}

export function validateHearPayload(
  raw: unknown,
): { ok: true; data: ValidatedHearPayload } | { ok: false; error: string } {
  if (!isPlainObject(raw)) return { ok: false, error: "Payload must be a JSON object" };
  const rawAudio = typeof raw.audioBase64 === "string" ? raw.audioBase64.trim() : "";
  if (!rawAudio || rawAudio.length > MAX_AUDIO_BASE64_CHARS) {
    return { ok: false, error: "audioBase64 is required and must be <= 4 MB (~10s clip)" };
  }
  const audioBase64 = rawAudio.replace(/^data:[^;]+;base64,/i, "").trim();
  const mimeType = typeof raw.mimeType === "string" ? raw.mimeType.split(";")[0].trim().toLowerCase() : "audio/wav";
  if (!["audio/wav", "audio/x-wav", "audio/flac", "audio/ogg", "audio/webm"].includes(mimeType)) {
    return { ok: false, error: "Unsupported audio mimeType for HeAR screening" };
  }
  const aqiIndex =
    typeof raw.aqiIndex === "number" && Number.isFinite(raw.aqiIndex)
      ? Math.max(0, Math.min(500, Math.round(raw.aqiIndex)))
      : undefined;
  return { ok: true, data: { audioBase64, mimeType, aqiIndex } };
}

/**
 * Invokes private Cloud Run MedGemma 2 service after mandatory Indian PHI scrubbing
 * and enforces the Specialist Dosing Guard on replies.
 */
export async function invokeCloudRunMedGemma(params: {
  serviceUrl: string;
  oidcToken: string;
  payload: ValidatedMedGemmaPayload;
  applyDosingGuard: boolean;
  gcpProjectId?: string;
  gcpAccessToken?: string;
  nimApiKey?: string;
  signal?: AbortSignal;
}): Promise<
  | { ok: true; data: Record<string, unknown>; outputGuard: "pass" | "replaced" | "off"; redactionCount: number }
  | { ok: false; status: number; error: string }
> {
  // Mandatory pre-send Indian PHI de-identification on every user/assistant message
  let redactionCount = 0;
  const scrubbedMessages: Array<{ role: string; content: string }> = [];
  for (const m of params.payload.messages) {
    if (m.role === "system") {
      scrubbedMessages.push(m);
      continue;
    }
    const deid = await deidentifyClinicalText({
      text: m.content,
      gcpProjectId: params.gcpProjectId,
      gcpAccessToken: params.gcpAccessToken,
      nimApiKey: params.nimApiKey,
      useCloudDeid: false, // Deterministic fast edge pass (< 1 ms) before L4 GPU call
      signal: params.signal,
    });
    redactionCount += deid.redactionCount;
    scrubbedMessages.push({ role: m.role, content: deid.deidentifiedText });
  }

  const res = await fetch(`${params.serviceUrl}/v1/medgemma/infer`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.oidcToken}`,
    },
    body: JSON.stringify({
      mode: params.payload.mode,
      messages: scrubbedMessages,
      ...(params.payload.imageBase64 ? { image_base64: params.payload.imageBase64 } : {}),
      ...(params.payload.imageMimeType ? { image_mime_type: params.payload.imageMimeType } : {}),
      max_tokens: params.payload.maxTokens,
      temperature: params.payload.temperature,
      ...(params.payload.calculatorInputs ? { calculator_inputs: params.payload.calculatorInputs } : {}),
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return {
      ok: false,
      status: res.status,
      error: errText.slice(0, 240) || `MedGemma Cloud Run returned HTTP ${res.status}`,
    };
  }

  const json = (await res.json()) as Record<string, unknown>;
  let outputGuard: "pass" | "replaced" | "off" = "off";
  if (params.applyDosingGuard && typeof json.text === "string") {
    const knownDoses = new Set(extractDoseAmounts(scrubbedMessages.map((m) => m.content).join("\n")));
    const verdict = detectPatientDirectedDosing(json.text, { knownDoses });
    if (verdict.matched) {
      json.text = SAFE_DOSING_REPLY;
      outputGuard = "replaced";
    } else {
      outputGuard = "pass";
    }
  }

  return {
    ok: true,
    data: { ...json, phiRedactionsApplied: redactionCount },
    outputGuard,
    redactionCount,
  };
}

export interface ValidatedTxGemmaPayload {
  mode: "interaction_review" | "drug_lab_safety" | "adme_profile";
  medications: Array<{ name: string; dose?: string; frequency?: string }>;
  labs: Array<{ name: string; value: number | string; unit?: string; status?: string }>;
  question?: string;
  maxTokens: number;
  temperature: number;
}

export function validateTxGemmaPayload(
  raw: unknown,
): { ok: true; data: ValidatedTxGemmaPayload } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: "Payload must be a JSON object" };
  }
  const mode =
    typeof raw.mode === "string" && ALLOWED_TXGEMMA_MODES.has(raw.mode)
      ? (raw.mode as ValidatedTxGemmaPayload["mode"])
      : "interaction_review";

  if (!Array.isArray(raw.medications) || raw.medications.length === 0 || raw.medications.length > 20) {
    return { ok: false, error: "medications must be a non-empty array (<= 20 entries)" };
  }

  const medications: ValidatedTxGemmaPayload["medications"] = [];
  for (const item of raw.medications) {
    if (!isPlainObject(item)) return { ok: false, error: "Each medication entry must be an object" };
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (!name || name.length > 160) {
      return { ok: false, error: "Each medication requires a name (1..160 chars)" };
    }
    const dose = typeof item.dose === "string" && item.dose.trim() ? item.dose.trim().slice(0, 80) : undefined;
    const frequency =
      typeof item.frequency === "string" && item.frequency.trim() ? item.frequency.trim().slice(0, 80) : undefined;
    medications.push({ name, ...(dose ? { dose } : {}), ...(frequency ? { frequency } : {}) });
  }

  const labs: ValidatedTxGemmaPayload["labs"] = [];
  if (raw.labs !== undefined) {
    if (!Array.isArray(raw.labs) || raw.labs.length > 25) {
      return { ok: false, error: "labs must be an array of at most 25 entries" };
    }
    for (const item of raw.labs) {
      if (!isPlainObject(item)) return { ok: false, error: "Each lab entry must be an object" };
      const name = typeof item.name === "string" ? item.name.trim() : "";
      const val = item.value;
      const validVal =
        (typeof val === "number" && Number.isFinite(val)) ||
        (typeof val === "string" && val.trim().length > 0 && val.trim().length <= 40);
      if (!name || name.length > 120 || !validVal) {
        return { ok: false, error: "Each lab entry requires a valid name and value" };
      }
      const unit = typeof item.unit === "string" && item.unit.trim() ? item.unit.trim().slice(0, 40) : undefined;
      const status = typeof item.status === "string" && item.status.trim() ? item.status.trim().slice(0, 40) : undefined;
      labs.push({
        name,
        value: typeof val === "number" ? val : String(val).trim(),
        ...(unit ? { unit } : {}),
        ...(status ? { status } : {}),
      });
    }
  }

  let question: string | undefined;
  if (raw.question !== undefined && raw.question !== null) {
    if (typeof raw.question !== "string" || raw.question.trim().length > 2000) {
      return { ok: false, error: "question must be a string <= 2000 chars" };
    }
    const trimmed = raw.question.trim();
    if (trimmed.length > 0) question = trimmed;
  }

  const maxTokens =
    typeof raw.maxTokens === "number" && Number.isFinite(raw.maxTokens)
      ? Math.max(64, Math.min(1536, Math.floor(raw.maxTokens)))
      : 768;
  const temperature =
    typeof raw.temperature === "number" && Number.isFinite(raw.temperature)
      ? Math.max(0, Math.min(1, raw.temperature))
      : 0.1;

  return {
    ok: true,
    data: { mode, medications, labs, ...(question ? { question } : {}), maxTokens, temperature },
  };
}

/**
 * Invokes private Cloud Run TxGemma 9B service after mandatory Indian PHI scrubbing
 * and strictly enforces the Specialist Dosing Guard on all pharmacology replies.
 */
export async function invokeCloudRunTxGemma(params: {
  serviceUrl: string;
  oidcToken: string;
  payload: ValidatedTxGemmaPayload;
  applyDosingGuard: boolean;
  gcpProjectId?: string;
  gcpAccessToken?: string;
  nimApiKey?: string;
  signal?: AbortSignal;
}): Promise<
  | { ok: true; data: Record<string, unknown>; outputGuard: "pass" | "replaced" | "off"; redactionCount: number }
  | { ok: false; status: number; error: string }
> {
  let redactionCount = 0;

  let scrubbedQuestion: string | undefined;
  if (params.payload.question) {
    const deidQ = await deidentifyClinicalText({
      text: params.payload.question,
      gcpProjectId: params.gcpProjectId,
      gcpAccessToken: params.gcpAccessToken,
      nimApiKey: params.nimApiKey,
      useCloudDeid: false,
      signal: params.signal,
    });
    redactionCount += deidQ.redactionCount;
    scrubbedQuestion = deidQ.deidentifiedText;
  }

  const scrubbedMeds: ValidatedTxGemmaPayload["medications"] = [];
  for (const med of params.payload.medications) {
    const deidName = await deidentifyClinicalText({
      text: med.name,
      useCloudDeid: false,
      signal: params.signal,
    });
    redactionCount += deidName.redactionCount;
    scrubbedMeds.push({
      ...med,
      name: deidName.deidentifiedText,
    });
  }

  const res = await fetch(`${params.serviceUrl}/v1/txgemma/infer`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.oidcToken}`,
    },
    body: JSON.stringify({
      mode: params.payload.mode,
      medications: scrubbedMeds,
      labs: params.payload.labs,
      ...(scrubbedQuestion ? { question: scrubbedQuestion } : {}),
      max_tokens: params.payload.maxTokens,
      temperature: params.payload.temperature,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return {
      ok: false,
      status: res.status,
      error: errText.slice(0, 240) || `TxGemma Cloud Run returned HTTP ${res.status}`,
    };
  }

  const json = (await res.json()) as Record<string, unknown>;
  let outputGuard: "pass" | "replaced" | "off" = "off";
  if (params.applyDosingGuard && typeof json.text === "string") {
    const inputText = [
      ...scrubbedMeds.map((m) => `${m.name} ${m.dose || ""}`.trim()),
      scrubbedQuestion || "",
    ].join("\n");
    const knownDoses = new Set(extractDoseAmounts(inputText));
    const verdict = detectPatientDirectedDosing(json.text, { knownDoses });
    if (verdict.matched) {
      json.text = SAFE_DOSING_REPLY;
      outputGuard = "replaced";
    } else {
      outputGuard = "pass";
    }
  }

  return {
    ok: true,
    data: { ...json, phiRedactionsApplied: redactionCount },
    outputGuard,
    redactionCount,
  };
}

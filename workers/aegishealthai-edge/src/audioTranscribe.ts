/**
 * Vertex AI Clinical Audio Transcription Adapter (`POST /api/audio/transcribe`)
 *
 * Uses Google Vertex AI `gemini-3.5-transcribe` (locations/global) with automatic
 * fallback to `gemini-3.8-flash` for Hindi, Marathi, Tamil, Telugu, English, and
 * Hinglish OPD clinical recordings (capped at 8 MB decoded / ~5 min compressed audio).
 */

import { isPlainObject } from "./payloadSecurity";

export const MAX_AUDIO_DECODED_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_AUDIO_BASE64_LENGTH = Math.ceil((MAX_AUDIO_DECODED_BYTES * 4) / 3) + 64;

export const ALLOWED_AUDIO_MIME_TYPES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/flac",
]);

export const TRANSCRIBE_PRIMARY_MODEL = "gemini-3.5-transcribe";
export const TRANSCRIBE_FALLBACK_MODEL = "gemini-3.8-flash";

export interface ValidatedAudioTranscribePayload {
  audioBase64: string;
  mimeType: string;
  languageHint?: string;
}

export function normalizeAudioMimeType(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const base = raw.split(";")[0]?.trim().toLowerCase() || "";
  if (!ALLOWED_AUDIO_MIME_TYPES.has(base)) return null;
  if (base === "audio/x-m4a" || base === "audio/m4a") return "audio/mp4";
  if (base === "audio/x-wav") return "audio/wav";
  if (base === "audio/mp3") return "audio/mpeg";
  return base;
}

export function validateAudioTranscribePayload(
  raw: unknown,
): { ok: true; data: ValidatedAudioTranscribePayload } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: "Audio transcription payload must be a JSON object" };
  }

  const rawAudio = typeof raw.audioBase64 === "string" ? raw.audioBase64.trim() : "";
  if (!rawAudio) {
    return { ok: false, error: "audioBase64 is required" };
  }

  // Strip optional data URI prefix (`data:audio/webm;codecs=opus;base64,...`) in O(n) without regex backtracking
  let audioBase64 = rawAudio;
  let inferredMime: string | undefined;
  if (rawAudio.slice(0, 5).toLowerCase() === "data:") {
    const commaIdx = rawAudio.indexOf(",");
    if (commaIdx > 5 && commaIdx <= 128) {
      const meta = rawAudio.slice(5, commaIdx);
      const parts = meta
        .split(";")
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length >= 2 && parts[parts.length - 1].toLowerCase() === "base64") {
        inferredMime = parts[0];
        audioBase64 = rawAudio.slice(commaIdx + 1).trim();
      }
    }
  }

  if (audioBase64.length > MAX_AUDIO_BASE64_LENGTH) {
    return { ok: false, error: "Audio clip exceeds maximum allowed size of 8 MB" };
  }
  if (!/^[A-Za-z0-9+/=\s]+$/.test(audioBase64)) {
    return { ok: false, error: "audioBase64 contains invalid base64 characters" };
  }
  const cleanBase64 = audioBase64.replace(/\s+/g, "");
  const approxDecodedBytes = Math.floor((cleanBase64.length * 3) / 4);
  if (approxDecodedBytes > MAX_AUDIO_DECODED_BYTES) {
    return { ok: false, error: "Audio clip exceeds maximum allowed size of 8 MB" };
  }

  const mimeType = normalizeAudioMimeType(raw.mimeType ?? inferredMime);
  if (!mimeType) {
    return {
      ok: false,
      error: "Unsupported audio mimeType. Allowed: audio/webm, audio/mp4, audio/mpeg, audio/wav, audio/ogg, audio/flac",
    };
  }

  let languageHint: string | undefined;
  if (raw.languageHint !== undefined) {
    if (typeof raw.languageHint !== "string" || raw.languageHint.length > 120) {
      return { ok: false, error: "languageHint must be a short string (<= 120 chars)" };
    }
    languageHint = raw.languageHint.trim() || undefined;
  }

  return {
    ok: true,
    data: {
      audioBase64: cleanBase64,
      mimeType,
      languageHint,
    },
  };
}

export interface VertexAudioTranscribeResult {
  ok: true;
  transcript: string;
  modelUsed: string;
  usageMetadata?: Record<string, unknown>;
}

export interface VertexAudioTranscribeError {
  ok: false;
  status: number;
  error: string;
}

async function callVertexTranscribeModel(params: {
  model: string;
  projectId: string;
  location: string;
  accessToken: string;
  payload: ValidatedAudioTranscribePayload;
  signal?: AbortSignal;
}): Promise<VertexAudioTranscribeResult | VertexAudioTranscribeError> {
  const { model, projectId, location, accessToken, payload, signal } = params;
  const host =
    location === "global"
      ? "https://aiplatform.googleapis.com"
      : `https://${encodeURIComponent(location)}-aiplatform.googleapis.com`;
  const endpoint = `${host}/v1/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(location)}/publishers/google/models/${encodeURIComponent(model)}:generateContent`;

  const hintClause = payload.languageHint
    ? ` Expected language(s): ${payload.languageHint}.`
    : " Languages may include Hindi, Marathi, Tamil, Telugu, English, or code-mixed Hinglish.";

  const promptText =
    "Transcribe this Indian clinical consultation recording verbatim. Preserve exact spoken symptom terms, numbers, vitals, dosages, and Indian medicine brand names without diagnosing or adding commentary. Output only the clean verbatim transcript text." +
    hintClause;

  const isThinkingModel = model === "gemini-3.8-flash";
  const body: Record<string, unknown> = {
    contents: [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              mimeType: payload.mimeType,
              data: payload.audioBase64,
            },
          },
          { text: promptText },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 4096,
      ...(isThinkingModel ? { thinkingConfig: { thinkingLevel: "low" } } : {}),
    },
  };

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
      "x-goog-user-project": projectId,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    return {
      ok: false,
      status: response.status,
      error: errText.slice(0, 300) || `Vertex transcribe failed (${response.status})`,
    };
  }

  const parsed = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
    usageMetadata?: Record<string, unknown>;
  };

  const parts = parsed.candidates?.[0]?.content?.parts || [];
  const transcript = parts
    .filter((p) => !p?.thought && typeof p?.text === "string")
    .map((p) => p.text)
    .join("")
    .trim();

  if (!transcript) {
    return {
      ok: false,
      status: 502,
      error: "Vertex returned an empty audio transcript",
    };
  }

  return {
    ok: true,
    transcript,
    modelUsed: model,
    usageMetadata: parsed.usageMetadata,
  };
}

/**
 * Transcribes clinical audio using `gemini-3.5-transcribe` with automatic
 * fallback to `gemini-3.8-flash` if the dedicated transcribe model is unavailable.
 */
export async function transcribeAudioWithVertex(params: {
  projectId: string;
  location?: string;
  accessToken: string;
  payload: ValidatedAudioTranscribePayload;
  signal?: AbortSignal;
}): Promise<VertexAudioTranscribeResult | VertexAudioTranscribeError> {
  const location = params.location || "global";
  const primary = await callVertexTranscribeModel({
    model: TRANSCRIBE_PRIMARY_MODEL,
    projectId: params.projectId,
    location,
    accessToken: params.accessToken,
    payload: params.payload,
    signal: params.signal,
  });

  if (primary.ok || params.signal?.aborted) {
    return primary;
  }

  if (primary.status === 400 || primary.status === 401) {
    return primary;
  }

  return callVertexTranscribeModel({
    model: TRANSCRIBE_FALLBACK_MODEL,
    projectId: params.projectId,
    location,
    accessToken: params.accessToken,
    payload: params.payload,
    signal: params.signal,
  });
}

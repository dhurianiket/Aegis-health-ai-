/**
 * Indic Vernacular Ambient OPD Scribe
 *
 * Audio Transcription: Google Vertex AI `gemini-3.5-transcribe` via Edge `POST /api/audio/transcribe`
 * Clinical Structuring:
 * - Primary: AWS Bedrock Mumbai (`ap-south-1`) `mistral.mistral-large-3-675b-instruct` (AWS Activate credits)
 * - Backup: NVIDIA NIM (`$0` Inception) `nvidia/nemotron-3.5-lightning-30b-a3b`
 * - Final Offline Fallback: Deterministic Indic vernacular heuristic parser
 *
 * Converts doctor-patient clinical conversations in Hindi (हिंदी), Marathi (मराठी),
 * Tamil (தமிழ்), Telugu (తెలుగు), English, and colloquial Hinglish / vernacular code-mixing
 * into formal, structured medical documentation (English translation + SOAP + SBAR + Vitals/Meds).
 */

import { converseBedrock, BEDROCK_MODELS } from "./bedrockService";
import { converseNim, NVIDIA_MODELS } from "./nvidiaNimService";
import { safeJsonParse } from "../../utils/aiUtils";
import { getAuthToken } from "../../lib/authTokenProvider";
import { getEdgeApiBaseUrl } from "../../lib/geminiClient";

export interface IndicSoapNotes {
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
}

export interface IndicSbarSummary {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
}

export interface IndicExtractedVitals {
  bloodPressure?: string;
  heartRate?: number;
  temperature?: string;
  symptoms: string[];
  medicationsMentioned: string[];
}

export interface IndicScribeResult {
  rawTranscript: string;
  detectedLanguage: string;
  englishMedicalTranslation: string;
  soapNotes: IndicSoapNotes;
  sbarSummary: IndicSbarSummary;
  extractedVitals: IndicExtractedVitals;
  audioEngine: string;
  transcriptionModel?: string;
  latencyMs: number;
}

export interface AudioTranscriptionResult {
  transcript: string;
  modelUsed: string;
  latencyMs: number;
}

let audioTranscribeFetchForTests: typeof fetch | null = null;

/** Test-only: inject fetch mock for `/api/audio/transcribe`. */
export function __setAudioTranscribeFetchForTests(fetchImpl: typeof fetch | null): void {
  audioTranscribeFetchForTests = fetchImpl;
}

const INDIC_SCRIBE_SYSTEM_PROMPT = `You are a Senior Ambient OPD Clinical Scribe specializing in Indian multilingual healthcare documentation (Hindi, Marathi, Tamil, Telugu, English, and Hinglish).

YOUR TASKS:
1. Detect Language: Identify the dominant Indian language/code-mixed dialect (e.g. "Hindi / Hinglish", "Marathi", "Tamil", "Telugu", "Indian English").
2. Translation: Translate colloquial symptom descriptions and vernacular idioms into formal medical English terminology (e.g., "छातीत जळजळ आणि धडधड" -> "Retrosternal pyrosis and palpitations").
3. SOAP Notes:
   - Subjective: Chief complaint, history of present illness, patient reported symptoms.
   - Objective: Clinical findings, vitals mentioned, examination observations.
   - Assessment: Primary working diagnosis, stability status.
   - Plan: Investigations ordered, treatment regimen, follow-up instructions.
4. SBAR Summary: Standard concise Situation, Background, Assessment, Recommendation.
5. Entity Extraction: Vitals, structured symptoms list, and medications mentioned.

OUTPUT FORMAT:
Respond with valid JSON matching this schema:
{
  "detectedLanguage": string,
  "englishMedicalTranslation": string,
  "soapNotes": {
    "subjective": string,
    "objective": string,
    "assessment": string,
    "plan": string
  },
  "sbarSummary": {
    "situation": string,
    "background": string,
    "assessment": string,
    "recommendation": string
  },
  "extractedVitals": {
    "bloodPressure": string or null,
    "heartRate": number or null,
    "temperature": string or null,
    "symptoms": string[],
    "medicationsMentioned": string[]
  }
}`;

/**
 * Sends a recorded clinical audio clip (<= 8 MB) to Cloudflare Edge `POST /api/audio/transcribe`
 * backed by Vertex AI `gemini-3.5-transcribe`.
 */
export async function transcribeIndicAudio(params: {
  audioBase64: string;
  mimeType: string;
  languageHint?: string;
  signal?: AbortSignal;
}): Promise<AudioTranscriptionResult> {
  const startTime = Date.now();
  const fetchImpl = audioTranscribeFetchForTests || fetch;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (!audioTranscribeFetchForTests) {
    const token = await getAuthToken();
    if (!token) {
      throw new Error("Sign in to transcribe clinical audio recordings.");
    }
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetchImpl(`${getEdgeApiBaseUrl()}/api/audio/transcribe`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      audioBase64: params.audioBase64,
      mimeType: params.mimeType,
      ...(params.languageHint ? { languageHint: params.languageHint } : {}),
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Audio transcription failed (HTTP ${res.status}): ${errText.slice(0, 200)}`);
  }

  const json = (await res.json()) as { transcript?: unknown; modelUsed?: unknown };
  const transcript = typeof json.transcript === "string" ? json.transcript.trim() : "";
  if (!transcript) {
    throw new Error("Audio transcription returned empty text.");
  }

  return {
    transcript,
    modelUsed: typeof json.modelUsed === "string" ? json.modelUsed : "gemini-3.5-transcribe",
    latencyMs: Date.now() - startTime,
  };
}

/**
 * Heuristic fallback parser if cloud scribe providers are unavailable
 */
export function generateHeuristicScribe(
  rawTranscript: string,
  detectedLanguage = "Indian Multilingual (Heuristic)",
): IndicScribeResult {
  const norm = rawTranscript.toLowerCase();
  const symptoms: string[] = [];
  const meds: string[] = [];

  if (
    norm.includes("छातीत") ||
    norm.includes("सीने") ||
    norm.includes("seene") ||
    norm.includes("chest") ||
    norm.includes("धडधड") ||
    norm.includes("dhadkan") ||
    norm.includes("jalan")
  ) {
    symptoms.push("Chest Discomfort / Palpitations");
  }
  if (
    norm.includes("ताप") ||
    norm.includes("fever") ||
    norm.includes("बुखार") ||
    norm.includes("bukhar")
  ) {
    symptoms.push("Pyrexia (Fever)");
  }
  if (
    norm.includes("खोकला") ||
    norm.includes("cough") ||
    norm.includes("खांसी") ||
    norm.includes("khansi") ||
    norm.includes("khasi")
  ) {
    symptoms.push("Cough / Respiratory irritation");
  }
  if (
    norm.includes("पोटात") ||
    norm.includes("stomach") ||
    norm.includes("पेन") ||
    norm.includes("दर्द") ||
    norm.includes("dard") ||
    norm.includes("pet") ||
    norm.includes("pait")
  ) {
    symptoms.push("Abdominal Pain / Gastric Distress");
  }
  if (
    norm.includes("श्वास") ||
    norm.includes("सांस") ||
    norm.includes("saans") ||
    norm.includes("breath") ||
    norm.includes("dum")
  ) {
    symptoms.push("Dyspnea / Breathlessness");
  }
  if (
    norm.includes("डोके") ||
    norm.includes("सरदर्द") ||
    norm.includes("sir dard") ||
    norm.includes("headache")
  ) {
    symptoms.push("Cephalea / Headache");
  }

  return {
    rawTranscript,
    detectedLanguage,
    englishMedicalTranslation: `Patient reports: ${rawTranscript}. Symptoms include: ${symptoms.join(", ") || "General discomfort"}.`,
    soapNotes: {
      subjective: `Patient presents with self-reported complaints: ${rawTranscript}.`,
      objective: "Physical exam and vital signs deferred to attending clinician.",
      assessment: `Clinical presentation suggestive of: ${symptoms[0] || "Undifferentiated presentation"}.`,
      plan: "Proceed with clinical review and baseline diagnostic workup.",
    },
    sbarSummary: {
      situation: `OPD consultation regarding: ${symptoms[0] || "General consultation"}.`,
      background: "Ambulatory outpatient visit.",
      assessment: `Patient reports ${symptoms.join(", ") || "clinical symptoms"}.`,
      recommendation: "Review vital signs, consider targeted labs, and provide physician evaluation.",
    },
    extractedVitals: {
      symptoms: symptoms.length ? symptoms : ["Unspecified Symptom"],
      medicationsMentioned: meds,
    },
    audioEngine: "Indic Vernacular Heuristic Fallback",
    latencyMs: 1,
  };
}

function buildScribeResultFromJson(
  rawText: string,
  parsed: Partial<IndicScribeResult>,
  audioEngine: string,
  startTime: number,
  transcriptionModel?: string,
): IndicScribeResult {
  return {
    rawTranscript: rawText,
    detectedLanguage: parsed.detectedLanguage || "Indic Multilingual",
    englishMedicalTranslation: parsed.englishMedicalTranslation || rawText,
    soapNotes: parsed.soapNotes || {
      subjective: rawText,
      objective: "Vitals recorded in EHR",
      assessment: "Clinical evaluation in progress",
      plan: "Physician follow-up",
    },
    sbarSummary: parsed.sbarSummary || {
      situation: "Outpatient clinical consultation",
      background: "Ambulatory OPD encounter",
      assessment: "Evaluated by AI Clinical Scribe",
      recommendation: "Review with attending physician",
    },
    extractedVitals: {
      bloodPressure: parsed.extractedVitals?.bloodPressure,
      heartRate: parsed.extractedVitals?.heartRate,
      temperature: parsed.extractedVitals?.temperature,
      symptoms: Array.isArray(parsed.extractedVitals?.symptoms) ? parsed.extractedVitals.symptoms : [],
      medicationsMentioned: Array.isArray(parsed.extractedVitals?.medicationsMentioned)
        ? parsed.extractedVitals.medicationsMentioned
        : [],
    },
    audioEngine,
    ...(transcriptionModel ? { transcriptionModel } : {}),
    latencyMs: Date.now() - startTime,
  };
}

/**
 * Structures Indic vernacular doctor-patient conversations into formal English translation,
 * SOAP notes, SBAR summary, and extracted vitals/medications.
 *
 * Primary: AWS Bedrock Mumbai `mistral.mistral-large-3-675b-instruct` (675B multilingual).
 * Backup: NVIDIA NIM `$0` `nvidia/nemotron-3.5-lightning-30b-a3b`.
 */
export async function transcribeAndScribeAmbientOpd(params: {
  rawTranscript: string;
  sourceLanguageHint?: string;
  patientContext?: string;
  transcriptionModel?: string;
  signal?: AbortSignal;
}): Promise<IndicScribeResult> {
  const startTime = Date.now();
  const rawText = params.rawTranscript.trim();

  if (!rawText) {
    return generateHeuristicScribe("No speech or audio transcript provided.");
  }

  const queryPayload = {
    conversationText: rawText,
    languageHint:
      params.sourceLanguageHint ||
      "Auto-detect Indic Vernacular (Hindi / Marathi / Tamil / Telugu / Hinglish)",
    patientBackground: params.patientContext || "Outpatient general medical consultation",
  };
  const userContent = `Analyze and scribe the following outpatient doctor-patient dialogue:\n\n${JSON.stringify(queryPayload, null, 2)}`;

  // 1. Primary: AWS Bedrock Mumbai `mistral.mistral-large-3-675b-instruct` (best Indic multilingual accuracy)
  try {
    const bedrockRes = await converseBedrock({
      modelId: BEDROCK_MODELS.MISTRAL_LARGE_3,
      region: "ap-south-1",
      systemPrompt: INDIC_SCRIBE_SYSTEM_PROMPT,
      messages: [{ role: "user", content: [{ text: userContent }] }],
      inferenceConfig: {
        maxTokens: 1500,
        temperature: 0.1,
      },
    });
    const parsed = safeJsonParse<Partial<IndicScribeResult>>(bedrockRes.text, {});
    if (parsed.soapNotes || parsed.sbarSummary || parsed.englishMedicalTranslation) {
      return buildScribeResultFromJson(
        rawText,
        parsed,
        "Mistral Large 3 675B (Mumbai) Indic Clinical Scribe",
        startTime,
        params.transcriptionModel,
      );
    }
  } catch (bedrockErr: any) {
    // Gracefully fall through to NVIDIA NIM ($0)
    console.warn("[IndicAmbientScribe] Mumbai Mistral unavailable, falling back to NVIDIA NIM:", bedrockErr?.message);
  }

  // 2. Fallback: NVIDIA NIM ($0 Inception) `nvidia/nemotron-3.5-lightning-30b-a3b`
  try {
    const nimResponse = await converseNim({
      model: NVIDIA_MODELS.NEMOTRON_LIGHTNING,
      messages: [
        { role: "system", content: INDIC_SCRIBE_SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
      temperature: 0.1,
      max_tokens: 1500,
      response_format: { type: "json_object" },
      signal: params.signal,
    });

    const parsed = safeJsonParse<Partial<IndicScribeResult>>(nimResponse.text, {});
    return buildScribeResultFromJson(
      rawText,
      parsed,
      "NVIDIA Nemotron Indic Vernacular Scribe",
      startTime,
      params.transcriptionModel,
    );
  } catch (err: any) {
    console.warn("[IndicAmbientScribe] NIM call failed, falling back to heuristic scribe:", err?.message);
    const fallback = generateHeuristicScribe(rawText);
    return {
      ...fallback,
      ...(params.transcriptionModel ? { transcriptionModel: params.transcriptionModel } : {}),
      latencyMs: Date.now() - startTime,
    };
  }
}

/**
 * Full end-to-end audio-to-SOAP/SBAR pipeline:
 * Audio recording -> Vertex `gemini-3.5-transcribe` -> Mumbai `mistral-large-3-675b` / NIM Scribe.
 */
export async function transcribeAudioAndScribeOpd(params: {
  audioBase64: string;
  mimeType: string;
  sourceLanguageHint?: string;
  patientContext?: string;
  signal?: AbortSignal;
}): Promise<IndicScribeResult> {
  const transcribed = await transcribeIndicAudio({
    audioBase64: params.audioBase64,
    mimeType: params.mimeType,
    languageHint: params.sourceLanguageHint,
    signal: params.signal,
  });

  return transcribeAndScribeAmbientOpd({
    rawTranscript: transcribed.transcript,
    sourceLanguageHint: params.sourceLanguageHint,
    patientContext: params.patientContext,
    transcriptionModel: transcribed.modelUsed,
    signal: params.signal,
  });
}

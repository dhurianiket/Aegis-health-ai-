/**
 * Client SDK for Google HAI-DEF Scale-to-Zero Cloud Run L4 GPU Services:
 * - `MedGemma 2 26B-A4B` (`POST /api/ai/medgemma`): deep clinical audit & medical imaging synthesis
 * - `TxGemma 9B Chat` (`POST /api/ai/txgemma`): pharmacology, ADME, CYP450 & drug-lab safety
 * - `MedSigLIP-448` (`POST /api/ai/med-image-triage`): zero-shot scan triage & longitudinal delta
 * - `HeAR` (`POST /api/ai/respiratory-screen`): 10s cough/breath acoustic respiratory wellness
 *
 * Automatically checks session-cached Edge `/api/health` readiness (`medgemmaConfigured`,
 * `txgemmaConfigured`, `medEncodersConfigured`) so callers never waste requests when GPU services
 * are disabled, and falls back seamlessly to Vertex / AWS Mumbai Bedrock when needed.
 */

import { getAuthToken } from "../../lib/authTokenProvider";
import { getEdgeApiBaseUrl } from "../../lib/geminiClient";

export interface HaiDefReadiness {
  medgemmaConfigured: boolean;
  txgemmaConfigured: boolean;
  medEncodersConfigured: boolean;
  checkedAt: number;
}

export interface TxGemmaDeterministicFlag {
  id: string;
  severity: "high" | "moderate" | "info";
  title: string;
  mechanism: string;
  clinician_question: string;
}

export interface TxGemmaPharmacologyResponse {
  model: string;
  quant?: string;
  mode: "interaction_review" | "drug_lab_safety" | "adme_profile" | string;
  text: string;
  deterministic_flags?: TxGemmaDeterministicFlag[];
  phiRedactionsApplied?: number;
  latency_ms?: number;
  disclaimer?: string;
}

export interface MedGemmaAuditResponse {
  model: string;
  mode: string;
  text: string;
  deterministic_calculators?: Record<string, { value: number; unit: string }>;
  phiRedactionsApplied?: number;
  latency_ms?: number;
  disclaimer?: string;
}

export interface MedSigLipTriageResponse {
  model: string;
  modality: string;
  findings: Array<{ label: string; score: number }>;
  longitudinal_similarity?: number | null;
  latency_ms?: number;
  disclaimer?: string;
}

export interface HearRespiratoryResponse {
  model: string;
  windows_analyzed: number;
  embedding_dim: number;
  embedding_l2_norm: number;
  signal_quality: "good" | "low_volume" | string;
  aqi_advisory?: string | null;
  latency_ms?: number;
  disclaimer?: string;
}

let cachedHaiDefReadiness: HaiDefReadiness | null = null;
let haiDefFetchForTests: typeof fetch | null = null;

export function __setHaiDefFetchForTests(fetchImpl: typeof fetch | null): void {
  haiDefFetchForTests = fetchImpl;
  cachedHaiDefReadiness = null;
}

export async function getHaiDefReadiness(force = false): Promise<HaiDefReadiness> {
  if (!force && cachedHaiDefReadiness && Date.now() - cachedHaiDefReadiness.checkedAt < 5 * 60 * 1000) {
    return cachedHaiDefReadiness;
  }
  const fetchImpl = haiDefFetchForTests || fetch;
  try {
    const res = await fetchImpl(`${getEdgeApiBaseUrl()}/api/health`, { method: "GET" });
    if (res.ok) {
      const json = (await res.json()) as Record<string, unknown>;
      cachedHaiDefReadiness = {
        medgemmaConfigured: json.medgemmaConfigured === true,
        txgemmaConfigured: json.txgemmaConfigured === true,
        medEncodersConfigured: json.medEncodersConfigured === true,
        checkedAt: Date.now(),
      };
      return cachedHaiDefReadiness;
    }
  } catch {
    // Fail closed for optional GPU services
  }
  return {
    medgemmaConfigured: false,
    txgemmaConfigured: false,
    medEncodersConfigured: false,
    checkedAt: Date.now(),
  };
}

async function postHaiDefRoute<T>(path: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const fetchImpl = haiDefFetchForTests || fetch;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (!haiDefFetchForTests) {
    const token = await getAuthToken();
    if (!token) {
      throw new Error("Sign in to invoke Aegis HAI-DEF clinical services.");
    }
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetchImpl(`${getEdgeApiBaseUrl()}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`HAI-DEF endpoint ${path} failed (HTTP ${res.status}): ${errText.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

export async function invokeMedGemmaAudit(params: {
  mode?: "clinical_audit" | "imaging_triage" | "chat";
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  imageBase64?: string;
  imageMimeType?: string;
  calculatorInputs?: Record<string, unknown>;
  signal?: AbortSignal;
}): Promise<MedGemmaAuditResponse> {
  return postHaiDefRoute<MedGemmaAuditResponse>(
    "/api/ai/medgemma",
    {
      mode: params.mode || "clinical_audit",
      messages: params.messages,
      ...(params.imageBase64 ? { imageBase64: params.imageBase64 } : {}),
      ...(params.imageMimeType ? { imageMimeType: params.imageMimeType } : {}),
      ...(params.calculatorInputs ? { calculatorInputs: params.calculatorInputs } : {}),
    },
    params.signal,
  );
}

export async function triageMedicalImageWithMedSigLip(params: {
  imageBase64: string;
  baselineImageBase64?: string;
  modality?: "chest_xray" | "dermatology" | "ecg_strip" | "general";
  candidateLabels?: string[];
  signal?: AbortSignal;
}): Promise<MedSigLipTriageResponse> {
  return postHaiDefRoute<MedSigLipTriageResponse>(
    "/api/ai/med-image-triage",
    {
      imageBase64: params.imageBase64,
      ...(params.baselineImageBase64 ? { baselineImageBase64: params.baselineImageBase64 } : {}),
      modality: params.modality || "chest_xray",
      ...(params.candidateLabels ? { candidateLabels: params.candidateLabels } : {}),
    },
    params.signal,
  );
}

export async function invokeTxGemmaPharmacology(params: {
  mode?: "interaction_review" | "drug_lab_safety" | "adme_profile";
  medications: Array<{ name: string; dose?: string; frequency?: string }>;
  labs?: Array<{ name: string; value: number | string; unit?: string; status?: string }>;
  question?: string;
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
}): Promise<TxGemmaPharmacologyResponse> {
  return postHaiDefRoute<TxGemmaPharmacologyResponse>(
    "/api/ai/txgemma",
    {
      mode: params.mode || "interaction_review",
      medications: params.medications,
      ...(params.labs && params.labs.length > 0 ? { labs: params.labs } : {}),
      ...(params.question && params.question.trim() ? { question: params.question.trim() } : {}),
      ...(params.maxTokens !== undefined ? { maxTokens: params.maxTokens } : {}),
      ...(params.temperature !== undefined ? { temperature: params.temperature } : {}),
    },
    params.signal,
  );
}

export async function screenRespiratoryAudioWithHeAR(params: {
  audioBase64: string;
  mimeType?: string;
  aqiIndex?: number;
  signal?: AbortSignal;
}): Promise<HearRespiratoryResponse> {
  return postHaiDefRoute<HearRespiratoryResponse>(
    "/api/ai/respiratory-screen",
    {
      audioBase64: params.audioBase64,
      mimeType: params.mimeType || "audio/wav",
      ...(params.aqiIndex !== undefined ? { aqiIndex: params.aqiIndex } : {}),
    },
    params.signal,
  );
}

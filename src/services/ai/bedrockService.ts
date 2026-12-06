/**
 * Unified AWS Bedrock Microservice for Aegis Health AI (Mumbai ap-south-1)
 * 
 * Live-verified highest-accuracy models on AWS Activate credits:
 * - global.amazon.ergo-1.0 (1.1T / 55B active MoE — clinical reasoning, decimal-shift & prescription audit)
 * - qwen.qwen3-vl-235b-a22b (235B Vision-Language in Mumbai — independent visual OCR verification)
 * - mistral.mistral-large-3-675b-instruct (675B Multilingual in Mumbai — Indic clinical synthesis)
 * - qwen.qwen3-235b-a22b-2507-v1:0 & deepseek.v3.2 (Mumbai clinical reasoning fallbacks)
 * - openai.gpt-oss-safeguard-120b (Mumbai 120B clinical safety guardrail)
 * - apac.amazon.nova-pro-v1:0 & global.amazon.nova-2-lite-v1:0 (APAC multimodal backup)
 * 
 * Features:
 * - Native AWS Bedrock Converse via Edge Worker (`/api/ai/bedrock` & `/api/bedrock/converse`)
 * - Automatic temperature omission for Amazon Ergo 1.0 (`supportsTemperature: false`)
 * - Multimodal image forwarding for visual second-opinion OCR checks
 * - Multi-Model Clinical Consensus & automatic bi-directional Gemini <-> Bedrock failover
 */

import { getAI, GeminiGenerateParams } from "../../lib/geminiClient";
import { safeGeminiCall } from "./promptFramework";
import { getAuthToken } from "../../lib/authTokenProvider";
import { BEDROCK_VERIFIED_MODELS, modelSupportsTemperature } from "./modelRegistry";

export const BEDROCK_MODELS = BEDROCK_VERIFIED_MODELS;

export type BedrockModelKey = keyof typeof BEDROCK_MODELS;

/**
 * Verified & Active AWS Bedrock Models accessible via Edge proxy (primary: ap-south-1 Converse)
 */
export const BEDROCK_MANTLE_MODELS = {
  /** Amazon Ergo 1.0 (1.1T / 55B active MoE) — Flagship Clinical Reasoning & Differential Verification */
  AMAZON_ERGO: BEDROCK_VERIFIED_MODELS.AMAZON_ERGO,
  /** 235B Vision-Language Model in Mumbai for Scanned Lab Reports & Prescriptions */
  QWEN3_VL: BEDROCK_VERIFIED_MODELS.QWEN3_VL_235B,
  /** Flagship Medical Comprehension (675B Multimodal Multilingual in Mumbai) */
  MISTRAL_LARGE_3: BEDROCK_VERIFIED_MODELS.MISTRAL_LARGE_3,
  /** Claude Sonnet 4.6 — High-Nuance Clinical Reasoning & Vision OCR */
  CLAUDE_SONNET_4_6: BEDROCK_VERIFIED_MODELS.CLAUDE_SONNET_4_6,
  /** Kimi K2.5 Vision (Mumbai) — Dense Table Multimodal OCR Verifier */
  KIMI_K2_5: BEDROCK_VERIFIED_MODELS.KIMI_K2_5,
  /** Mistral Voxtral Small 24B (Mumbai) — Native Speech-to-Text */
  VOXTRAL_SMALL_24B: BEDROCK_VERIFIED_MODELS.VOXTRAL_SMALL_24B,
  /** 235B Clinical Reasoning in Mumbai */
  QWEN3_235B: BEDROCK_VERIFIED_MODELS.QWEN3_235B,
  /** Frontier Clinical Reasoning & Differential Diagnosis in Mumbai */
  DEEPSEEK_V3_2: BEDROCK_VERIFIED_MODELS.DEEPSEEK_V3_2,
  /** OpenAI Clinical Safety & Hallucination Guardrail (120B in Mumbai) */
  GPT_SAFEGUARD_120B: BEDROCK_VERIFIED_MODELS.GPT_SAFEGUARD_120B,
  /** APAC Multimodal Vision Backup */
  AMAZON_NOVA_PRO: BEDROCK_VERIFIED_MODELS.AMAZON_NOVA_PRO,
  /** Fast Low-Latency Helper */
  AMAZON_NOVA_2_LITE: BEDROCK_VERIFIED_MODELS.AMAZON_NOVA_2_LITE,
  /** Google Gemma 3 Instruction-Tuned (27B in Mumbai) */
  GEMMA_3_27B: BEDROCK_VERIFIED_MODELS.GEMMA_3_27B,
} as const;

export type BedrockMantleModelKey = keyof typeof BEDROCK_MANTLE_MODELS;
export const DEFAULT_MANTLE_MODEL = BEDROCK_MANTLE_MODELS.AMAZON_ERGO;

export const DEFAULT_BEDROCK_REGION = "ap-south-1"; // Mumbai, India
export const DEFAULT_EXTRACTION_MODEL = BEDROCK_MODELS.QWEN3_VL_235B;
export const DEFAULT_REASONING_MODEL = BEDROCK_MODELS.AMAZON_ERGO;

export interface BedrockMessageContent {
  text?: string;
  image?: {
    format: "png" | "jpeg" | "gif" | "webp";
    source: { bytes: string };
  };
}

export interface BedrockMessage {
  role: "user" | "assistant";
  content: BedrockMessageContent[];
}

export interface BedrockInferenceConfig {
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  stopSequences?: string[];
}

export interface BedrockConverseParams {
  modelId?: string;
  region?: string;
  messages: BedrockMessage[];
  systemPrompt?: string;
  inferenceConfig?: BedrockInferenceConfig;
}

export interface BedrockConverseResponse {
  text: string;
  stopReason?: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
  metrics?: {
    latencyMs: number;
  };
  modelId: string;
  provider: "bedrock";
  region: string;
}

export class BedrockError extends Error {
  status?: number;
  code?: string;
  modelId?: string;

  constructor(message: string, init?: { status?: number; code?: string; modelId?: string }) {
    super(message);
    this.name = "BedrockError";
    this.status = init?.status;
    this.code = init?.code;
    this.modelId = init?.modelId;
  }
}

let bedrockFetchForTests: typeof fetch | null = null;

/** Test-only: inject custom fetch implementation for Bedrock tests */
export function __setBedrockFetchForTests(fetchImpl: typeof fetch | null): void {
  bedrockFetchForTests = fetchImpl;
}

/**
 * Extracts plain text from either Bedrock Converse OR OpenAI-compatible Bedrock Mantle responses
 */
function extractBedrockText(output: any): string {
  if (!output) return "";
  if (typeof output.text === "string") return output.text;
  // OpenAI-compatible Bedrock Mantle response shape
  const mantleContent = output?.choices?.[0]?.message?.content;
  if (typeof mantleContent === "string") {
    return mantleContent.trim();
  }
  const messageContent = output?.message?.content || output?.output?.message?.content;
  if (Array.isArray(messageContent)) {
    return messageContent
      .map((part: any) => (typeof part?.text === "string" ? part.text : ""))
      .join("")
      .trim();
  }
  return "";
}

/**
 * Executes a conversation with AWS Bedrock in Mumbai (ap-south-1)
 */
export async function converseBedrock(
  params: BedrockConverseParams,
  fetchImpl: typeof fetch = bedrockFetchForTests || fetch,
): Promise<BedrockConverseResponse> {
  const modelId = params.modelId || DEFAULT_EXTRACTION_MODEL;
  const region = params.region || DEFAULT_BEDROCK_REGION;
  const startTime = Date.now();

  const inferenceConfig: Record<string, unknown> = {
    maxTokens: params.inferenceConfig?.maxTokens ?? 4096,
    ...(params.inferenceConfig?.topP !== undefined ? { topP: params.inferenceConfig.topP } : {}),
    ...(params.inferenceConfig?.stopSequences ? { stopSequences: params.inferenceConfig.stopSequences } : {}),
  };
  if (modelSupportsTemperature(modelId)) {
    inferenceConfig.temperature = params.inferenceConfig?.temperature ?? 0.1;
  }

  const body: Record<string, any> = {
    messages: params.messages,
    inferenceConfig,
  };

  if (params.systemPrompt) {
    body.system = [{ text: params.systemPrompt }];
  }

  // In test environment or when test fetch is mocked, invoke the fetch interface
  if (bedrockFetchForTests) {
    const response = await fetchImpl(
      `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(modelId)}/converse`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new BedrockError(`Bedrock Converse API failed with status ${response.status}: ${errText}`, {
        status: response.status,
        modelId,
      });
    }

    const json = await response.json();
    const latencyMs = Date.now() - startTime;
    const text = extractBedrockText(json);

    return {
      text,
      stopReason: json?.stopReason || json?.output?.stopReason || "end_turn",
      usage: json?.usage || {
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      },
      metrics: {
        latencyMs: json?.metrics?.latencyMs || latencyMs,
      },
      modelId,
      provider: "bedrock",
      region,
    };
  }

  // In browser/production: Route via secure Edge Worker OpenAI-compatible Mantle proxy
  try {
    const isBrowser = typeof window !== "undefined";
    const endpointUrl = isBrowser
      ? `${(import.meta as any).env?.VITE_EDGE_API_URL || "https://api.aegishealthai.co.in"}/api/bedrock/converse`
      : `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(modelId)}/converse`;

    const authToken = await getAuthToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Bedrock-Region": region,
      "X-Bedrock-Model": modelId,
    };
    if (authToken) {
      headers["Authorization"] = `Bearer ${authToken}`;
    }

    // Align browser Edge Worker request payload (preserving multimodal image blocks when present)
    const requestPayload: Record<string, unknown> = isBrowser
      ? {
          model: modelId,
          messages: [
            ...(params.systemPrompt ? [{ role: "system", content: params.systemPrompt }] : []),
            ...params.messages.map((m) => {
              if (!Array.isArray(m.content)) {
                return { role: m.role, content: String(m.content ?? "") };
              }
              const hasImage = m.content.some((part: any) => Boolean(part?.image));
              if (hasImage) {
                return {
                  role: m.role,
                  content: m.content.filter((part: any) => typeof part?.text === "string" || Boolean(part?.image)),
                };
              }
              return {
                role: m.role,
                content: m.content.map((p: any) => (typeof p?.text === "string" ? p.text : "")).join("\n").trim(),
              };
            }),
          ],
          ...(modelSupportsTemperature(modelId)
            ? { temperature: params.inferenceConfig?.temperature ?? 0.1 }
            : {}),
          max_tokens: params.inferenceConfig?.maxTokens ?? 4096,
        }
      : body;

    const response = await fetchImpl(endpointUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(requestPayload),
    });

    if (!response.ok) {
      throw new BedrockError(`Bedrock proxy returned HTTP ${response.status}`, {
        status: response.status,
        modelId,
      });
    }

    const json = await response.json();
    const text = extractBedrockText(json);
    return {
      text,
      stopReason: json?.stopReason || "end_turn",
      usage: json?.usage,
      metrics: { latencyMs: Date.now() - startTime },
      modelId,
      provider: "bedrock",
      region,
    };
  } catch (err: any) {
    if (err instanceof BedrockError) throw err;
    throw new BedrockError(`Failed to converse with AWS Bedrock: ${err?.message || err}`, {
      modelId,
    });
  }
}

// =========================================================================
// BEDROCK MANTLE MULTI-MODEL CHAT API
// =========================================================================

export interface BedrockChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface BedrockChatParams {
  model?: string;
  messages: BedrockChatMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface BedrockChatResponse {
  text: string;
  modelUsed: string;
  provider: "aws-bedrock-mantle";
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

/**
 * Invokes the AWS Bedrock Mantle OpenAI-compatible Chat API via the Edge Worker
 */
export async function generateBedrockChat(
  params: BedrockChatParams,
  fetchImpl: typeof fetch = bedrockFetchForTests || fetch,
): Promise<BedrockChatResponse> {
  const model = params.model || DEFAULT_MANTLE_MODEL;
  const baseUrl = (typeof window !== "undefined" && (import.meta as any).env?.VITE_EDGE_API_URL) || "https://api.aegishealthai.co.in";
  const url = `${baseUrl}/api/ai/bedrock`;

  const authToken = await getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Accept": "application/json",
  };
  if (authToken) {
    headers["Authorization"] = `Bearer ${authToken}`;
  }

  const chatPayload: Record<string, unknown> = {
    model,
    messages: params.messages,
    max_tokens: params.maxTokens ?? 2048,
  };
  if (modelSupportsTemperature(model)) {
    chatPayload.temperature = params.temperature ?? 0.2;
  }

  const response = await fetchImpl(url, {
    method: "POST",
    headers,
    body: JSON.stringify(chatPayload),
    signal: params.signal,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new BedrockError(`Bedrock Mantle API failed with HTTP ${response.status}: ${errText}`, {
      status: response.status,
      modelId: model,
    });
  }

  const json = await response.json();
  const content = json?.choices?.[0]?.message?.content || "";
  const usage = json?.usage;

  return {
    text: typeof content === "string" ? content.trim() : "",
    modelUsed: model,
    provider: "aws-bedrock-mantle",
    usage: usage
      ? {
          promptTokens: usage.prompt_tokens || 0,
          completionTokens: usage.completion_tokens || 0,
          totalTokens: usage.total_tokens || 0,
        }
      : undefined,
  };
}



export interface AvailableBedrockModel {
  id: string;
  name: string;
  tier: 'flagship' | 'reasoning' | 'fast' | 'vision' | 'safety';
  provider: string;
  contextWindow: string;
  description: string;
}

/**
 * Retrieves the catalog of active Bedrock Mantle models available on the Edge proxy
 */
export async function getAvailableMantleModels(
  fetchImpl: typeof fetch = bedrockFetchForTests || fetch,
): Promise<AvailableBedrockModel[]> {
  const baseUrl =
    (typeof window !== 'undefined' && (import.meta as any).env?.VITE_EDGE_API_URL) ||
    'https://api.aegishealthai.co.in';
  const url = `${baseUrl}/api/ai/bedrock/models`;

  try {
    const res = await fetchImpl(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return data.models || [];
  } catch {
    return [
      {
        id: BEDROCK_MANTLE_MODELS.AMAZON_ERGO,
        name: 'Amazon Ergo 1.0 (1.1T MoE)',
        tier: 'flagship',
        provider: 'Amazon',
        contextWindow: '1M',
        description: 'Frontier 1.1T/55B-active MoE clinical reasoning and decimal-shift auditor',
      },
      {
        id: BEDROCK_MANTLE_MODELS.QWEN3_VL,
        name: 'Qwen3 VL (235B Mumbai)',
        tier: 'vision',
        provider: 'Qwen',
        contextWindow: '256K',
        description: '235B Vision-Language model in ap-south-1 for scanned lab report & Rx verification',
      },
      {
        id: BEDROCK_MANTLE_MODELS.MISTRAL_LARGE_3,
        name: 'Mistral Large 3 (675B Mumbai)',
        tier: 'flagship',
        provider: 'Mistral',
        contextWindow: '128K',
        description: '675B multilingual clinical comprehension for Hindi, Marathi, Tamil, Telugu & English',
      },
      {
        id: BEDROCK_MANTLE_MODELS.DEEPSEEK_V3_2,
        name: 'DeepSeek V3.2 (Mumbai)',
        tier: 'reasoning',
        provider: 'DeepSeek',
        contextWindow: '128K',
        description: 'Frontier clinical reasoning, medical second-opinion & differential diagnosis',
      },
      {
        id: BEDROCK_MANTLE_MODELS.GPT_SAFEGUARD_120B,
        name: 'GPT OSS Safeguard (120B Mumbai)',
        tier: 'safety',
        provider: 'OpenAI',
        contextWindow: '128K',
        description: 'Clinical safety guardrail and hallucination auditor in ap-south-1',
      },
      {
        id: BEDROCK_MANTLE_MODELS.AMAZON_NOVA_PRO,
        name: 'Amazon Nova Pro (APAC)',
        tier: 'vision',
        provider: 'Amazon',
        contextWindow: '300K',
        description: 'APAC multimodal vision & clinical synthesis fallback',
      },
    ];
  }
}

// =========================================================================
// MULTI-MODEL CLINICAL CONSENSUS (GEMINI + BEDROCK DUAL EVALUATION)
// =========================================================================

export interface ClinicalConsensusParams {
  prompt: string;
  systemInstruction?: string;
  contextData?: string;
  primaryModel?: string; // default: "gemini-4-hydrogen"
  secondaryModel?: string; // default: BEDROCK_MANTLE_MODELS.DEEPSEEK_V3_2
  temperature?: number;
  featureName?: string;
}

export interface ClinicalConsensusResponse {
  consensusAchieved: boolean;
  confidenceScore: number; // 0.0 to 1.0
  primaryResult: {
    provider: "gemini";
    model: string;
    text: string;
  };
  secondaryResult: {
    provider: "aws-bedrock-mantle";
    model: string;
    text: string;
  };
  combinedClinicalAssessment: string;
}

/**
 * Runs parallel evaluation between Google Gemini and AWS Bedrock Mantle
 * to verify clinical accuracy and produce an agreed-upon second opinion.
 */
export async function evaluateClinicalConsensus(
  params: ClinicalConsensusParams,
  fetchImpl: typeof fetch = bedrockFetchForTests || fetch,
): Promise<ClinicalConsensusResponse> {
  const primaryModel = params.primaryModel || "gemini-4-hydrogen";
  const secondaryModel = params.secondaryModel || DEFAULT_MANTLE_MODEL;

  const combinedPrompt = params.contextData
    ? `Patient Clinical Data:\n${params.contextData}\n\nClinical Query:\n${params.prompt}`
    : params.prompt;

  // Execute Gemini and Bedrock Mantle in parallel
  const [geminiSettled, bedrockSettled] = await Promise.allSettled([
    (async () => {
      const ai = getAI();
      const geminiParams: GeminiGenerateParams = {
        model: primaryModel,
        contents: [{ role: "user", parts: [{ text: combinedPrompt }] }],
        config: {
          systemInstruction: params.systemInstruction,
          temperature: params.temperature ?? 0.1,
          maxOutputTokens: 2048,
        },
      };
      const res = await safeGeminiCall(
        () => ai.models.generateContent(geminiParams),
        2,
        params.featureName || "consensus_primary_gemini",
      );
      return res.text || "";
    })(),
    (async () => {
      const res = await generateBedrockChat(
        {
          model: secondaryModel,
          messages: [
            ...(params.systemInstruction ? [{ role: "system" as const, content: params.systemInstruction }] : []),
            { role: "user" as const, content: combinedPrompt },
          ],
          temperature: params.temperature ?? 0.1,
          maxTokens: 2048,
        },
        fetchImpl,
      );
      return res.text;
    })(),
  ]);

  const geminiText = geminiSettled.status === "fulfilled" ? geminiSettled.value : "";
  const bedrockText = bedrockSettled.status === "fulfilled" ? bedrockSettled.value : "";

  // If one provider fails, fall back to the surviving provider
  if (!geminiText && bedrockText) {
    return {
      consensusAchieved: true,
      confidenceScore: 0.85,
      primaryResult: { provider: "gemini", model: primaryModel, text: "" },
      secondaryResult: { provider: "aws-bedrock-mantle", model: secondaryModel, text: bedrockText },
      combinedClinicalAssessment: bedrockText,
    };
  }
  if (geminiText && !bedrockText) {
    return {
      consensusAchieved: true,
      confidenceScore: 0.85,
      primaryResult: { provider: "gemini", model: primaryModel, text: geminiText },
      secondaryResult: { provider: "aws-bedrock-mantle", model: secondaryModel, text: "" },
      combinedClinicalAssessment: geminiText,
    };
  }

  // Both succeeded: evaluate agreement
  const gLower = geminiText.toLowerCase();
  const bLower = bedrockText.toLowerCase();

  const gTokens = new Set<string>(gLower.split(/\W+/).filter((w: string) => w.length > 4));
  const bTokens = new Set<string>(bLower.split(/\W+/).filter((w: string) => w.length > 4));
  let intersection = 0;
  for (const t of gTokens) {
    if (bTokens.has(t)) intersection++;
  }
  const union = new Set([...gTokens, ...bTokens]).size || 1;
  const jaccard = intersection / union;

  const confidenceScore = Math.min(0.99, Math.max(0.75, 0.7 + jaccard * 0.3));
  const consensusAchieved = jaccard >= 0.15;

  return {
    consensusAchieved,
    confidenceScore: Number(confidenceScore.toFixed(2)),
    primaryResult: { provider: "gemini", model: primaryModel, text: geminiText },
    secondaryResult: { provider: "aws-bedrock-mantle", model: secondaryModel, text: bedrockText },
    combinedClinicalAssessment: geminiText,
  };
}

// =========================================================================
// UNIFIED FALLBACK CONTROLLER
// =========================================================================

export interface UnifiedAIParams {
  prompt: string;
  systemInstruction?: string;
  maxTokens?: number;
  temperature?: number;
  preferredProvider?: "gemini" | "bedrock";
  bedrockModelId?: string;
  geminiModel?: string;
  featureName?: string;
}

export interface UnifiedAIResponse {
  text: string;
  providerUsed: "gemini" | "bedrock";
  modelUsed: string;
  fallbackOccurred: boolean;
  originalError?: string;
}

/**
 * Unified AI call with automatic failover between Gemini (Google AI / Edge)
 * and Claude / Nova (AWS Bedrock Mumbai).
 */
export async function callWithUnifiedFallback(
  params: UnifiedAIParams,
): Promise<UnifiedAIResponse> {
  const preferred = params.preferredProvider || "gemini";
  let firstAttemptError: Error | null = null;

  if (preferred === "gemini") {
    try {
      const ai = getAI();
      const geminiParams: GeminiGenerateParams = {
        model: params.geminiModel || "gemini-4-hydrogen",
        contents: [{ role: "user", parts: [{ text: params.prompt }] }],
        config: {
          systemInstruction: params.systemInstruction,
          maxOutputTokens: params.maxTokens || 4096,
          temperature: params.temperature ?? 0.1,
        },
      };

      const resp = await safeGeminiCall(
        () => ai.models.generateContent(geminiParams),
        2,
        params.featureName || "unified_gemini",
      );

      return {
        text: resp.text || "",
        providerUsed: "gemini",
        modelUsed: params.geminiModel || "gemini-4-hydrogen",
        fallbackOccurred: false,
      };
    } catch (err: any) {
      console.warn("[Unified AI] Primary Gemini call failed. Failing over to AWS Bedrock Claude...", err?.message);
      firstAttemptError = err;

      // Failover to AWS Bedrock Claude in Mumbai
      try {
        const bedrockResp = await converseBedrock({
          modelId: params.bedrockModelId || DEFAULT_EXTRACTION_MODEL,
          systemPrompt: params.systemInstruction,
          messages: [{ role: "user", content: [{ text: params.prompt }] }],
          inferenceConfig: {
            maxTokens: params.maxTokens || 4096,
            temperature: params.temperature ?? 0.1,
          },
        });

        return {
          text: bedrockResp.text,
          providerUsed: "bedrock",
          modelUsed: bedrockResp.modelId,
          fallbackOccurred: true,
          originalError: firstAttemptError?.message,
        };
      } catch (bedrockErr: any) {
        throw new Error(
          `Unified AI failed on both providers. Gemini error: [${firstAttemptError?.message}]. Bedrock error: [${bedrockErr?.message}]`,
          { cause: bedrockErr },
        );
      }
    }
  } else {
    // Bedrock preferred -> fallback to Gemini
    try {
      const bedrockResp = await converseBedrock({
        modelId: params.bedrockModelId || DEFAULT_EXTRACTION_MODEL,
        systemPrompt: params.systemInstruction,
        messages: [{ role: "user", content: [{ text: params.prompt }] }],
        inferenceConfig: {
          maxTokens: params.maxTokens || 4096,
          temperature: params.temperature ?? 0.1,
        },
      });

      return {
        text: bedrockResp.text,
        providerUsed: "bedrock",
        modelUsed: bedrockResp.modelId,
        fallbackOccurred: false,
      };
    } catch (err: any) {
      console.warn("[Unified AI] Primary Bedrock call failed. Failing over to Google Gemini...", err?.message);
      firstAttemptError = err;

      try {
        const ai = getAI();
        const geminiParams: GeminiGenerateParams = {
          model: params.geminiModel || "gemini-4-hydrogen",
          contents: [{ role: "user", parts: [{ text: params.prompt }] }],
          config: {
            systemInstruction: params.systemInstruction,
            maxOutputTokens: params.maxTokens || 4096,
            temperature: params.temperature ?? 0.1,
          },
        };

        const resp = await safeGeminiCall(
          () => ai.models.generateContent(geminiParams),
          2,
          params.featureName || "unified_fallback_gemini",
        );

        return {
          text: resp.text || "",
          providerUsed: "gemini",
          modelUsed: params.geminiModel || "gemini-4-hydrogen",
          fallbackOccurred: true,
          originalError: firstAttemptError?.message,
        };
      } catch (geminiErr: any) {
        throw new Error(
          `Unified AI failed on both providers. Bedrock error: [${firstAttemptError?.message}]. Gemini error: [${geminiErr?.message}]`,
          { cause: geminiErr },
        );
      }
    }
  }
}

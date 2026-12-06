/**
 * Single Source of Truth: Verified Model Allowlists & Capabilities for aegishealthai-edge
 *
 * Every model ID here was live-verified against Aegis Health AI's production accounts
 * (GCP aegis-health-app-90697, AWS ap-south-1 Mumbai account 523271873017, NVIDIA NIM catalog).
 * Any model NOT present in these maps is rejected with HTTP 400 MODEL_NOT_ALLOWED
 * to eliminate unauthorized high-cost model abuse.
 */

export type ModelProvider = "vertex" | "nim" | "bedrock";
export type ModelTier = "flagship" | "reasoning" | "vision" | "safety" | "fast" | "audio";

export interface AllowedModelSpec {
  id: string;
  provider: ModelProvider;
  name: string;
  tier: ModelTier;
  maxTokens: number;
  supportsTemperature: boolean;
  supportsVision: boolean;
  region: string;
  contextWindow: string;
  description: string;
}

export const VERTEX_ALLOWED_MODELS: Readonly<Record<string, AllowedModelSpec>> = {
  "gemini-4-argon": {
    id: "gemini-4-argon",
    provider: "vertex",
    name: "Gemini 4 Argon",
    tier: "flagship",
    maxTokens: 65536,
    supportsTemperature: true,
    supportsVision: true,
    region: "global",
    contextWindow: "1M",
    description: "Highest-accuracy clinical reasoning, SBAR synthesis, and multi-page escalation",
  },
  "gemini-4-hydrogen": {
    id: "gemini-4-hydrogen",
    provider: "vertex",
    name: "Gemini 4 Hydrogen",
    tier: "flagship",
    maxTokens: 65536,
    supportsTemperature: true,
    supportsVision: true,
    region: "global",
    contextWindow: "1M",
    description: "High-accuracy multimodal lab extraction and real-time specialist chat",
  },
  "gemini-4-carbon": {
    id: "gemini-4-carbon",
    provider: "vertex",
    name: "Gemini 4 Carbon",
    tier: "flagship",
    maxTokens: 65536,
    supportsTemperature: true,
    supportsVision: true,
    region: "global",
    contextWindow: "1M",
    description: "Higher-tier reasoning (degrades cleanly to gemini-4-argon on 403)",
  },
  "gemini-4-neon": {
    id: "gemini-4-neon",
    provider: "vertex",
    name: "Gemini 4 Neon",
    tier: "flagship",
    maxTokens: 65536,
    supportsTemperature: true,
    supportsVision: true,
    region: "global",
    contextWindow: "1M",
    description: "Higher-tier reasoning (degrades cleanly to gemini-4-argon on 403)",
  },
  "gemini-3.8-flash": {
    id: "gemini-3.8-flash",
    provider: "vertex",
    name: "Gemini 3.8 Flash",
    tier: "fast",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: true,
    region: "global",
    contextWindow: "1M",
    description: "Fast multimodal assistant with low-latency thinking",
  },
  "gemini-3.5-flash-lite": {
    id: "gemini-3.5-flash-lite",
    provider: "vertex",
    name: "Gemini 3.5 Flash Lite",
    tier: "fast",
    maxTokens: 2048,
    supportsTemperature: true,
    supportsVision: true,
    region: "global",
    contextWindow: "1M",
    description: "Ultra-fast lightweight document classification and routing",
  },
  "gemini-3.5-transcribe": {
    id: "gemini-3.5-transcribe",
    provider: "vertex",
    name: "Gemini 3.5 Transcribe",
    tier: "audio",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: false,
    region: "global",
    contextWindow: "1M",
    description: "Multilingual clinical audio transcription for Indic OPD scribe",
  },
};

export const NIM_ALLOWED_MODELS: Readonly<Record<string, AllowedModelSpec>> = {
  "nvidia/nemotron-3.5-super-vl-120b-a12b": {
    id: "nvidia/nemotron-3.5-super-vl-120b-a12b",
    provider: "nim",
    name: "Nemotron 3.5 Super VL 120B",
    tier: "vision",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: true,
    region: "nvidia-nim",
    contextWindow: "128K",
    description: "120B multimodal vision-language verifier for scanned lab reports and prescriptions",
  },
  "nvidia/nemotron-3.5-lightning-30b-a3b": {
    id: "nvidia/nemotron-3.5-lightning-30b-a3b",
    provider: "nim",
    name: "Nemotron 3.5 Lightning 30B",
    tier: "reasoning",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: false,
    region: "nvidia-nim",
    contextWindow: "128K",
    description: "High-accuracy clinical reasoning, biomarker consensus, and safety auditing",
  },
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning": {
    id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
    provider: "nim",
    name: "Nemotron 3 Nano Omni 30B Reasoning",
    tier: "reasoning",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: true,
    region: "nvidia-nim",
    contextWindow: "128K",
    description: "Omni-modal clinical verification and chain-of-thought reasoning",
  },
  "nvidia/nemotron-3.5-bolt-e4b": {
    id: "nvidia/nemotron-3.5-bolt-e4b",
    provider: "nim",
    name: "Nemotron 3.5 Bolt E4B",
    tier: "fast",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: false,
    region: "nvidia-nim",
    contextWindow: "128K",
    description: "Sub-second clinical audit and structured JSON extraction",
  },
  "nvidia/nemotron-3.5-content-safety": {
    id: "nvidia/nemotron-3.5-content-safety",
    provider: "nim",
    name: "Nemotron 3.5 Content Safety",
    tier: "safety",
    maxTokens: 1024,
    supportsTemperature: true,
    supportsVision: false,
    region: "nvidia-nim",
    contextWindow: "32K",
    description: "Clinical safety and harmful-output classifier",
  },
  "nvidia/llama-3.1-nemotron-safety-guard-8b-v3": {
    id: "nvidia/llama-3.1-nemotron-safety-guard-8b-v3",
    provider: "nim",
    name: "Llama 3.1 Nemotron Safety Guard 8B v3",
    tier: "safety",
    maxTokens: 1024,
    supportsTemperature: true,
    supportsVision: false,
    region: "nvidia-nim",
    contextWindow: "32K",
    description: "Multilingual clinical safety and contraindication guardrail",
  },
  "nvidia/llama-3.1-nemoguard-8b-topic-control": {
    id: "nvidia/llama-3.1-nemoguard-8b-topic-control",
    provider: "nim",
    name: "NeMoGuard 8B Topic Control",
    tier: "safety",
    maxTokens: 1024,
    supportsTemperature: true,
    supportsVision: false,
    region: "nvidia-nim",
    contextWindow: "32K",
    description: "Enforces on-topic clinical information scope in Specialist Lounge",
  },
  "fastino/gliner2-pii": {
    id: "fastino/gliner2-pii",
    provider: "nim",
    name: "GLiNER2 PII Redactor",
    tier: "safety",
    maxTokens: 1024,
    supportsTemperature: true,
    supportsVision: false,
    region: "nvidia-nim",
    contextWindow: "16K",
    description: "Fast PII/PHI entity detection prior to external inference",
  },
  "nvidia/riva-translate-4b-instruct-v2": {
    id: "nvidia/riva-translate-4b-instruct-v2",
    provider: "nim",
    name: "Riva Translate 4B v2",
    tier: "fast",
    maxTokens: 2048,
    supportsTemperature: true,
    supportsVision: false,
    region: "nvidia-nim",
    contextWindow: "32K",
    description: "Indic clinical idiom and vernacular translation",
  },
};

export const BEDROCK_ALLOWED_MODELS: Readonly<Record<string, AllowedModelSpec>> = {
  "global.amazon.ergo-1.0": {
    id: "global.amazon.ergo-1.0",
    provider: "bedrock",
    name: "Amazon Ergo 1.0 (1.1T MoE)",
    tier: "flagship",
    maxTokens: 4096,
    supportsTemperature: false,
    supportsVision: false,
    region: "ap-south-1",
    contextWindow: "1M",
    description: "Amazon frontier 1.1T/55B-active MoE reasoning model for clinical verification and decimal-shift auditing",
  },
  "qwen.qwen3-vl-235b-a22b": {
    id: "qwen.qwen3-vl-235b-a22b",
    provider: "bedrock",
    name: "Qwen3 VL (235B Mumbai)",
    tier: "vision",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: true,
    region: "ap-south-1",
    contextWindow: "256K",
    description: "235B Vision-Language model in Mumbai for independent visual verification of scanned lab reports and prescriptions",
  },
  "mistral.mistral-large-3-675b-instruct": {
    id: "mistral.mistral-large-3-675b-instruct",
    provider: "bedrock",
    name: "Mistral Large 3 (675B Mumbai)",
    tier: "flagship",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: true,
    region: "ap-south-1",
    contextWindow: "128K",
    description: "675B multimodal multilingual clinical comprehension for Hindi, Marathi, Tamil, Telugu, and English",
  },
  "global.anthropic.claude-sonnet-4-6": {
    id: "global.anthropic.claude-sonnet-4-6",
    provider: "bedrock",
    name: "Claude Sonnet 4.6 (Bedrock)",
    tier: "flagship",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: true,
    region: "ap-south-1",
    contextWindow: "200K",
    description: "High-nuance clinical reasoning, South Asian guideline synthesis, and vision OCR verification",
  },
  "moonshotai.kimi-k2.5": {
    id: "moonshotai.kimi-k2.5",
    provider: "bedrock",
    name: "Kimi K2.5 Vision (Mumbai)",
    tier: "vision",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: true,
    region: "ap-south-1",
    contextWindow: "256K",
    description: "Multimodal vision-language OCR and dense Indian pathology table verifier in ap-south-1",
  },
  "mistral.voxtral-small-24b-2507": {
    id: "mistral.voxtral-small-24b-2507",
    provider: "bedrock",
    name: "Mistral Voxtral Small 24B (Mumbai Audio)",
    tier: "audio",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: false,
    region: "ap-south-1",
    contextWindow: "32K",
    description: "Native speech-to-text model in ap-south-1 for Indic/Hinglish ambient OPD audio transcription",
  },
  "qwen.qwen3-235b-a22b-2507-v1:0": {
    id: "qwen.qwen3-235b-a22b-2507-v1:0",
    provider: "bedrock",
    name: "Qwen3 235B (Mumbai)",
    tier: "reasoning",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: false,
    region: "ap-south-1",
    contextWindow: "256K",
    description: "235B Mumbai clinical reasoning model for differential and lab consensus",
  },
  "deepseek.v3.2": {
    id: "deepseek.v3.2",
    provider: "bedrock",
    name: "DeepSeek V3.2 (Mumbai)",
    tier: "reasoning",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: false,
    region: "ap-south-1",
    contextWindow: "128K",
    description: "High-accuracy clinical reasoning and biomarker cross-checking in ap-south-1",
  },
  "openai.gpt-oss-safeguard-120b": {
    id: "openai.gpt-oss-safeguard-120b",
    provider: "bedrock",
    name: "GPT OSS Safeguard (120B Mumbai)",
    tier: "safety",
    maxTokens: 2048,
    supportsTemperature: true,
    supportsVision: false,
    region: "ap-south-1",
    contextWindow: "128K",
    description: "120B clinical safety guardrail and hallucination auditor in ap-south-1",
  },
  "apac.amazon.nova-pro-v1:0": {
    id: "apac.amazon.nova-pro-v1:0",
    provider: "bedrock",
    name: "Amazon Nova Pro (APAC)",
    tier: "vision",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: true,
    region: "ap-south-1",
    contextWindow: "300K",
    description: "APAC multimodal vision and text fallback model",
  },
  "global.amazon.nova-2-lite-v1:0": {
    id: "global.amazon.nova-2-lite-v1:0",
    provider: "bedrock",
    name: "Amazon Nova 2 Lite",
    tier: "fast",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: true,
    region: "ap-south-1",
    contextWindow: "256K",
    description: "Fast low-latency clinical helper model on AWS Bedrock",
  },
  "google.gemma-3-27b-it": {
    id: "google.gemma-3-27b-it",
    provider: "bedrock",
    name: "Gemma 3 27B (Mumbai)",
    tier: "fast",
    maxTokens: 4096,
    supportsTemperature: true,
    supportsVision: true,
    region: "ap-south-1",
    contextWindow: "128K",
    description: "Open-weights 27B fallback hosted in ap-south-1",
  },
};

const BEDROCK_MODEL_ALIASES: Readonly<Record<string, string>> = {
  "qwen.qwen3-vl-235b-a22b-instruct": "qwen.qwen3-vl-235b-a22b",
  "amazon.ergo-1.0": "global.amazon.ergo-1.0",
};

export function getAllowedVertexModel(resolvedModelId: string): AllowedModelSpec | null {
  return VERTEX_ALLOWED_MODELS[resolvedModelId.trim()] ?? null;
}

export function getAllowedNimModel(requestedModelId: string): AllowedModelSpec | null {
  return NIM_ALLOWED_MODELS[requestedModelId.trim()] ?? null;
}

export function resolveAllowedBedrockModel(requestedModelId: string): AllowedModelSpec | null {
  const trimmed = requestedModelId.trim();
  const canonical = BEDROCK_MODEL_ALIASES[trimmed] ?? trimmed;
  return BEDROCK_ALLOWED_MODELS[canonical] ?? null;
}

export function listBedrockCatalogModels() {
  return Object.values(BEDROCK_ALLOWED_MODELS).map((m) => ({
    id: m.id,
    name: m.name,
    tier: m.tier,
    provider: m.id.startsWith("global.amazon.") || m.id.startsWith("apac.amazon.")
      ? "Amazon"
      : m.id.startsWith("global.anthropic.") || m.id.startsWith("anthropic.")
        ? "Anthropic"
        : m.id.startsWith("moonshotai.")
          ? "Moonshot"
          : m.id.startsWith("qwen.")
            ? "Qwen"
            : m.id.startsWith("mistral.")
              ? "Mistral"
              : m.id.startsWith("deepseek.")
                ? "DeepSeek"
                : m.id.startsWith("openai.")
                  ? "OpenAI"
                  : "Google",
    region: m.region,
    contextWindow: m.contextWindow,
    supportsVision: m.supportsVision,
    supportsTemperature: m.supportsTemperature,
    description: m.description,
  }));
}

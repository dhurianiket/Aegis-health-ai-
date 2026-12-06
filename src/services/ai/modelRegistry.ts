/**
 * Client-Side Verified Model Registry for Aegis Health AI
 *
 * Mirrors `workers/aegishealthai-edge/src/modelRegistry.ts` and is checked for exact
 * parity by `src/services/ai/__tests__/modelRegistry.test.ts`.
 * All model IDs listed here are live-verified against Aegis production accounts.
 */

export const VERTEX_VERIFIED_MODELS = {
  ARGON: "gemini-4-argon",
  HYDROGEN: "gemini-4-hydrogen",
  FLASH_3_8: "gemini-3.8-flash",
  FLASH_3_5_LITE: "gemini-3.5-flash-lite",
  TRANSCRIBE_3_5: "gemini-3.5-transcribe",
} as const;

export const BEDROCK_VERIFIED_MODELS = {
  /** Amazon Ergo 1.0 (1.1T / 55B active MoE) — Flagship Clinical Reasoning & Decimal-Shift Auditor */
  AMAZON_ERGO: "global.amazon.ergo-1.0",
  /** Qwen3 VL 235B (Mumbai ap-south-1) — Independent Visual OCR Verifier for Scanned Labs & Rx */
  QWEN3_VL_235B: "qwen.qwen3-vl-235b-a22b",
  /** Mistral Large 3 675B (Mumbai ap-south-1) — Multimodal Multilingual Indian Clinical Synthesis */
  MISTRAL_LARGE_3: "mistral.mistral-large-3-675b-instruct",
  /** Claude Sonnet 4.6 (Bedrock) — High-Nuance Clinical Reasoning & Vision OCR Verifier */
  CLAUDE_SONNET_4_6: "global.anthropic.claude-sonnet-4-6",
  /** Kimi K2.5 Vision (Mumbai ap-south-1) — Dense Indian Lab Table Multimodal OCR Verifier */
  KIMI_K2_5: "moonshotai.kimi-k2.5",
  /** Mistral Voxtral Small 24B (Mumbai ap-south-1) — Native Indic/Hinglish Audio Transcription */
  VOXTRAL_SMALL_24B: "mistral.voxtral-small-24b-2507",
  /** Qwen3 235B (Mumbai ap-south-1) — High-Accuracy Clinical Reasoning */
  QWEN3_235B: "qwen.qwen3-235b-a22b-2507-v1:0",
  /** DeepSeek V3.2 (Mumbai ap-south-1) — Clinical Reasoning & Consensus */
  DEEPSEEK_V3_2: "deepseek.v3.2",
  /** OpenAI GPT OSS Safeguard 120B (Mumbai ap-south-1) — Clinical Safety Guardrail */
  GPT_SAFEGUARD_120B: "openai.gpt-oss-safeguard-120b",
  /** Amazon Nova Pro (APAC) — Multimodal Vision Backup */
  AMAZON_NOVA_PRO: "apac.amazon.nova-pro-v1:0",
  /** Amazon Nova 2 Lite — Fast Helper */
  AMAZON_NOVA_2_LITE: "global.amazon.nova-2-lite-v1:0",
  /** Google Gemma 3 27B (Mumbai ap-south-1) */
  GEMMA_3_27B: "google.gemma-3-27b-it",
} as const;

export const NIM_VERIFIED_MODELS = {
  /** 120B Vision-Language verifier for scanned labs & prescriptions ($0 Inception) */
  NEMOTRON_SUPER_VL: "nvidia/nemotron-3.5-super-vl-120b-a12b",
  /** 30B Lightning reasoning model for clinical audits & SOAP structuring ($0 Inception) */
  NEMOTRON_LIGHTNING: "nvidia/nemotron-3.5-lightning-30b-a3b",
  /** 30B Omni-modal clinical reasoning ($0 Inception) */
  NEMOTRON_OMNI: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
  /** Sub-second fast clinical verification ($0 Inception) */
  NEMOTRON_BOLT: "nvidia/nemotron-3.5-bolt-e4b",
  /** Clinical content safety guardrail ($0 Inception) */
  NEMOTRON_CONTENT_SAFETY: "nvidia/nemotron-3.5-content-safety",
  /** Multilingual clinical safety & contraindication guard ($0 Inception) */
  NEMO_GUARD: "nvidia/llama-3.1-nemotron-safety-guard-8b-v3",
  /** Specialist Lounge topic-control guard ($0 Inception) */
  NEMO_TOPIC_CONTROL: "nvidia/llama-3.1-nemoguard-8b-topic-control",
  /** Fast PII/PHI entity detection ($0 Inception) */
  GLINER2_PII: "fastino/gliner2-pii",
  /** Vernacular Indic medical translation ($0 Inception) */
  RIVA_TRANSLATE: "nvidia/riva-translate-4b-instruct-v2",
} as const;

const MODELS_WITHOUT_TEMPERATURE = new Set<string>([
  BEDROCK_VERIFIED_MODELS.AMAZON_ERGO,
]);

export function modelSupportsTemperature(modelId: string): boolean {
  return !MODELS_WITHOUT_TEMPERATURE.has(modelId.trim());
}

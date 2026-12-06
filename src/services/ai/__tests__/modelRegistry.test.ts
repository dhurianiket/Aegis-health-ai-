import { describe, it, expect } from "vitest";
import {
  VERTEX_VERIFIED_MODELS,
  BEDROCK_VERIFIED_MODELS,
  NIM_VERIFIED_MODELS,
  modelSupportsTemperature,
} from "../modelRegistry";
import { NVIDIA_MODELS } from "../nvidiaNimService";
import { BEDROCK_MODELS, BEDROCK_MANTLE_MODELS } from "../bedrockService";
import {
  VERTEX_ALLOWED_MODELS,
  NIM_ALLOWED_MODELS,
  BEDROCK_ALLOWED_MODELS,
  resolveAllowedBedrockModel,
} from "../../../../workers/aegishealthai-edge/src/modelRegistry";

describe("Client <-> Edge Model Registry Parity & Anti-Dead-ID Guard", () => {
  it("keeps every client Vertex model present in the Edge Worker allowlist", () => {
    for (const modelId of Object.values(VERTEX_VERIFIED_MODELS)) {
      expect(VERTEX_ALLOWED_MODELS[modelId], `Missing Vertex allowlist entry for ${modelId}`).toBeDefined();
    }
  });

  it("keeps every client NIM model present in the Edge Worker allowlist with zero dead IDs", () => {
    const deadNimIds = [
      "nvidia/llama-3.1-nemotron-70b-instruct",
      "nvidia/llama-3.1-nemotron-ultra-253b-v1",
      "nvidia/mistral-nemo-minitron-8b-8k-instruct",
      "mistralai/mistral-large-2-instruct",
    ];

    for (const modelId of Object.values(NIM_VERIFIED_MODELS)) {
      expect(NIM_ALLOWED_MODELS[modelId], `Missing NIM allowlist entry for ${modelId}`).toBeDefined();
      expect(deadNimIds).not.toContain(modelId);
    }

    for (const modelId of Object.values(NVIDIA_MODELS)) {
      expect(NIM_ALLOWED_MODELS[modelId], `NVIDIA_MODELS contains unallowlisted ID: ${modelId}`).toBeDefined();
      expect(deadNimIds).not.toContain(modelId);
    }
  });

  it("keeps every client Bedrock model present in the Edge Worker allowlist with zero EOL Claude 3.x IDs", () => {
    for (const modelId of Object.values(BEDROCK_VERIFIED_MODELS)) {
      expect(BEDROCK_ALLOWED_MODELS[modelId], `Missing Bedrock allowlist entry for ${modelId}`).toBeDefined();
    }

    for (const modelId of Object.values(BEDROCK_MODELS)) {
      expect(resolveAllowedBedrockModel(modelId), `BEDROCK_MODELS contains unallowlisted/EOL ID: ${modelId}`).not.toBeNull();
      expect(modelId).not.toContain("claude-3-5");
      expect(modelId).not.toContain("claude-3-7");
      expect(modelId).not.toContain("claude-3-haiku");
    }

    for (const modelId of Object.values(BEDROCK_MANTLE_MODELS)) {
      expect(resolveAllowedBedrockModel(modelId), `BEDROCK_MANTLE_MODELS contains unallowlisted ID: ${modelId}`).not.toBeNull();
    }
  });

  it("marks Amazon Ergo 1.0 as not supporting temperature in both client and Edge registries", () => {
    expect(modelSupportsTemperature(BEDROCK_VERIFIED_MODELS.AMAZON_ERGO)).toBe(false);
    expect(BEDROCK_ALLOWED_MODELS["global.amazon.ergo-1.0"].supportsTemperature).toBe(false);
    expect(modelSupportsTemperature(BEDROCK_VERIFIED_MODELS.QWEN3_VL_235B)).toBe(true);
  });

  it("exposes live-verified Claude Sonnet 4.6, Kimi K2.5, Voxtral 24B, and Mistral Large 3 vision support", () => {
    expect(BEDROCK_VERIFIED_MODELS.CLAUDE_SONNET_4_6).toBe("global.anthropic.claude-sonnet-4-6");
    expect(BEDROCK_VERIFIED_MODELS.KIMI_K2_5).toBe("moonshotai.kimi-k2.5");
    expect(BEDROCK_VERIFIED_MODELS.VOXTRAL_SMALL_24B).toBe("mistral.voxtral-small-24b-2507");
    expect(BEDROCK_ALLOWED_MODELS["global.anthropic.claude-sonnet-4-6"].supportsVision).toBe(true);
    expect(BEDROCK_ALLOWED_MODELS["moonshotai.kimi-k2.5"].supportsVision).toBe(true);
    expect(BEDROCK_ALLOWED_MODELS["mistral.voxtral-small-24b-2507"].tier).toBe("audio");
    expect(BEDROCK_ALLOWED_MODELS["mistral.mistral-large-3-675b-instruct"].supportsVision).toBe(true);
  });
});

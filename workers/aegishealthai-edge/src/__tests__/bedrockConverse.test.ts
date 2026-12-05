// @vitest-environment node
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import worker, { resetJwksCacheForTest, resetRateLimitersForTest, type Env } from "../index";
import { buildConverseRequestBody, normalizeConverseResponse } from "../bedrockConverse";
import { resolveAllowedBedrockModel } from "../modelRegistry";
import { createTestSigner, GOOGLE_JWKS_URL, TEST_PROJECT_ID, type TestSigner } from "./helpers/firebaseTestToken";

let signer: TestSigner;
let idToken = "";

const BEDROCK_ENV: Env = {
  FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
  BEDROCK_API_KEY: "synthetic-bedrock-api-key",
  BEDROCK_REGION: "ap-south-1",
};

beforeAll(async () => {
  signer = await createTestSigner();
  idToken = await signer.mintToken({ sub: "bedrock-converse-user" });
});

describe("AWS Bedrock Native Converse Adapter (ap-south-1 Mumbai + Amazon Ergo-1.0)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    resetJwksCacheForTest();
    resetRateLimitersForTest();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetJwksCacheForTest();
    resetRateLimitersForTest();
  });

  it("omits temperature for global.amazon.ergo-1.0 and strips reasoningContent from output", () => {
    const ergoSpec = resolveAllowedBedrockModel("global.amazon.ergo-1.0");
    expect(ergoSpec).not.toBeNull();

    const built = buildConverseRequestBody({
      rawMessages: [
        { role: "system", content: "You are a clinical auditor." },
        { role: "user", content: "Verify Hemoglobin 14.0 g/dL" },
      ],
      temperature: 0.15,
      maxTokens: 2048,
      modelSpec: ergoSpec!,
    });

    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.body.inferenceConfig.maxTokens).toBe(2048);
      expect(built.body.inferenceConfig.temperature).toBeUndefined();
      expect(built.body.system).toEqual([{ text: "You are a clinical auditor." }]);
      expect(built.body.messages).toEqual([
        { role: "user", content: [{ text: "Verify Hemoglobin 14.0 g/dL" }] },
      ]);
    }

    const normalized = normalizeConverseResponse(
      {
        output: {
          message: {
            role: "assistant",
            content: [
              { reasoningContent: { redactedContent: "opaque-encrypted-cot" } },
              { text: '{"verified":true}' },
            ],
          },
        },
        stopReason: "end_turn",
        usage: { inputTokens: 68, outputTokens: 48, totalTokens: 116 },
      },
      "global.amazon.ergo-1.0",
      "ap-south-1",
    );

    const choices = normalized.choices as Array<{ message: { content: string } }>;
    expect(choices[0].message.content).toBe('{"verified":true}');
    const usage = normalized.usage as Record<string, number>;
    expect(usage.total_tokens).toBe(116);
    expect(usage.totalTokens).toBe(116);
  });

  it("forwards multimodal image blocks to vision-capable Mumbai models like qwen.qwen3-vl-235b-a22b", () => {
    const qwenSpec = resolveAllowedBedrockModel("qwen.qwen3-vl-235b-a22b");
    expect(qwenSpec).not.toBeNull();

    const built = buildConverseRequestBody({
      rawMessages: [
        {
          role: "user",
          content: [
            { type: "text", text: "Read Hemoglobin from this lab scan" },
            { type: "image_url", image_url: { url: "data:image/png;base64,iVBORw0KGgo=" } },
          ],
        },
      ],
      temperature: 0.05,
      maxTokens: 1024,
      modelSpec: qwenSpec!,
    });

    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.body.inferenceConfig.temperature).toBe(0.05);
      expect(built.body.messages[0].content).toEqual([
        { text: "Read Hemoglobin from this lab scan" },
        { image: { format: "png", source: { bytes: "iVBORw0KGgo=" } } },
      ]);
    }
  });

  it("routes POST /api/ai/bedrock to native ap-south-1 Converse when BEDROCK_API_KEY is configured", async () => {
    let capturedUrl = "";
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: Record<string, unknown> = {};

    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === GOOGLE_JWKS_URL) {
        return new Response(JSON.stringify(signer.jwks), { status: 200 });
      }
      capturedUrl = url;
      capturedHeaders = (init?.headers || {}) as Record<string, string>;
      capturedBody = JSON.parse(String(init?.body || "{}"));
      return new Response(
        JSON.stringify({
          output: {
            message: {
              role: "assistant",
              content: [
                { reasoningContent: { redactedContent: "hidden" } },
                { text: "Verified via Amazon Ergo 1.0" },
              ],
            },
          },
          stopReason: "end_turn",
          usage: { inputTokens: 40, outputTokens: 12, totalTokens: 52 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const res = await worker.fetch(
      new Request("https://api.example.test/api/ai/bedrock", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
          "CF-Connecting-IP": "198.51.100.40",
        },
        body: JSON.stringify({
          model: "global.amazon.ergo-1.0",
          messages: [{ role: "user", content: "Check Hb 14.0 g/dL" }],
          temperature: 0.2,
          max_tokens: 1024,
        }),
      }),
      BEDROCK_ENV,
      {},
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("X-Provider")).toBe("aws-bedrock-converse");
    expect(res.headers.get("X-Model-Used")).toBe("global.amazon.ergo-1.0");
    expect(capturedUrl).toBe(
      "https://bedrock-runtime.ap-south-1.amazonaws.com/model/global.amazon.ergo-1.0/converse",
    );
    expect(capturedHeaders["Authorization"]).toBe("Bearer synthetic-bedrock-api-key");
    expect((capturedBody.inferenceConfig as Record<string, unknown>).temperature).toBeUndefined();

    const json = (await res.json()) as { choices: Array<{ message: { content: string } }> };
    expect(json.choices[0].message.content).toBe("Verified via Amazon Ergo 1.0");
  });
});

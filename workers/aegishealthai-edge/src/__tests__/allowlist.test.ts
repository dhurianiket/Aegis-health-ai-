// @vitest-environment node
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import worker, { resetJwksCacheForTest, resetRateLimitersForTest, type Env } from "../index";
import { createTestSigner, GOOGLE_JWKS_URL, TEST_PROJECT_ID, type TestSigner } from "./helpers/firebaseTestToken";

let signer: TestSigner;
let idToken = "";

const TEST_ENV: Env = {
  FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
  GEMINI_API_KEY: "test-gemini-key",
  NVIDIA_NIM_API_KEY: "test-nim-key",
  BEDROCK_API_KEY: "test-bedrock-api-key",
  BEDROCK_REGION: "ap-south-1",
};

beforeAll(async () => {
  signer = await createTestSigner();
  idToken = await signer.mintToken({ sub: "allowlist-test-user" });
});

describe("Worker AI Model Allowlists & Health Provider Readiness", () => {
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

  it("reports nimConfigured and bedrockConfigured on /api/health without leaking secrets", async () => {
    const res = await worker.fetch(new Request("https://api.example.test/api/health"), TEST_ENV, {});
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.nimConfigured).toBe(true);
    expect(body.bedrockConfigured).toBe(true);
    expect(body.bedrockRegion).toBe("ap-south-1");
    expect(JSON.stringify(body)).not.toContain("test-nim-key");
    expect(JSON.stringify(body)).not.toContain("test-bedrock-api-key");
  });

  it("blocks unapproved high-cost 550B/1T models on POST /api/ai/nim with 400 MODEL_NOT_ALLOWED", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input) === GOOGLE_JWKS_URL) {
        return new Response(JSON.stringify(signer.jwks), { status: 200 });
      }
      throw new Error(`Upstream should not be called for blocked NIM model: ${String(input)}`);
    });

    for (const blockedModel of [
      "nvidia/nemotron-3-ultra-550b-a55b",
      "mistralai/mistral-large-4-1t-a52b",
      "nvidia/llama-3.1-nemotron-70b-instruct",
      "arbitrary/evil-model",
    ]) {
      const res = await worker.fetch(
        new Request("https://api.example.test/api/ai/nim", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
            "CF-Connecting-IP": "198.51.100.31",
          },
          body: JSON.stringify({
            model: blockedModel,
            messages: [{ role: "user", content: "hi" }],
          }),
        }),
        TEST_ENV,
        {},
      );
      expect(res.status).toBe(400);
      const body = (await res.json()) as Record<string, unknown>;
      expect(body.code).toBe("MODEL_NOT_ALLOWED");
    }
  });

  it("allows verified NIM clinical models and clamps max_tokens to the registry ceiling", async () => {
    const sentNimBodies: Array<Record<string, unknown>> = [];
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === GOOGLE_JWKS_URL) {
        return new Response(JSON.stringify(signer.jwks), { status: 200 });
      }
      sentNimBodies.push(JSON.parse(String(init?.body || "{}")));
      return new Response(
        JSON.stringify({ choices: [{ message: { role: "assistant", content: "OK" } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const res = await worker.fetch(
      new Request("https://api.example.test/api/ai/nim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
          "CF-Connecting-IP": "198.51.100.32",
        },
        body: JSON.stringify({
          model: "nvidia/nemotron-3.5-content-safety",
          messages: [{ role: "user", content: "Audit reply" }],
          max_tokens: 99999,
        }),
      }),
      TEST_ENV,
      {},
    );

    expect(res.status).toBe(200);
    expect(sentNimBodies).toHaveLength(1);
    expect(sentNimBodies[0].model).toBe("nvidia/nemotron-3.5-content-safety");
    expect(sentNimBodies[0].max_tokens).toBe(1024);
  });

  it("blocks unapproved or EOL Bedrock models on POST /api/ai/bedrock with 400 MODEL_NOT_ALLOWED", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input) === GOOGLE_JWKS_URL) {
        return new Response(JSON.stringify(signer.jwks), { status: 200 });
      }
      throw new Error(`Upstream should not be called for blocked Bedrock model: ${String(input)}`);
    });

    for (const blockedModel of [
      "apac.anthropic.claude-3-5-sonnet-20241022-v2:0",
      "openai.gpt-6.2-sol",
      "unknown.model-id",
    ]) {
      const res = await worker.fetch(
        new Request("https://api.example.test/api/ai/bedrock", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
            "CF-Connecting-IP": "198.51.100.33",
          },
          body: JSON.stringify({
            model: blockedModel,
            messages: [{ role: "user", content: "Verify HbA1c 7.2%" }],
          }),
        }),
        TEST_ENV,
        {},
      );
      expect(res.status).toBe(400);
      const body = (await res.json()) as Record<string, unknown>;
      expect(body.code).toBe("MODEL_NOT_ALLOWED");
    }
  });

  it("blocks unknown arbitrary models on POST /api/ai/generate with 400 MODEL_NOT_ALLOWED", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input) === GOOGLE_JWKS_URL) {
        return new Response(JSON.stringify(signer.jwks), { status: 200 });
      }
      throw new Error(`Upstream should not be called for blocked Vertex model: ${String(input)}`);
    });

    const res = await worker.fetch(
      new Request("https://api.example.test/api/ai/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
          "CF-Connecting-IP": "198.51.100.34",
        },
        body: JSON.stringify({
          model: "gemini-99-unapproved-model",
          contents: "Hello",
        }),
      }),
      TEST_ENV,
      {},
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.code).toBe("MODEL_NOT_ALLOWED");
  });
});

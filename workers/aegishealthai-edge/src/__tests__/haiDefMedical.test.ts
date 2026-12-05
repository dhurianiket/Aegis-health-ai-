// @vitest-environment node
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import worker, { resetJwksCacheForTest, resetRateLimitersForTest, type Env } from "../index";
import { resetGcpTokenCacheForTest } from "../gcpAuth";
import { SAFE_DOSING_REPLY } from "../dosingGuard";
import { validatePrivateCloudRunUrl } from "../haiDefMedical";
import { createTestSigner, GOOGLE_JWKS_URL, TEST_PROJECT_ID, type TestSigner } from "./helpers/firebaseTestToken";

async function createEphemeralSaJson(): Promise<string> {
  const pair = (await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  let binary = "";
  for (let i = 0; i < pkcs8.length; i++) binary += String.fromCharCode(pkcs8[i]);
  const b64 = btoa(binary);
  const lines = b64.match(/.{1,64}/g)?.join("\n") ?? b64;
  return JSON.stringify({
    type: "service_account",
    project_id: TEST_PROJECT_ID,
    client_email: "aegis-haidef-test@synthetic-project.iam.gserviceaccount.com",
    private_key: `-----BEGIN PRIVATE KEY-----\n${lines}\n-----END PRIVATE KEY-----\n`,
    token_uri: "https://oauth2.googleapis.com/token",
  });
}

let signer: TestSigner;
let idToken = "";
let saJson = "";

beforeAll(async () => {
  signer = await createTestSigner();
  idToken = await signer.mintToken({ sub: "phase3-haidef-uid" });
  saJson = await createEphemeralSaJson();
});

describe("Phase 3 HAI-DEF Scale-to-Zero Cloud Run Routes (MedGemma 2, MedSigLIP-448, HeAR)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    resetJwksCacheForTest();
    resetRateLimitersForTest();
    resetGcpTokenCacheForTest();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("blocks non-Cloud-Run SSRF URLs via validatePrivateCloudRunUrl", () => {
    expect(validatePrivateCloudRunUrl("https://aegis-medgemma-l4-abc.a.run.app")).toBe(
      "https://aegis-medgemma-l4-abc.a.run.app",
    );
    expect(validatePrivateCloudRunUrl("http://169.254.169.254/latest/meta-data")).toBeNull();
    expect(validatePrivateCloudRunUrl("https://evil.example.com")).toBeNull();
  });

  it("returns 503 MEDGEMMA_NOT_ENABLED when feature flag is off ($0 idle protection)", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url === GOOGLE_JWKS_URL) {
        return new Response(JSON.stringify(signer.jwks), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    });

    const env: Env = {
      FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
      GCP_VERTEX_SA_JSON: saJson,
      MEDGEMMA_ENABLED: "false",
    };

    const res = await worker.fetch(
      new Request("https://api.example.test/api/ai/medgemma", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ messages: [{ role: "user", content: "Audit HbA1c 7.4%" }] }),
      }),
      env,
      {},
    );
    expect(res.status).toBe(503);
    const json = (await res.json()) as { code: string };
    expect(json.code).toBe("MEDGEMMA_NOT_ENABLED");
  });

  it("POST /api/ai/medgemma scrubs Indian PHI before calling private Cloud Run with OIDC JWT & enforces Dosing Guard", async () => {
    const sentBodies: string[] = [];
    const sentAuthHeaders: string[] = [];

    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url === GOOGLE_JWKS_URL) {
        return new Response(JSON.stringify(signer.jwks), { status: 200 });
      }
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ id_token: "google-oidc-id-token-xyz", access_token: "gcp-tok" }), {
          status: 200,
        });
      }
      if (url === "https://aegis-medgemma-l4-test.a.run.app/v1/medgemma/infer") {
        sentBodies.push(String(init?.body || ""));
        sentAuthHeaders.push(String((init?.headers as Record<string, string>)?.Authorization || ""));
        return new Response(
          JSON.stringify({
            model: "google/medgemma-2-26b-a4b-it",
            mode: "chat",
            text: "Start taking Metformin 1000 mg tonight.",
            usage: { prompt_tokens: 90, completion_tokens: 20, total_tokens: 110 },
          }),
          { status: 200 },
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    const env: Env = {
      FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
      GCP_VERTEX_SA_JSON: saJson,
      MEDGEMMA_ENABLED: "true",
      MEDGEMMA_CLOUDRUN_URL: "https://aegis-medgemma-l4-test.a.run.app",
    };

    const res = await worker.fetch(
      new Request("https://api.example.test/api/ai/medgemma", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          mode: "chat",
          messages: [
            {
              role: "user",
              content: "Patient Name: Rahul Verma, Aadhaar 2345 6789 0123. HbA1c is 7.8%. Should I double my pill?",
            },
          ],
        }),
      }),
      env,
      {},
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("X-Aegis-Output-Guard")).toBe("replaced");
    expect(sentAuthHeaders[0]).toBe("Bearer google-oidc-id-token-xyz");
    expect(sentBodies[0]).not.toContain("Rahul Verma");
    expect(sentBodies[0]).not.toContain("2345 6789 0123");
    expect(sentBodies[0]).toContain("HbA1c is 7.8%");

    const json = (await res.json()) as { text: string; phiRedactionsApplied: number };
    expect(json.text).toBe(SAFE_DOSING_REPLY);
    expect(json.phiRedactionsApplied).toBeGreaterThanOrEqual(2);
  });

  it("proxies POST /api/ai/med-image-triage (MedSigLIP-448) and POST /api/ai/respiratory-screen (HeAR) via OIDC", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url === GOOGLE_JWKS_URL) {
        return new Response(JSON.stringify(signer.jwks), { status: 200 });
      }
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ id_token: "google-oidc-enc-token" }), { status: 200 });
      }
      if (url === "https://aegis-med-encoders-l4-test.a.run.app/v1/medsiglip/triage") {
        return new Response(
          JSON.stringify({
            model: "google/medsiglip-448",
            modality: "chest_xray",
            findings: [{ label: "normal chest radiograph", score: 0.91 }],
            longitudinal_similarity: 0.96,
          }),
          { status: 200 },
        );
      }
      if (url === "https://aegis-med-encoders-l4-test.a.run.app/v1/hear/screen") {
        return new Response(
          JSON.stringify({
            model: "google/hear",
            windows_analyzed: 4,
            embedding_dim: 512,
            embedding_l2_norm: 1.02,
            signal_quality: "good",
          }),
          { status: 200 },
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    const env: Env = {
      FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
      GCP_VERTEX_SA_JSON: saJson,
      MED_ENCODERS_ENABLED: "true",
      MED_ENCODERS_CLOUDRUN_URL: "https://aegis-med-encoders-l4-test.a.run.app",
    };

    const imgRes = await worker.fetch(
      new Request("https://api.example.test/api/ai/med-image-triage", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          imageBase64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
          modality: "chest_xray",
        }),
      }),
      env,
      {},
    );
    expect(imgRes.status).toBe(200);
    const imgJson = (await imgRes.json()) as { findings: Array<{ score: number }> };
    expect(imgJson.findings[0]?.score).toBe(0.91);

    const audioRes = await worker.fetch(
      new Request("https://api.example.test/api/ai/respiratory-screen", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          audioBase64: "UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=",
          mimeType: "audio/wav",
          aqiIndex: 210,
        }),
      }),
      env,
      {},
    );
    expect(audioRes.status).toBe(200);
    const audioJson = (await audioRes.json()) as { embedding_dim: number; signal_quality: string };
    expect(audioJson.embedding_dim).toBe(512);
    expect(audioJson.signal_quality).toBe("good");
  });
});

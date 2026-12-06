// @vitest-environment node
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import worker, { resetJwksCacheForTest, resetRateLimitersForTest, type Env } from "../index";
import { resetGcpTokenCacheForTest } from "../gcpAuth";
import { scrubIndianClinicalPhiDeterministic } from "../deidentify";
import { signAwsSigV4JsonRequest } from "../comprehendMedical";
import { validateAudioTranscribePayload } from "../audioTranscribe";
import { SAFE_DOSING_REPLY } from "../dosingGuard";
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
    client_email: "aegis-phase2-test@synthetic-project.iam.gserviceaccount.com",
    private_key: `-----BEGIN PRIVATE KEY-----\n${lines}\n-----END PRIVATE KEY-----\n`,
    token_uri: "https://oauth2.googleapis.com/token",
  });
}

let signer: TestSigner;
let idToken = "";
let testEnv: Env;

beforeAll(async () => {
  signer = await createTestSigner();
  idToken = await signer.mintToken({ sub: "phase2-test-uid" });
  const saJson = await createEphemeralSaJson();
  testEnv = {
    FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
    GCP_VERTEX_SA_JSON: saJson,
    GCP_VERTEX_LOCATION: "global",
    HEALTHCARE_LOCATION: "asia-south1",
    AWS_COMPREHEND_ACCESS_KEY_ID: "AKIATESTSYNTHETIC1234",
    AWS_COMPREHEND_SECRET_ACCESS_KEY: "synthetic-test-secret-key-for-sigv4-unit-test",
    AWS_COMPREHEND_REGION: "us-east-1",
  };
});

describe("Phase 2 Edge Routes: Audio Transcribe, PHI De-ID, Comprehend Medical & SSE Stream", () => {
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

  it("scrubs Aadhaar, ABHA, PAN, +91 phone, email, and labeled patient names while keeping clinical biomarkers", () => {
    const sample =
      "Patient Name: Ramesh Kulkarni, ABHA 12-3456-7890-1234, Aadhaar 2345 6789 0123, PAN ABCDE1234F, +91 9876543210, ramesh@example.com. Diagnosis: Type 2 diabetes mellitus, HbA1c 7.4%, Metformin 500mg.";
    const scrubbed = scrubIndianClinicalPhiDeterministic(sample);
    expect(scrubbed.text).not.toContain("Ramesh Kulkarni");
    expect(scrubbed.text).not.toContain("12-3456-7890-1234");
    expect(scrubbed.text).not.toContain("2345 6789 0123");
    expect(scrubbed.text).not.toContain("ABCDE1234F");
    expect(scrubbed.text).not.toContain("9876543210");
    expect(scrubbed.text).not.toContain("ramesh@example.com");
    expect(scrubbed.text).toContain("Type 2 diabetes mellitus");
    expect(scrubbed.text).toContain("HbA1c 7.4%");
    expect(scrubbed.text).toContain("Metformin 500mg");
    expect(scrubbed.count).toBeGreaterThanOrEqual(6);
  });

  it("produces valid AWS SigV4 Authorization headers for Comprehend Medical", async () => {
    const headers = await signAwsSigV4JsonRequest({
      host: "comprehendmedical.us-east-1.amazonaws.com",
      region: "us-east-1",
      service: "comprehendmedical",
      target: "ComprehendMedical_20181030.InferSNOMEDCT",
      body: JSON.stringify({ Text: "Type 2 diabetes mellitus" }),
      accessKeyId: "AKIATESTSYNTHETIC1234",
      secretAccessKey: "synthetic-test-secret-key-for-sigv4-unit-test",
      now: new Date("2026-12-05T12:00:00Z"),
    });

    expect(headers["X-Amz-Date"]).toBe("20261205T120000Z");
    expect(headers["X-Amz-Target"]).toBe("ComprehendMedical_20181030.InferSNOMEDCT");
    expect(headers.Authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIATESTSYNTHETIC1234\/20261205\/us-east-1\/comprehendmedical\/aws4_request, SignedHeaders=content-type;host;x-amz-date;x-amz-target, Signature=[a-f0-9]{64}$/,
    );
  });

  it("POST /api/audio/transcribe validates MIME type and transcribes via Vertex gemini-3.5-transcribe", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url === GOOGLE_JWKS_URL) {
        return new Response(JSON.stringify(signer.jwks), { status: 200 });
      }
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "gcp-tok", expires_in: 3600 }), { status: 200 });
      }
      if (url.includes("models/gemini-3.5-transcribe:generateContent")) {
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "Doctor sahab 3 din se bukhar hai." }] } }],
            usageMetadata: { promptTokenCount: 150, candidatesTokenCount: 12 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    const badMimeRes = await worker.fetch(
      new Request("https://api.example.test/api/audio/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ audioBase64: "AAAA", mimeType: "application/pdf" }),
      }),
      testEnv,
      {},
    );
    expect(badMimeRes.status).toBe(400);

    const okRes = await worker.fetch(
      new Request("https://api.example.test/api/audio/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          audioBase64: "UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=",
          mimeType: "audio/webm;codecs=opus",
          languageHint: "Hindi / Hinglish",
        }),
      }),
      testEnv,
      {},
    );
    expect(okRes.status).toBe(200);
    const json = (await okRes.json()) as { transcript: string; modelUsed: string };
    expect(json.transcript).toBe("Doctor sahab 3 din se bukhar hai.");
    expect(json.modelUsed).toBe("gemini-3.5-transcribe");
  });

  it("POST /api/clinical/normalize-codes scrubs PHI before calling Amazon Comprehend Medical", async () => {
    const comprehendBodies: string[] = [];

    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const parsedUrl = new URL(url);
      if (url === GOOGLE_JWKS_URL) {
        return new Response(JSON.stringify(signer.jwks), { status: 200 });
      }
      if (parsedUrl.hostname === "oauth2.googleapis.com" && parsedUrl.pathname === "/token") {
        return new Response(JSON.stringify({ access_token: "gcp-tok", expires_in: 3600 }), { status: 200 });
      }
      if (parsedUrl.hostname === "dlp.googleapis.com") {
        return new Response("DLP disabled", { status: 403 });
      }
      if (parsedUrl.hostname === "comprehendmedical.us-east-1.amazonaws.com") {
        comprehendBodies.push(String(init?.body || ""));
        const target = String((init?.headers as Record<string, string>)?.["X-Amz-Target"] || "");
        if (target.includes("InferSNOMEDCT")) {
          return new Response(
            JSON.stringify({
              Entities: [
                {
                  Text: "Type 2 diabetes mellitus",
                  Category: "MEDICAL_CONDITION",
                  SNOMEDCTConcepts: [{ Code: "44054006", Description: "Type 2 diabetes mellitus", Score: 0.99 }],
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (target.includes("InferICD10CM")) {
          return new Response(
            JSON.stringify({
              Entities: [
                {
                  Text: "Type 2 diabetes mellitus",
                  Category: "MEDICAL_CONDITION",
                  ICD10CMConcepts: [
                    { Code: "E11.9", Description: "Type 2 diabetes mellitus without complications", Score: 0.97 },
                  ],
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (target.includes("InferRxNorm")) {
          return new Response(
            JSON.stringify({
              Entities: [
                {
                  Text: "Metformin",
                  Category: "MEDICATION",
                  RxNormConcepts: [{ Code: "6809", Description: "metformin", Score: 0.99 }],
                },
              ],
            }),
            { status: 200 },
          );
        }
      }
      return new Response("Not Found", { status: 404 });
    });

    const res = await worker.fetch(
      new Request("https://api.example.test/api/clinical/normalize-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          text: "Patient Name: Amit Sharma, Aadhaar 2345 6789 0123. Type 2 diabetes mellitus on Metformin.",
          systems: ["snomed", "icd10", "rxnorm"],
        }),
      }),
      testEnv,
      {},
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      snomed: Array<{ code: string }>;
      icd10: Array<{ code: string }>;
      rxnorm: Array<{ code: string }>;
      deidentification: { redactionCount: number };
    };
    expect(json.snomed[0]?.code).toBe("44054006");
    expect(json.icd10[0]?.code).toBe("E11.9");
    expect(json.rxnorm[0]?.code).toBe("6809");
    expect(json.deidentification.redactionCount).toBeGreaterThanOrEqual(2);

    expect(comprehendBodies.length).toBe(3);
    for (const body of comprehendBodies) {
      expect(body).not.toContain("Amit Sharma");
      expect(body).not.toContain("2345 6789 0123");
      expect(body).toContain("Type 2 diabetes mellitus");
    }
  });

  it("POST /api/ai/stream proxies Vertex streamGenerateContent?alt=sse with sentence-buffered Specialist Dosing Guard", async () => {
    const encoder = new TextEncoder();
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const parsedUrl = new URL(url);
      if (url === GOOGLE_JWKS_URL) {
        return new Response(JSON.stringify(signer.jwks), { status: 200 });
      }
      if (parsedUrl.hostname === "oauth2.googleapis.com" && parsedUrl.pathname === "/token") {
        return new Response(JSON.stringify({ access_token: "gcp-tok", expires_in: 3600 }), { status: 200 });
      }
      if (url.includes(":streamGenerateContent?alt=sse")) {
        const sse = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Start taking Metformin 1000 mg daily." }] }, finishReason: "STOP" }] })}\n\n`,
              ),
            );
            controller.close();
          },
        });
        return new Response(sse, {
          status: 200,
          headers: { "Content-Type": "text/event-stream; charset=utf-8" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    const res = await worker.fetch(
      new Request("https://api.example.test/api/ai/stream", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
          "X-Aegis-Feature": "specialist",
        },
        body: JSON.stringify({
          model: "gemini-4-hydrogen",
          contents: [{ role: "user", parts: [{ text: "Should I increase my diabetes pill?" }] }],
        }),
      }),
      testEnv,
      {},
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/event-stream");
    expect(res.headers.get("X-Aegis-Output-Guard")).toBe("stream-sentence-guarded");
    const rawSse = await res.text();
    expect(rawSse).not.toContain("1000 mg");
    expect(rawSse).toContain('"aegisReplace":true');
    expect(rawSse).toContain(SAFE_DOSING_REPLY.slice(0, 40));
  });

  it("validateAudioTranscribePayload strips data URI prefixes in O(n) and rejects malformed ReDoS inputs quickly", () => {
    const valid = validateAudioTranscribePayload({
      audioBase64: "data:audio/webm;codecs=opus;base64,UklGRiQAAABXQVZF",
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.mimeType).toBe("audio/webm");
      expect(valid.data.audioBase64).toBe("UklGRiQAAABXQVZF");
    }

    const t0 = Date.now();
    const malformed = validateAudioTranscribePayload({
      audioBase64: `data:audio/webm${";a".repeat(25_000)};base64`,
      mimeType: "audio/webm",
    });
    expect(malformed.ok).toBe(false);
    expect(Date.now() - t0).toBeLessThan(250);
  });

  it("POST /api/audio/transcribe falls back to AWS Bedrock Mumbai Voxtral 24B when Vertex fails with 503", async () => {
    const envWithBedrock: Env = {
      ...testEnv,
      BEDROCK_API_KEY: "synthetic-bedrock-key-for-voxtral-test",
      BEDROCK_REGION: "ap-south-1",
    };

    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const parsedUrl = new URL(url);
      if (url === GOOGLE_JWKS_URL) {
        return new Response(JSON.stringify(signer.jwks), { status: 200 });
      }
      if (parsedUrl.hostname === "oauth2.googleapis.com" && parsedUrl.pathname === "/token") {
        return new Response(JSON.stringify({ access_token: "gcp-tok", expires_in: 3600 }), { status: 200 });
      }
      if (parsedUrl.hostname === "aiplatform.googleapis.com") {
        return new Response("Vertex temporarily overloaded", { status: 503 });
      }
      if (
        parsedUrl.hostname === "bedrock-runtime.ap-south-1.amazonaws.com" &&
        parsedUrl.pathname.includes("mistral.voxtral-small-24b-2507")
      ) {
        return new Response(
          JSON.stringify({
            output: {
              message: {
                content: [{ text: "Mera BP aaj subah 142/88 tha." }],
              },
            },
            usage: { inputTokens: 120, outputTokens: 14, totalTokens: 134 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    const res = await worker.fetch(
      new Request("https://api.example.test/api/audio/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          audioBase64: "UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=",
          mimeType: "audio/wav",
          languageHint: "Hindi",
        }),
      }),
      envWithBedrock,
      {},
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as { transcript: string; modelUsed: string; provider: string };
    expect(json.transcript).toBe("Mera BP aaj subah 142/88 tha.");
    expect(json.modelUsed).toBe("mistral.voxtral-small-24b-2507");
    expect(json.provider).toBe("aws-bedrock-voxtral");
  });

  it("GET /api/dicom/studies/:uid/rendered enforces Zero-IDOR 404 and returns WADO-RS base64 JPEG for owner", async () => {
    const dicomEnv: Env = {
      ...testEnv,
      HEALTHCARE_DATASET_ID: "aegis-health-india",
      HEALTHCARE_FHIR_STORE_ID: "aegis-fhir-r4",
      HEALTHCARE_DICOM_STORE_ID: "aegis-dicom-store",
    };

    const ownedStudyUid = "1.2.840.10008.5.1.4.1.1.1";
    const foreignStudyUid = "1.2.840.99999.7.7";

    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const parsedUrl = new URL(url);
      if (url === GOOGLE_JWKS_URL) {
        return new Response(JSON.stringify(signer.jwks), { status: 200 });
      }
      if (parsedUrl.hostname === "oauth2.googleapis.com" && parsedUrl.pathname === "/token") {
        return new Response(JSON.stringify({ access_token: "gcp-tok", expires_in: 3600 }), { status: 200 });
      }
      if (parsedUrl.pathname.includes("/fhir/DocumentReference")) {
        const subjectMatch = parsedUrl.searchParams.get("subject") || "";
        return new Response(
          JSON.stringify({
            resourceType: "Bundle",
            entry: [
              {
                resource: {
                  resourceType: "DocumentReference",
                  id: "owned-doc-1",
                  subject: { reference: subjectMatch },
                  type: {
                    coding: [{ system: "https://aegishealthai.co.in/fhir/doc-type", code: "dicom-study" }],
                    text: "CR",
                  },
                  masterIdentifier: { system: "urn:dicom:uid", value: `urn:oid:${ownedStudyUid}` },
                  description: "Chest PA",
                  content: [{ attachment: { title: "chest.dcm" } }],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/fhir+json" } },
        );
      }
      if (parsedUrl.pathname.endsWith(`/studies/${ownedStudyUid}/metadata`)) {
        return new Response(
          JSON.stringify([
            {
              "0020000E": { vr: "UI", Value: ["1.2.840.10.1"] },
              "00080018": { vr: "UI", Value: ["1.2.840.10.2"] },
              "00080060": { vr: "CS", Value: ["CR"] },
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/dicom+json" } },
        );
      }
      if (parsedUrl.pathname.endsWith("/instances/1.2.840.10.2/rendered")) {
        return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), {
          status: 200,
          headers: { "Content-Type": "image/jpeg" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    // Zero-IDOR check for foreign study
    const idorRes = await worker.fetch(
      new Request(`https://api.example.test/api/dicom/studies/${foreignStudyUid}/rendered`, {
        method: "GET",
        headers: { Authorization: `Bearer ${idToken}` },
      }),
      dicomEnv,
      {},
    );
    expect(idorRes.status).toBe(404);

    // Owner check receives base64 JPEG
    const okRes = await worker.fetch(
      new Request(`https://api.example.test/api/dicom/studies/${ownedStudyUid}/rendered`, {
        method: "GET",
        headers: { Authorization: `Bearer ${idToken}` },
      }),
      dicomEnv,
      {},
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("Cache-Control")).toContain("no-store");
    const json = (await okRes.json()) as { imageBase64: string; mimeType: string; modality: string };
    expect(json.mimeType).toBe("image/jpeg");
    expect(json.modality).toBe("CR");
    expect(json.imageBase64).toBe("/9j/4AAQ");
  });
});

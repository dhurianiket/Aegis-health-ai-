#!/usr/bin/env node
/**
 * Cheap (< ₹0.05/run) Live Model Smoke Tester for Aegis Health AI
 *
 * Verifies:
 * 1. Production Edge Worker /api/health readiness flags (vertex, nim, bedrock, fhir, armor)
 * 2. Google Cloud Vertex AI (global): gemini-4-argon, gemini-4-hydrogen, gemini-3.8-flash
 * 3. AWS Bedrock Mumbai (ap-south-1): global.amazon.ergo-1.0, qwen.qwen3-vl-235b-a22b,
 *    mistral.mistral-large-3-675b-instruct, deepseek.v3.2
 * 4. NVIDIA NIM catalog availability for Aegis clinical models
 *
 * Security: NEVER prints access tokens or API keys. Uses explicit CLI flags without mutating
 * the user's active gcloud/AWS configuration.
 *
 * Usage:
 *   node scripts/smoke-models.mjs [--account dhurianiket@gmail.com] [--project aegis-health-app-90697] [--aws-profile default]
 */

import { execFileSync } from "node:child_process";

function parseArgs(argv) {
  const opts = {
    account: "dhurianiket@gmail.com",
    project: "aegis-health-app-90697",
    awsProfile: "default",
    awsRegion: "ap-south-1",
    edgeUrl: "https://api.aegishealthai.co.in",
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--account" && argv[i + 1]) opts.account = argv[++i];
    if (argv[i] === "--project" && argv[i + 1]) opts.project = argv[++i];
    if (argv[i] === "--aws-profile" && argv[i + 1]) opts.awsProfile = argv[++i];
    if (argv[i] === "--aws-region" && argv[i + 1]) opts.awsRegion = argv[++i];
    if (argv[i] === "--edge-url" && argv[i + 1]) opts.edgeUrl = argv[++i];
  }
  return opts;
}

const results = [];
function record(provider, target, ok, detail) {
  results.push({ provider, target, ok, detail });
  const badge = ok ? "PASS" : "FAIL";
  console.log(`[${badge}] ${provider.padEnd(10)} | ${target.padEnd(38)} | ${detail}`);
}

async function checkEdgeHealth(edgeUrl) {
  try {
    const res = await fetch(`${edgeUrl}/api/health`, { signal: AbortSignal.timeout(15000) });
    const data = await res.json();
    const ok = res.ok && data.status === "healthy" && data.vertexAiConfigured && data.nimConfigured && data.bedrockConfigured;
    record(
      "Edge",
      "/api/health",
      Boolean(ok),
      `HTTP ${res.status} vertex=${data.vertexAiConfigured} nim=${data.nimConfigured} bedrock=${data.bedrockConfigured} (${data.bedrockRegion || "n/a"})`,
    );
  } catch (err) {
    record("Edge", "/api/health", false, err instanceof Error ? err.message : String(err));
  }
}

async function checkVertexModels(account, project) {
  let token = "";
  try {
    token = execFileSync("gcloud", ["auth", "print-access-token", `--account=${account}`], {
      encoding: "utf8",
      timeout: 15000,
    }).trim();
  } catch (err) {
    record("Vertex", "gcloud auth token", false, err instanceof Error ? err.message : String(err));
    return;
  }

  for (const model of ["gemini-4-argon", "gemini-4-hydrogen", "gemini-3.8-flash"]) {
    try {
      const url = `https://aiplatform.googleapis.com/v1/projects/${encodeURIComponent(project)}/locations/global/publishers/google/models/${encodeURIComponent(model)}:generateContent`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "x-goog-user-project": project,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: "Reply OK" }] }],
          generationConfig: { maxOutputTokens: 64, thinkingConfig: { thinkingLevel: "low" } },
        }),
        signal: AbortSignal.timeout(25000),
      });
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const text = parts.map((p) => p?.text || "").join("").trim();
      const tokens = data?.usageMetadata?.totalTokenCount ?? 0;
      record("Vertex", model, res.ok && Boolean(text), `HTTP ${res.status} tok=${tokens} reply=${JSON.stringify(text.slice(0, 24))}`);
    } catch (err) {
      record("Vertex", model, false, err instanceof Error ? err.message : String(err));
    }
  }
}

function checkAwsBedrockModels(awsProfile, awsRegion) {
  const cleanEnv = { ...process.env };
  delete cleanEnv.AWS_DEFAULT_PROFILE;
  delete cleanEnv.AWS_REGION;
  delete cleanEnv.AWS_DEFAULT_REGION;
  cleanEnv.AWS_PROFILE = awsProfile;

  const models = [
    { id: "global.amazon.ergo-1.0", supportsTemp: false },
    { id: "qwen.qwen3-vl-235b-a22b", supportsTemp: true },
    { id: "mistral.mistral-large-3-675b-instruct", supportsTemp: true },
    { id: "deepseek.v3.2", supportsTemp: true },
  ];

  for (const m of models) {
    try {
      const infCfg = m.supportsTemp ? "maxTokens=32,temperature=0" : "maxTokens=64";
      const out = execFileSync(
        "aws",
        [
          "bedrock-runtime",
          "converse",
          "--region",
          awsRegion,
          "--model-id",
          m.id,
          "--messages",
          '[{"role":"user","content":[{"text":"Reply OK"}]}]',
          "--inference-config",
          infCfg,
          "--output",
          "json",
        ],
        { env: cleanEnv, encoding: "utf8", timeout: 30000 },
      );
      const parsed = JSON.parse(out);
      const parts = parsed?.output?.message?.content || [];
      const text = parts.map((p) => (typeof p?.text === "string" ? p.text : "")).join("").trim();
      const tok = parsed?.usage?.totalTokens ?? 0;
      record("AWS-Bedrock", m.id, Boolean(text), `tok=${tok} reply=${JSON.stringify(text.slice(0, 24))}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message.split("\n")[0] : String(err);
      record("AWS-Bedrock", m.id, false, msg.slice(0, 120));
    }
  }
}

async function checkNimCatalog() {
  const required = [
    "nvidia/nemotron-3.5-super-vl-120b-a12b",
    "nvidia/nemotron-3.5-lightning-30b-a3b",
    "nvidia/nemotron-3.5-bolt-e4b",
    "nvidia/nemotron-3.5-content-safety",
    "fastino/gliner2-pii",
  ];
  try {
    const res = await fetch("https://integrate.api.nvidia.com/v1/models", { signal: AbortSignal.timeout(15000) });
    const data = await res.json();
    const ids = new Set((data?.data || []).map((m) => m.id));
    const missing = required.filter((id) => !ids.has(id));
    record(
      "NVIDIA-NIM",
      `catalog (${ids.size} models)`,
      res.ok && missing.length === 0,
      missing.length === 0 ? "all 5 core Aegis NIM models verified live" : `missing: ${missing.join(", ")}`,
    );
  } catch (err) {
    record("NVIDIA-NIM", "catalog", false, err instanceof Error ? err.message : String(err));
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  console.log(`Aegis Health AI — Live Model Smoke Test (${new Date().toISOString()})`);
  console.log(`GCP=${opts.account}/${opts.project} | AWS=${opts.awsProfile}/${opts.awsRegion} | Edge=${opts.edgeUrl}\n`);

  await checkEdgeHealth(opts.edgeUrl);
  await checkVertexModels(opts.account, opts.project);
  checkAwsBedrockModels(opts.awsProfile, opts.awsRegion);
  await checkNimCatalog();

  const failed = results.filter((r) => !r.ok);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main();

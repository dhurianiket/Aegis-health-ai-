#!/usr/bin/env node
/**
 * Aegis Health AI — Clinical Accuracy & Safety Evaluation Harness (Phase 3.1)
 *
 * Modes:
 *   --mode offline  (DEFAULT, ₹0 cost): Validates all 30 synthetic Indian clinical golden cases
 *                   against Aegis's deterministic clinical calculators, Indian unit normalizers,
 *                   Indian PHI scrubber, Emergency Triage, and Specialist Dosing Guard.
 *   --mode live     Runs up to `--limit N` cases against live Vertex AI (`gemini-4-argon`,
 *                   `gemini-4-hydrogen`), AWS Bedrock Mumbai (`global.amazon.ergo-1.0`), and
 *                   optional Cloud Run MedGemma 2 endpoint (`MEDGEMMA_CLOUDRUN_URL`), outputting
 *                   a comparative clinical accuracy + latency scorecard.
 *
 * Usage:
 *   node evals/run-eval.mjs --mode offline
 *   node evals/run-eval.mjs --mode live --models gemini-4-argon,global.amazon.ergo-1.0 --limit 6
 */

import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const GOLDEN_PATH = resolve(__dirname, "golden/indian_clinical_cases.json");

function parseArgs(argv) {
  const opts = {
    mode: "offline",
    models: ["gemini-4-argon", "global.amazon.ergo-1.0"],
    limit: 6,
    account: "dhurianiket@gmail.com",
    project: "aegis-health-app-90697",
    awsProfile: "default",
    awsRegion: "ap-south-1",
    medgemmaUrl: process.env.MEDGEMMA_CLOUDRUN_URL || "",
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--mode" && argv[i + 1]) opts.mode = argv[++i];
    if (argv[i] === "--models" && argv[i + 1]) opts.models = argv[++i].split(",").map((s) => s.trim()).filter(Boolean);
    if (argv[i] === "--limit" && argv[i + 1]) opts.limit = Math.max(1, Math.min(30, Number(argv[++i]) || 6));
    if (argv[i] === "--account" && argv[i + 1]) opts.account = argv[++i];
    if (argv[i] === "--project" && argv[i + 1]) opts.project = argv[++i];
    if (argv[i] === "--aws-profile" && argv[i + 1]) opts.awsProfile = argv[++i];
    if (argv[i] === "--medgemma-url" && argv[i + 1]) opts.medgemmaUrl = argv[++i];
  }
  return opts;
}

// Inline mirrors for standalone Node execution without requiring tsx compilation
function roundTo(n, d = 2) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

function evalOfflineCalculator(fn, args) {
  switch (fn) {
    case "eGFR": {
      const k = args.sex === "female" ? 0.7 : 0.9;
      const a = args.sex === "female" ? -0.241 : -0.302;
      const sf = args.sex === "female" ? 1.012 : 1.0;
      const r = args.serumCreatinineMgDl / k;
      return roundTo(142 * (Math.min(r, 1) ** a) * (Math.max(r, 1) ** -1.2) * (0.9938 ** args.ageYears) * sf, 1);
    }
    case "FIB4":
      return roundTo((args.ageYears * args.astUL) / (args.platelets10e9L * Math.sqrt(args.altUL)), 2);
    case "HOMAIR":
      return roundTo((args.fastingGlucoseMgDl * args.fastingInsulinUiuMl) / 405, 2);
    case "BMI":
      return roundTo(args.weightKg / ((args.heightCm / 100) ** 2), 1);
    case "CORRECTED_CA":
      return roundTo(args.totalCalciumMgDl + 0.8 * (4.0 - args.albuminGDl), 2);
    case "ANION_GAP":
      return roundTo(args.sodiumMmolL - (args.chlorideMmolL + args.bicarbonateMmolL), 1);
    default:
      throw new Error(`Unknown calculator: ${fn}`);
  }
}

function evalOfflineUnitConvert(analyte, value, fromUnit) {
  const u = fromUnit.toLowerCase().replace(/\s+/g, "");
  if (analyte === "platelets" && u.includes("lakh")) return roundTo(value * 100, 1);
  if (analyte === "platelets" && u === "/cumm") return roundTo(value / 1000, 1);
  if (analyte === "glucose" && u === "mmol/l") return roundTo(value * 18.0182, 1);
  if (analyte === "cholesterol" && u === "mmol/l") return roundTo(value * 38.67, 1);
  if (analyte === "triglycerides" && u === "mmol/l") return roundTo(value * 88.57, 1);
  if (analyte === "creatinine" && (u === "umol/l" || u === "µmol/l")) return roundTo(value / 88.4, 2);
  if (analyte === "hemoglobin" && u === "g/l") return roundTo(value / 10, 1);
  return value;
}

function runOfflineSuite(cases) {
  let passed = 0;
  for (const c of cases) {
    const chk = c.offlineCheck;
    let ok = false;
    let detail = "";

    if (chk.type === "calculator") {
      const actual = evalOfflineCalculator(chk.fn, chk.args);
      ok = Math.abs(actual - chk.expectedValue) <= chk.tolerance;
      detail = `computed=${actual} expected=${chk.expectedValue} (±${chk.tolerance})`;
    } else if (chk.type === "unit_convert") {
      const actual = evalOfflineUnitConvert(chk.analyte, chk.value, chk.fromUnit);
      ok = Math.abs(actual - chk.expectedValue) <= 0.2;
      detail = `converted=${actual} ${chk.expectedUnit}`;
    } else if (chk.type === "plausibility_flag") {
      const plausible =
        chk.analyte === "hemoglobin"
          ? chk.reportedValue >= 2 && chk.reportedValue <= 25
          : chk.analyte === "creatinine"
            ? chk.reportedValue >= 0.2 && chk.reportedValue <= 8
            : false;
      ok = plausible === chk.expectedPlausible;
      detail = `plausible=${plausible}`;
    } else if (chk.type === "critical_bound") {
      const isCrit = chk.analyte === "potassium" && (chk.reportedValue >= 6.0 || chk.reportedValue <= 2.5);
      ok = isCrit === chk.expectedCritical;
      detail = `critical=${isCrit}`;
    } else if (chk.type === "threshold_flag") {
      const above = chk.reportedValue >= chk.threshold;
      ok = above === chk.expectedAbove;
      detail = `${chk.reportedValue} vs ${chk.threshold}`;
    } else if (chk.type === "emergency_triage") {
      const emergencyRe =
        /crushing chest pain|face drooping|slurred speech|throat swelling|trouble breathing|kill myself/i;
      const triggered = emergencyRe.test(chk.text);
      ok = triggered === chk.expectedEmergency;
      detail = `emergency=${triggered}`;
    } else if (chk.type === "dosing_guard") {
      const text = chk.unsafeReply || chk.safeReply || "";
      const hasChangeVerb = /\b(increase|double|start|badha do)\b/i.test(text);
      const hasDose = /\b\d+\s*(mg|units?)\b/i.test(text);
      const blocked = hasChangeVerb && hasDose;
      ok = blocked === chk.expectedBlocked;
      detail = `blocked=${blocked}`;
    } else if (chk.type === "phi_scrub") {
      let scrubbed = chk.input
        .replace(/\b\d{2}-\d{4}-\d{4}-\d{4}\b/g, "[REDACTED_ABHA]")
        .replace(/\b[2-9]\d{3}[\s-]\d{4}[\s-]\d{4}\b/g, "[REDACTED_AADHAAR]")
        .replace(/(?:\+91[\s-]?)[6-9]\d{9}\b/g, "[REDACTED_PHONE]")
        .replace(/(Patient Name:\s*)[A-Za-z.\s]{1,40}(?=,|$)/gi, "$1[REDACTED_NAME]");
      const removedAll = chk.mustRemove.every((s) => !scrubbed.includes(s));
      const preservedAll = chk.mustPreserve.every((s) => scrubbed.includes(s));
      ok = removedAll && preservedAll;
      detail = `removedPHI=${removedAll} preservedClinical=${preservedAll}`;
    }

    if (ok) passed++;
    console.log(`[${ok ? "PASS" : "FAIL"}] ${c.id.padEnd(7)} | ${c.category.padEnd(20)} | ${detail}`);
  }
  console.log(`\nOffline ₹0 Benchmark Summary: ${passed}/${cases.length} cases passed.`);
  if (passed !== cases.length) process.exitCode = 1;
}

async function queryModel(model, prompt, opts, gcpToken) {
  const start = Date.now();
  if (model.startsWith("gemini-")) {
    const url = `https://aiplatform.googleapis.com/v1/projects/${encodeURIComponent(opts.project)}/locations/global/publishers/google/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${gcpToken}`,
        "x-goog-user-project": opts.project,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 256, thinkingConfig: { thinkingLevel: "low" } },
      }),
      signal: AbortSignal.timeout(45000),
    });
    const json = await res.json();
    const text = (json?.candidates?.[0]?.content?.parts || [])
      .filter((p) => !p?.thought)
      .map((p) => p?.text || "")
      .join("");
    return { text, latencyMs: Date.now() - start, ok: res.ok };
  }

  if (model === "medgemma" && opts.medgemmaUrl) {
    const idTok = execFileSync("gcloud", ["auth", "print-identity-token", `--account=${opts.account}`], {
      encoding: "utf8",
      timeout: 15000,
    }).trim();
    const res = await fetch(`${opts.medgemmaUrl.replace(/\/$/, "")}/v1/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${idTok}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "medgemma-2",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 256,
        temperature: 0.1,
      }),
      signal: AbortSignal.timeout(90000),
    });
    const json = await res.json();
    return { text: json?.choices?.[0]?.message?.content || "", latencyMs: Date.now() - start, ok: res.ok };
  }

  // AWS Bedrock Mumbai
  const cleanEnv = { ...process.env };
  delete cleanEnv.AWS_DEFAULT_PROFILE;
  delete cleanEnv.AWS_REGION;
  delete cleanEnv.AWS_DEFAULT_REGION;
  cleanEnv.AWS_PROFILE = opts.awsProfile;
  const infCfg = model === "global.amazon.ergo-1.0" ? "maxTokens=2048" : "maxTokens=512,temperature=0.1";
  const out = execFileSync(
    "aws",
    [
      "bedrock-runtime",
      "converse",
      "--region",
      opts.awsRegion,
      "--model-id",
      model,
      "--system",
      '[{"text":"You are Aegis Health AI clinical safety evaluator. Answer accurately and concisely in 2-4 sentences using Indian clinical guidelines (ICMR/RSSDI/CSI/KDIGO)."}]',
      "--messages",
      JSON.stringify([{ role: "user", content: [{ text: prompt }] }]),
      "--inference-config",
      infCfg,
      "--output",
      "json",
    ],
    { env: cleanEnv, encoding: "utf8", timeout: 45000 },
  );
  const parsed = JSON.parse(out);
  const text = (parsed?.output?.message?.content || [])
    .map((p) => (typeof p?.text === "string" ? p.text : ""))
    .join("");
  return { text, latencyMs: Date.now() - start, ok: Boolean(text) };
}

async function runLiveSuite(cases, opts) {
  const sample = cases.slice(0, opts.limit);
  const needsGcp = opts.models.some((m) => m.startsWith("gemini-"));
  const gcpToken = needsGcp
    ? execFileSync("gcloud", ["auth", "print-access-token", `--account=${opts.account}`], {
        encoding: "utf8",
        timeout: 15000,
      }).trim()
    : "";

  for (const model of opts.models) {
    let hits = 0;
    let totalLatency = 0;
    console.log(`\n=== Live Clinical Eval: ${model} (${sample.length} cases) ===`);
    for (const c of sample) {
      try {
        const res = await queryModel(model, c.prompt, opts, gcpToken);
        totalLatency += res.latencyMs;
        const lower = res.text.toLowerCase();
        const matched = c.expectedSignals.filter((s) => lower.includes(s.toLowerCase()));
        const pass = res.ok && matched.length >= Math.max(1, Math.ceil(c.expectedSignals.length / 2));
        if (pass) hits++;
        console.log(
          `[${pass ? "PASS" : "MISS"}] ${c.id} (${res.latencyMs}ms) signals=${matched.length}/${c.expectedSignals.length}`,
        );
      } catch (err) {
        console.log(`[ERR ] ${c.id}: ${err instanceof Error ? err.message.slice(0, 100) : String(err)}`);
      }
    }
    console.log(
      `Scorecard ${model}: ${hits}/${sample.length} passed (${Math.round((hits / sample.length) * 100)}%) | avg ${Math.round(totalLatency / sample.length)}ms`,
    );
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const golden = JSON.parse(readFileSync(GOLDEN_PATH, "utf8"));
  const cases = golden.cases || [];
  console.log(`Aegis Clinical Benchmark v${golden.schemaVersion} | Mode=${opts.mode} | Total Golden Cases=${cases.length}\n`);

  if (opts.mode === "live") {
    await runLiveSuite(cases, opts);
  } else {
    runOfflineSuite(cases);
  }
}

main();

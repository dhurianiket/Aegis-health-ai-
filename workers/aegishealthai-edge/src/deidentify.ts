/**
 * Server-Side Indian Clinical PHI De-Identification (`asia-south1` / Edge)
 *
 * Scrubs directly identifiable PHI (Aadhaar, ABHA ID, PAN, +91 phone numbers,
 * emails, labeled patient names/UHID/MRN/DOB, and Indian PIN codes) BEFORE any
 * free-text clinical string leaves India (e.g. for Amazon Comprehend Medical in us-east-1).
 *
 * Layered defense:
 * 1. Deterministic regex scrubber (always-on, < 1 ms CPU, zero external dependency).
 * 2. Optional Google Cloud DLP (`asia-south1`) when enabled on the GCP project.
 * 3. Optional NVIDIA NIM `fastino/gliner2-pii` ($0 Inception) for high-recall name/address redaction.
 */

import { isPlainObject } from "./payloadSecurity";

export const MAX_DEID_TEXT_CHARS = 12_000;

export interface DeidentificationResult {
  deidentifiedText: string;
  redactionCount: number;
  redactedCategories: string[];
  enginesUsed: string[];
}

export interface ValidatedDeidPayload {
  text: string;
  useCloudDeid: boolean;
}

export function validateDeidPayload(
  raw: unknown,
): { ok: true; data: ValidatedDeidPayload } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: "Payload must be a JSON object" };
  }
  const text = typeof raw.text === "string" ? raw.text.trim() : "";
  if (!text) {
    return { ok: false, error: "text is required" };
  }
  if (text.length > MAX_DEID_TEXT_CHARS) {
    return { ok: false, error: `text exceeds maximum length of ${MAX_DEID_TEXT_CHARS} characters` };
  }
  return {
    ok: true,
    data: {
      text,
      useCloudDeid: raw.useCloudDeid !== false,
    },
  };
}

const DETERMINISTIC_RULES: ReadonlyArray<{ category: string; pattern: RegExp; replacement: string }> = [
  // ABHA 14-digit Health ID (XX-XXXX-XXXX-XXXX)
  { category: "ABHA_ID", pattern: /\b\d{2}-\d{4}-\d{4}-\d{4}\b/g, replacement: "[REDACTED_ABHA]" },
  // Aadhaar 12-digit number (spaced or hyphenated or raw preceded by Aadhaar label)
  { category: "AADHAAR", pattern: /\b[2-9]\d{3}[\s-]\d{4}[\s-]\d{4}\b/g, replacement: "[REDACTED_AADHAAR]" },
  {
    category: "AADHAAR",
    pattern: /(\baadhaar\s*(?:no\.?|number|#|:)?\s*)[2-9]\d{11}\b/gi,
    replacement: "$1[REDACTED_AADHAAR]",
  },
  // Indian PAN card
  { category: "PAN", pattern: /\b[A-Z]{5}\d{4}[A-Z]\b/g, replacement: "[REDACTED_PAN]" },
  // Email addresses
  { category: "EMAIL", pattern: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, replacement: "[REDACTED_EMAIL]" },
  // Indian mobile numbers (+91 / 91 / 10-digit starting 6-9)
  { category: "PHONE", pattern: /(?:\+91[\s-]?|(?<!\d)91[\s-])[6-9]\d{9}\b/g, replacement: "[REDACTED_PHONE]" },
  {
    category: "PHONE",
    pattern: /(\b(?:phone|mobile|mob|tel|contact)\s*(?:no\.?|number|#|:)?\s*)[6-9]\d{9}\b/gi,
    replacement: "$1[REDACTED_PHONE]",
  },
  // Labeled Patient Name / Doctor Name / UHID / MRN / DOB / Address
  {
    category: "PATIENT_NAME",
    pattern: /(\b(?:patient\s*name|name\s*of\s*patient|pt\.?\s*name)\s*[:\-]\s*)(?:Mr\.?|Mrs\.?|Ms\.?|Shri|Smt\.?)?\s*[A-Za-z][A-Za-z.\s]{1,45}(?=[,\n;]|$)/gi,
    replacement: "$1[REDACTED_NAME]",
  },
  {
    category: "RECORD_ID",
    pattern: /(\b(?:uhid|mrn|patient\s*id|reg\.?\s*no\.?|lab\s*id)\s*[:\-#]?\s*)[A-Za-z0-9/_-]{4,32}\b/gi,
    replacement: "$1[REDACTED_ID]",
  },
  {
    category: "DOB",
    pattern: /(\b(?:dob|date\s*of\s*birth|d\.o\.b\.?)\s*[:\-]\s*)\d{1,4}[/\-.]\d{1,2}[/\-.]\d{2,4}\b/gi,
    replacement: "$1[REDACTED_DOB]",
  },
  {
    category: "PINCODE",
    pattern: /(\b(?:pin\s*code|pincode|pin)\s*[:\-]?\s*)[1-9]\d{5}\b/gi,
    replacement: "$1[REDACTED_PIN]",
  },
];

/**
 * Fast, deterministic Indian clinical PHI scrubber that preserves clinical findings,
 * biomarker values, reference ranges, and drug names.
 */
export function scrubIndianClinicalPhiDeterministic(input: string): {
  text: string;
  count: number;
  categories: string[];
} {
  let out = input.slice(0, MAX_DEID_TEXT_CHARS);
  let count = 0;
  const categories = new Set<string>();

  for (const rule of DETERMINISTIC_RULES) {
    const matches = out.match(rule.pattern);
    if (matches && matches.length > 0) {
      count += matches.length;
      categories.add(rule.category);
      out = out.replace(rule.pattern, rule.replacement);
    }
  }

  return {
    text: out,
    count,
    categories: Array.from(categories),
  };
}

/**
 * Optional Google Cloud Sensitive Data Protection (DLP) de-identification in `asia-south1`.
 * Fails open cleanly to deterministic + GLiNER layers if DLP API is not enabled.
 */
async function tryGcpRegionalDeidentify(params: {
  text: string;
  projectId: string;
  location: string;
  accessToken: string;
  signal?: AbortSignal;
}): Promise<{ ok: true; text: string; count: number } | { ok: false }> {
  const endpoint = `https://dlp.googleapis.com/v2/projects/${encodeURIComponent(params.projectId)}/locations/${encodeURIComponent(params.location)}/content:deidentify`;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.accessToken}`,
        "x-goog-user-project": params.projectId,
      },
      body: JSON.stringify({
        item: { value: params.text },
        inspectConfig: {
          infoTypes: [
            { name: "PERSON_NAME" },
            { name: "PHONE_NUMBER" },
            { name: "EMAIL_ADDRESS" },
            { name: "INDIA_AADHAAR_INDIVIDUAL" },
            { name: "INDIA_PAN_INDIVIDUAL" },
            { name: "STREET_ADDRESS" },
          ],
          minLikelihood: "LIKELY",
        },
        deidentifyConfig: {
          infoTypeTransformations: {
            transformations: [
              {
                primitiveTransformation: {
                  replaceWithInfoTypeConfig: {},
                },
              },
            ],
          },
        },
      }),
      signal: params.signal,
    });
    if (!res.ok) return { ok: false };
    const json = (await res.json()) as {
      item?: { value?: string };
      overview?: { transformationSummaries?: Array<{ results?: Array<{ count?: string | number }> }> };
    };
    const deidText = json.item?.value;
    if (typeof deidText !== "string") return { ok: false };
    let count = 0;
    for (const summary of json.overview?.transformationSummaries || []) {
      for (const r of summary.results || []) {
        count += Number(r.count || 0);
      }
    }
    return { ok: true, text: deidText, count };
  } catch {
    return { ok: false };
  }
}

/**
 * Optional NVIDIA NIM `fastino/gliner2-pii` ($0 Inception) second-pass PII redactor.
 * Only redacts explicit person/address/phone/email spans while preserving medical terminology.
 */
async function tryNimGlinerPiiScrub(params: {
  text: string;
  nimApiKey: string;
  signal?: AbortSignal;
}): Promise<{ ok: true; text: string; count: number } | { ok: false }> {
  try {
    const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.nimApiKey}`,
      },
      body: JSON.stringify({
        model: "fastino/gliner2-pii",
        messages: [
          {
            role: "system",
            content:
              "Extract ONLY direct personal identifiers (person names, street addresses, phone numbers, government IDs, emails) from the clinical text as JSON {\"spans\": [\"exact substring\"]}. NEVER include diagnoses, symptoms, medications, lab test names, or clinical numbers.",
          },
          { role: "user", content: params.text.slice(0, 4000) },
        ],
        temperature: 0,
        max_tokens: 512,
      }),
      signal: params.signal,
    });
    if (!res.ok) return { ok: false };
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = json.choices?.[0]?.message?.content || "";
    const jsonMatch = /\{[\s\S]*\}/.exec(rawContent);
    if (!jsonMatch) return { ok: false };
    const parsed = JSON.parse(jsonMatch[0]) as { spans?: unknown };
    if (!Array.isArray(parsed.spans)) return { ok: false };

    let scrubbed = params.text;
    let count = 0;
    for (const span of parsed.spans) {
      if (typeof span !== "string") continue;
      const trimmed = span.trim();
      if (trimmed.length < 3 || trimmed.length > 80) continue;
      if (trimmed.startsWith("[REDACTED")) continue;
      const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(escaped, "g");
      const hits = scrubbed.match(re);
      if (hits && hits.length > 0) {
        scrubbed = scrubbed.replace(re, "[REDACTED_PII]");
        count += hits.length;
      }
    }
    return { ok: true, text: scrubbed, count };
  } catch {
    return { ok: false };
  }
}

/**
 * Full multi-layer server-side PHI de-identification pipeline.
 */
export async function deidentifyClinicalText(params: {
  text: string;
  gcpProjectId?: string;
  gcpLocation?: string;
  gcpAccessToken?: string;
  nimApiKey?: string;
  useCloudDeid?: boolean;
  signal?: AbortSignal;
}): Promise<DeidentificationResult> {
  const det = scrubIndianClinicalPhiDeterministic(params.text);
  let currentText = det.text;
  let totalCount = det.count;
  const categories = new Set<string>(det.categories);
  const enginesUsed = ["aegis-india-phi-deterministic"];

  if (params.useCloudDeid !== false && params.gcpAccessToken && params.gcpProjectId) {
    const dlp = await tryGcpRegionalDeidentify({
      text: currentText,
      projectId: params.gcpProjectId,
      location: params.gcpLocation || "asia-south1",
      accessToken: params.gcpAccessToken,
      signal: params.signal,
    });
    if (dlp.ok) {
      currentText = dlp.text;
      totalCount += dlp.count;
      if (dlp.count > 0) categories.add("CLOUD_DLP_PHI");
      enginesUsed.push("gcp-dlp-asia-south1");
    }
  }

  if (params.useCloudDeid !== false && params.nimApiKey) {
    const gliner = await tryNimGlinerPiiScrub({
      text: currentText,
      nimApiKey: params.nimApiKey,
      signal: params.signal,
    });
    if (gliner.ok) {
      currentText = gliner.text;
      totalCount += gliner.count;
      if (gliner.count > 0) categories.add("GLINER2_PII");
      enginesUsed.push("nim-gliner2-pii");
    }
  }

  return {
    deidentifiedText: currentText,
    redactionCount: totalCount,
    redactedCategories: Array.from(categories),
    enginesUsed,
  };
}

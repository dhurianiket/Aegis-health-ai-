/**
 * Amazon Comprehend Medical Ontology Normalization Adapter (`POST /api/clinical/normalize-codes`)
 *
 * Uses zero-dependency Web Crypto AWS SigV4 signing (compatible with Cloudflare Workers Free
 * 10 ms CPU budget) to invoke Amazon Comprehend Medical (`us-east-1`, covered by AWS Activate credits):
 * - `InferSNOMEDCT` -> `http://snomed.info/sct`
 * - `InferICD10CM`  -> `http://hl7.org/fhir/sid/icd-10-cm`
 * - `InferRxNorm`   -> `http://www.nlm.nih.gov/research/umls/rxnorm`
 *
 * Security Invariant: Input text is ALWAYS scrubbed via `deidentifyClinicalText()` BEFORE
 * any characters are transmitted to `us-east-1`.
 */

import { isPlainObject } from "./payloadSecurity";
import { deidentifyClinicalText } from "./deidentify";

export const DEFAULT_COMPREHEND_REGION = "us-east-1";
export const MAX_NORMALIZE_TEXT_CHARS = 2_000;

export type ClinicalOntologySystem = "snomed" | "icd10" | "rxnorm";

const ALLOWED_SYSTEMS = new Set<ClinicalOntologySystem>(["snomed", "icd10", "rxnorm"]);

export interface ValidatedNormalizeCodesPayload {
  text: string;
  systems: ClinicalOntologySystem[];
}

export interface NormalizedClinicalConcept {
  text: string;
  code: string;
  description: string;
  score: number;
  category: string;
  system: string;
}

export interface ClinicalOntologyNormalizationResult {
  snomed: NormalizedClinicalConcept[];
  icd10: NormalizedClinicalConcept[];
  rxnorm: NormalizedClinicalConcept[];
  deidentification: {
    redactionCount: number;
    redactedCategories: string[];
    enginesUsed: string[];
  };
  region: string;
}

export function validateNormalizeCodesPayload(
  raw: unknown,
): { ok: true; data: ValidatedNormalizeCodesPayload } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: "Payload must be a JSON object" };
  }
  const text = typeof raw.text === "string" ? raw.text.trim() : "";
  if (!text) {
    return { ok: false, error: "text is required" };
  }
  if (text.length > MAX_NORMALIZE_TEXT_CHARS) {
    return {
      ok: false,
      error: `text exceeds maximum length of ${MAX_NORMALIZE_TEXT_CHARS} characters for ontology normalization`,
    };
  }

  let systems: ClinicalOntologySystem[] = ["snomed", "icd10", "rxnorm"];
  if (raw.systems !== undefined) {
    if (!Array.isArray(raw.systems) || raw.systems.length === 0 || raw.systems.length > 3) {
      return { ok: false, error: "systems must be a non-empty array of snomed, icd10, rxnorm" };
    }
    const filtered: ClinicalOntologySystem[] = [];
    for (const s of raw.systems) {
      if (typeof s !== "string" || !ALLOWED_SYSTEMS.has(s as ClinicalOntologySystem)) {
        return { ok: false, error: `Unsupported ontology system "${String(s)}"` };
      }
      if (!filtered.includes(s as ClinicalOntologySystem)) {
        filtered.push(s as ClinicalOntologySystem);
      }
    }
    systems = filtered;
  }

  return { ok: true, data: { text, systems } };
}

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

async function sha256Hex(message: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(message));
  return toHex(hash);
}

async function hmacSha256(key: ArrayBuffer | Uint8Array, message: string): Promise<ArrayBuffer> {
  const rawKey = key instanceof Uint8Array ? key : new Uint8Array(key);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    rawKey,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message));
}

/**
 * Pure Web Crypto AWS SigV4 header builder for JSON RPC endpoints (Comprehend Medical).
 */
export async function signAwsSigV4JsonRequest(params: {
  host: string;
  region: string;
  service: string;
  target: string;
  body: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  now?: Date;
}): Promise<Record<string, string>> {
  const now = params.now || new Date();
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const amzDate = `${iso.slice(0, 8)}T${iso.slice(9, 15)}Z`;
  const dateStamp = iso.slice(0, 8);
  const contentType = "application/x-amz-json-1.1";
  const payloadHash = await sha256Hex(params.body);

  const headerPairs: Array<[string, string]> = [
    ["content-type", contentType],
    ["host", params.host],
    ["x-amz-date", amzDate],
    ["x-amz-target", params.target],
  ];
  if (params.sessionToken) {
    headerPairs.push(["x-amz-security-token", params.sessionToken]);
  }
  headerPairs.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalHeaders = headerPairs.map(([k, v]) => `${k}:${v.trim()}\n`).join("");
  const signedHeaders = headerPairs.map(([k]) => k).join(";");

  const canonicalRequest = [
    "POST",
    "/",
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${params.region}/${params.service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = await hmacSha256(new TextEncoder().encode(`AWS4${params.secretAccessKey}`), dateStamp);
  const kRegion = await hmacSha256(kDate, params.region);
  const kService = await hmacSha256(kRegion, params.service);
  const kSigning = await hmacSha256(kService, "aws4_request");
  const signature = toHex(await hmacSha256(kSigning, stringToSign));

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const out: Record<string, string> = {
    "Content-Type": contentType,
    "X-Amz-Date": amzDate,
    "X-Amz-Target": params.target,
    Authorization: authorization,
  };
  if (params.sessionToken) {
    out["X-Amz-Security-Token"] = params.sessionToken;
  }
  return out;
}

interface ComprehendEntity {
  Text?: string;
  Category?: string;
  SNOMEDCTConcepts?: Array<{ Code?: string; Description?: string; Score?: number }>;
  ICD10CMConcepts?: Array<{ Code?: string; Description?: string; Score?: number }>;
  RxNormConcepts?: Array<{ Code?: string; Description?: string; Score?: number }>;
}

async function callComprehendOperation(params: {
  operation: "InferSNOMEDCT" | "InferICD10CM" | "InferRxNorm";
  text: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  signal?: AbortSignal;
}): Promise<{ ok: true; entities: ComprehendEntity[] } | { ok: false; status: number; error: string }> {
  const host = `comprehendmedical.${params.region}.amazonaws.com`;
  const body = JSON.stringify({ Text: params.text });
  const headers = await signAwsSigV4JsonRequest({
    host,
    region: params.region,
    service: "comprehendmedical",
    target: `ComprehendMedical_20181030.${params.operation}`,
    body,
    accessKeyId: params.accessKeyId,
    secretAccessKey: params.secretAccessKey,
    sessionToken: params.sessionToken,
  });

  const res = await fetch(`https://${host}/`, {
    method: "POST",
    headers,
    body,
    signal: params.signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return {
      ok: false,
      status: res.status,
      error: errText.slice(0, 240) || `Comprehend Medical ${params.operation} failed (${res.status})`,
    };
  }

  const parsed = (await res.json()) as { Entities?: ComprehendEntity[] };
  return { ok: true, entities: Array.isArray(parsed.Entities) ? parsed.Entities : [] };
}

function extractTopConcepts(
  entities: ComprehendEntity[],
  key: "SNOMEDCTConcepts" | "ICD10CMConcepts" | "RxNormConcepts",
  systemUri: string,
): NormalizedClinicalConcept[] {
  const seen = new Set<string>();
  const out: NormalizedClinicalConcept[] = [];
  for (const ent of entities) {
    const top = ent[key]?.[0];
    if (!top?.Code || !top?.Description) continue;
    const dedupKey = `${top.Code}:${(ent.Text || "").toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    out.push({
      text: ent.Text || top.Description,
      code: top.Code,
      description: top.Description,
      score: typeof top.Score === "number" ? Number(top.Score.toFixed(4)) : 0,
      category: ent.Category || "MEDICAL_CONDITION",
      system: systemUri,
    });
  }
  return out;
}

/**
 * De-identifies clinical entity text in India/Edge FIRST, then normalizes concepts
 * into SNOMED CT, ICD-10-CM, and RxNorm via Amazon Comprehend Medical.
 */
export async function normalizeClinicalCodesWithComprehend(params: {
  text: string;
  systems: ClinicalOntologySystem[];
  awsAccessKeyId: string;
  awsSecretAccessKey: string;
  awsSessionToken?: string;
  region?: string;
  gcpProjectId?: string;
  gcpLocation?: string;
  gcpAccessToken?: string;
  nimApiKey?: string;
  signal?: AbortSignal;
}): Promise<{ ok: true; data: ClinicalOntologyNormalizationResult } | { ok: false; status: number; error: string }> {
  const region = params.region || DEFAULT_COMPREHEND_REGION;

  // Mandatory PHI de-identification before cross-region ontology lookup
  const deid = await deidentifyClinicalText({
    text: params.text,
    gcpProjectId: params.gcpProjectId,
    gcpLocation: params.gcpLocation,
    gcpAccessToken: params.gcpAccessToken,
    nimApiKey: params.nimApiKey,
    useCloudDeid: true,
    signal: params.signal,
  });

  const safeText = deid.deidentifiedText.slice(0, MAX_NORMALIZE_TEXT_CHARS).trim();
  if (!safeText) {
    return {
      ok: true,
      data: {
        snomed: [],
        icd10: [],
        rxnorm: [],
        deidentification: {
          redactionCount: deid.redactionCount,
          redactedCategories: deid.redactedCategories,
          enginesUsed: deid.enginesUsed,
        },
        region,
      },
    };
  }

  const [snomedRes, icd10Res, rxnormRes] = await Promise.all([
    params.systems.includes("snomed")
      ? callComprehendOperation({
          operation: "InferSNOMEDCT",
          text: safeText,
          region,
          accessKeyId: params.awsAccessKeyId,
          secretAccessKey: params.awsSecretAccessKey,
          sessionToken: params.awsSessionToken,
          signal: params.signal,
        })
      : Promise.resolve({ ok: true as const, entities: [] as ComprehendEntity[] }),
    params.systems.includes("icd10")
      ? callComprehendOperation({
          operation: "InferICD10CM",
          text: safeText,
          region,
          accessKeyId: params.awsAccessKeyId,
          secretAccessKey: params.awsSecretAccessKey,
          sessionToken: params.awsSessionToken,
          signal: params.signal,
        })
      : Promise.resolve({ ok: true as const, entities: [] as ComprehendEntity[] }),
    params.systems.includes("rxnorm")
      ? callComprehendOperation({
          operation: "InferRxNorm",
          text: safeText,
          region,
          accessKeyId: params.awsAccessKeyId,
          secretAccessKey: params.awsSecretAccessKey,
          sessionToken: params.awsSessionToken,
          signal: params.signal,
        })
      : Promise.resolve({ ok: true as const, entities: [] as ComprehendEntity[] }),
  ]);

  if (!snomedRes.ok && !icd10Res.ok && !rxnormRes.ok) {
    const firstErr = !snomedRes.ok ? snomedRes : !icd10Res.ok ? icd10Res : rxnormRes;
    return { ok: false, status: firstErr.status, error: firstErr.error };
  }

  return {
    ok: true,
    data: {
      snomed: snomedRes.ok ? extractTopConcepts(snomedRes.entities, "SNOMEDCTConcepts", "http://snomed.info/sct") : [],
      icd10: icd10Res.ok ? extractTopConcepts(icd10Res.entities, "ICD10CMConcepts", "http://hl7.org/fhir/sid/icd-10-cm") : [],
      rxnorm: rxnormRes.ok
        ? extractTopConcepts(rxnormRes.entities, "RxNormConcepts", "http://www.nlm.nih.gov/research/umls/rxnorm")
        : [],
      deidentification: {
        redactionCount: deid.redactionCount,
        redactedCategories: deid.redactedCategories,
        enginesUsed: deid.enginesUsed,
      },
      region,
    },
  };
}

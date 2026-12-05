/**
 * snomedService.ts — Clinical Ontology Normalization Service (SNOMED CT, ICD-10-CM & RxNorm)
 *
 * Aligned with National Resource Center for EHR Standards (NRCeS India) and HL7 FHIR R4 specs.
 * - Instant local SNOMED CT dictionary for zero-latency offline FHIR generation.
 * - Server-side Amazon Comprehend Medical normalization (`POST /api/clinical/normalize-codes`,
 *   strictly pre-scrubbed by Edge Indian PHI De-Identification) with in-memory deduplication cache
 *   for hospital-grade SNOMED CT, ICD-10-CM, and RxNorm coding.
 */

import { getAuthToken } from '../../lib/authTokenProvider';
import { getEdgeApiBaseUrl } from '../../lib/geminiClient';

export interface SnomedConcept {
  conceptId: string;
  term: string;
  semanticTag: 'finding' | 'disorder' | 'substance' | 'body-structure' | 'procedure';
  category: string;
}

export interface RemoteNormalizedConcept {
  text: string;
  code: string;
  description: string;
  score: number;
  category: string;
  system: string;
}

export interface RemoteOntologyResult {
  snomed: RemoteNormalizedConcept[];
  icd10: RemoteNormalizedConcept[];
  rxnorm: RemoteNormalizedConcept[];
  deidentification?: {
    redactionCount: number;
    redactedCategories: string[];
    enginesUsed: string[];
  };
  region?: string;
}

export const SNOMED_DICTIONARY: Record<string, SnomedConcept> = {
  // Glycemic & Diabetes
  hba1c: { conceptId: '43150009', term: 'Hemoglobin A1c measurement', semanticTag: 'procedure', category: 'Diabetes' },
  glucose_fasting: { conceptId: '166898000', term: 'Fasting blood glucose measurement', semanticTag: 'procedure', category: 'Metabolic' },
  diabetes_t2: { conceptId: '44054006', term: 'Type 2 diabetes mellitus', semanticTag: 'disorder', category: 'Endocrine' },
  prediabetes: { conceptId: '714628002', term: 'Prediabetes', semanticTag: 'finding', category: 'Endocrine' },
  hyperglycemia: { conceptId: '80394007', term: 'Hyperglycemia', semanticTag: 'disorder', category: 'Metabolic' },

  // Cardiovascular & Renal
  hypertension: { conceptId: '38341003', term: 'Essential hypertension', semanticTag: 'disorder', category: 'Cardiovascular' },
  hypercholesterolemia: { conceptId: '271649006', term: 'Hypercholesterolemia', semanticTag: 'disorder', category: 'Cardiovascular' },
  dyslipidemia: { conceptId: '370992007', term: 'Dyslipidemia', semanticTag: 'disorder', category: 'Cardiovascular' },
  creatinine: { conceptId: '70901006', term: 'Serum creatinine test', semanticTag: 'procedure', category: 'Renal' },
  ckd: { conceptId: '709044004', term: 'Chronic kidney disease', semanticTag: 'disorder', category: 'Renal' },

  // Hematology & Nutrition
  anemia: { conceptId: '271737000', term: 'Anemia', semanticTag: 'disorder', category: 'Hematology' },
  hemoglobin: { conceptId: '38082009', term: 'Hemoglobin measurement', semanticTag: 'procedure', category: 'Hematology' },
  vitamin_d_deficiency: { conceptId: '34713006', term: 'Vitamin D deficiency', semanticTag: 'disorder', category: 'Nutrition' },
  vitamin_b12_deficiency: { conceptId: '190634004', term: 'Vitamin B12 deficiency', semanticTag: 'disorder', category: 'Nutrition' },

  // Hepatic, Thyroid & Respiratory
  fatty_liver: { conceptId: '197321007', term: 'Non-alcoholic fatty liver disease', semanticTag: 'disorder', category: 'Hepatic' },
  hypothyroidism: { conceptId: '40930008', term: 'Hypothyroidism', semanticTag: 'disorder', category: 'Thyroid' },
  hyperthyroidism: { conceptId: '34486009', term: 'Hyperthyroidism', semanticTag: 'disorder', category: 'Thyroid' },
  tsh: { conceptId: '166162002', term: 'Thyroid stimulating hormone measurement', semanticTag: 'procedure', category: 'Thyroid' },
  asthma: { conceptId: '195967001', term: 'Asthma', semanticTag: 'disorder', category: 'Respiratory' },
  gerd: { conceptId: '235595009', term: 'Gastroesophageal reflux disease', semanticTag: 'disorder', category: 'Gastrointestinal' },
};

const ONTOLOGY_CACHE_TTL_MS = 15 * 60 * 1000;
const ontologyCache = new Map<string, { expiresAt: number; data: RemoteOntologyResult }>();
let ontologyFetchForTests: typeof fetch | null = null;

/** Test-only: inject fetch mock for `/api/clinical/normalize-codes`. */
export function __setOntologyFetchForTests(fetchImpl: typeof fetch | null): void {
  ontologyFetchForTests = fetchImpl;
  ontologyCache.clear();
}

export function clearOntologyCacheForTests(): void {
  ontologyCache.clear();
}

/**
 * Retrieves the SNOMED CT coding object for a given key, formatted for FHIR CodeableConcepts.
 */
export function getSnomedCoding(key: string) {
  const normalized = key.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const concept = SNOMED_DICTIONARY[normalized] || SNOMED_DICTIONARY[key.toLowerCase()];
  if (!concept) {
    return {
      system: 'http://snomed.info/sct',
      code: '404684003',
      display: 'Clinical finding (finding)',
    };
  }
  return {
    system: 'http://snomed.info/sct',
    code: concept.conceptId,
    display: `${concept.term} (${concept.semanticTag})`,
  };
}

/**
 * Maps a list of clinical condition keys or lab finding names into an array of FHIR CodeableConcepts with SNOMED CT.
 */
export function mapToSnomedCodeableConcepts(items: string[]) {
  return items.map((item) => ({
    coding: [getSnomedCoding(item)],
    text: item,
  }));
}

/**
 * Normalizes short clinical entity strings via Edge `POST /api/clinical/normalize-codes`
 * (Indian PHI De-ID -> Amazon Comprehend Medical SNOMED CT / ICD-10-CM / RxNorm).
 * Results are cached in memory per normalized text+systems key to eliminate repeat API calls.
 */
export async function normalizeClinicalCodesRemote(params: {
  text: string;
  systems?: Array<'snomed' | 'icd10' | 'rxnorm'>;
  signal?: AbortSignal;
}): Promise<RemoteOntologyResult | null> {
  const cleanText = params.text.trim().slice(0, 2000);
  if (!cleanText) return null;

  const systems = params.systems?.length ? params.systems : (['snomed', 'icd10', 'rxnorm'] as const);
  const cacheKey = `${systems.join(',')}:${cleanText.toLowerCase()}`;
  const cached = ontologyCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const fetchImpl = ontologyFetchForTests || fetch;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (!ontologyFetchForTests) {
    const token = await getAuthToken();
    if (!token) return null;
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await fetchImpl(`${getEdgeApiBaseUrl()}/api/clinical/normalize-codes`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        text: cleanText,
        systems: [...systems],
      }),
      signal: params.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as Partial<RemoteOntologyResult>;
    const normalized: RemoteOntologyResult = {
      snomed: Array.isArray(json.snomed) ? json.snomed : [],
      icd10: Array.isArray(json.icd10) ? json.icd10 : [],
      rxnorm: Array.isArray(json.rxnorm) ? json.rxnorm : [],
      deidentification: json.deidentification,
      region: json.region,
    };
    ontologyCache.set(cacheKey, {
      expiresAt: Date.now() + ONTOLOGY_CACHE_TTL_MS,
      data: normalized,
    });
    return normalized;
  } catch {
    return null;
  }
}

/**
 * Builds enriched FHIR CodeableConcepts combining local SNOMED CT dictionary with
 * live Amazon Comprehend Medical SNOMED CT / ICD-10-CM / RxNorm codes when available.
 */
export async function mapToEnrichedCodeableConcepts(
  items: string[],
  options?: { systems?: Array<'snomed' | 'icd10' | 'rxnorm'>; signal?: AbortSignal },
) {
  const cleanedItems = items.map((s) => s.trim()).filter(Boolean);
  if (cleanedItems.length === 0) return [];

  const remote = await normalizeClinicalCodesRemote({
    text: cleanedItems.join('; '),
    systems: options?.systems,
    signal: options?.signal,
  });

  const remoteConcepts = remote ? [...remote.snomed, ...remote.icd10, ...remote.rxnorm] : [];

  return cleanedItems.map((item) => {
    const lowerItem = item.toLowerCase();
    const matched = remoteConcepts.filter(
      (c) =>
        c.text.toLowerCase().includes(lowerItem) ||
        lowerItem.includes(c.text.toLowerCase()) ||
        c.description.toLowerCase().includes(lowerItem),
    );

    const codings: Array<{ system: string; code: string; display: string }> = [];
    const seenCodes = new Set<string>();

    for (const m of matched) {
      const key = `${m.system}|${m.code}`;
      if (seenCodes.has(key)) continue;
      seenCodes.add(key);
      codings.push({
        system: m.system,
        code: m.code,
        display: m.description,
      });
    }

    if (codings.length === 0) {
      codings.push(getSnomedCoding(item));
    }

    return {
      coding: codings,
      text: item,
    };
  });
}

import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  getSnomedCoding,
  normalizeClinicalCodesRemote,
  mapToEnrichedCodeableConcepts,
  __setOntologyFetchForTests,
} from '../snomedService';
import { enrichFhirBundleWithOntologies } from '../fhirService';
import type { FhirBundle } from '../../../types/fhir';

describe('Clinical Ontology Normalization (SNOMED CT, ICD-10-CM & RxNorm)', () => {
  afterEach(() => {
    __setOntologyFetchForTests(null);
    vi.restoreAllMocks();
  });

  it('normalizes clinical terms remotely via Edge and caches identical lookups', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        snomed: [
          {
            text: 'Type 2 diabetes mellitus',
            code: '44054006',
            description: 'Type 2 diabetes mellitus',
            score: 0.99,
            category: 'MEDICAL_CONDITION',
            system: 'http://snomed.info/sct',
          },
        ],
        icd10: [
          {
            text: 'Type 2 diabetes mellitus',
            code: 'E11.9',
            description: 'Type 2 diabetes mellitus without complications',
            score: 0.97,
            category: 'MEDICAL_CONDITION',
            system: 'http://hl7.org/fhir/sid/icd-10-cm',
          },
        ],
        rxnorm: [
          {
            text: 'Metformin',
            code: '6809',
            description: 'metformin',
            score: 0.99,
            category: 'MEDICATION',
            system: 'http://www.nlm.nih.gov/research/umls/rxnorm',
          },
        ],
      }),
    } as unknown as Response);

    __setOntologyFetchForTests(mockFetch as unknown as typeof fetch);

    const first = await normalizeClinicalCodesRemote({ text: 'Type 2 diabetes mellitus on Metformin' });
    const second = await normalizeClinicalCodesRemote({ text: 'Type 2 diabetes mellitus on Metformin' });

    expect(first?.snomed[0]?.code).toBe('44054006');
    expect(first?.icd10[0]?.code).toBe('E11.9');
    expect(first?.rxnorm[0]?.code).toBe('6809');
    expect(second).toEqual(first);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('maps enriched CodeableConcepts and enriches FHIR R4 bundles without dropping existing codings', async () => {
    __setOntologyFetchForTests(
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          snomed: [
            {
              text: 'Hypertension',
              code: '38341003',
              description: 'Essential hypertension',
              score: 0.98,
              category: 'MEDICAL_CONDITION',
              system: 'http://snomed.info/sct',
            },
          ],
          icd10: [
            {
              text: 'Hypertension',
              code: 'I10',
              description: 'Essential (primary) hypertension',
              score: 0.96,
              category: 'MEDICAL_CONDITION',
              system: 'http://hl7.org/fhir/sid/icd-10-cm',
            },
          ],
          rxnorm: [],
        }),
      } as unknown as Response),
    );

    const concepts = await mapToEnrichedCodeableConcepts(['Hypertension']);
    expect(concepts[0].coding).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ system: 'http://snomed.info/sct', code: '38341003' }),
        expect.objectContaining({ system: 'http://hl7.org/fhir/sid/icd-10-cm', code: 'I10' }),
      ]),
    );

    const sampleBundle = {
      resourceType: 'Bundle',
      type: 'collection',
      entry: [
        {
          resource: {
            resourceType: 'Condition',
            id: 'cond-1',
            code: {
              coding: [getSnomedCoding('hypertension')],
              text: 'Hypertension',
            },
          },
        },
      ],
    } as unknown as FhirBundle;

    const enriched = await enrichFhirBundleWithOntologies(sampleBundle);
    const codings = (enriched.entry?.[0]?.resource as any)?.code?.coding || [];
    expect(codings.some((c: any) => c.code === 'I10')).toBe(true);
  });
});

import { describe, it, expect } from 'vitest';
import {
  HEALTH_IQ_QUIZ,
  ORGAN_KNOWLEDGE,
  getOrganKnowledgeByMarkerId,
} from '../organKnowledge';
import { ATLAS_LANGUAGES, BODY_ATLAS_MARKERS } from '../bodyAtlasData';
import { ANATOMICAL_ORGAN_MAP } from '../../../lib/three/anatomy';

describe('organKnowledge educational content integrity', () => {
  it('covers every sample blood marker with valid NIH meshes, 3 languages, and authoritative source URLs', () => {
    const validMeshes = new Set(Object.keys(ANATOMICAL_ORGAN_MAP));
    const langs = ATLAS_LANGUAGES.map((l) => l.code);

    for (const marker of BODY_ATLAS_MARKERS) {
      const entry = getOrganKnowledgeByMarkerId(marker.id);
      expect(entry.markerId).toBe(marker.id);
      expect(validMeshes.has(entry.primaryMesh)).toBe(true);
      expect(entry.facts.length).toBeGreaterThanOrEqual(3);
      expect(entry.relatedTests.length).toBeGreaterThanOrEqual(3);
      expect(entry.source.label.length).toBeGreaterThan(5);
      expect(entry.source.url).toMatch(/^https:\/\/(www\.)?(niddk\.nih\.gov|nhlbi\.nih\.gov|medlineplus\.gov)/);

      for (const lang of langs) {
        expect(entry.organName[lang].trim().length).toBeGreaterThan(2);
        expect(entry.whatItDoes[lang].trim().length).toBeGreaterThan(15);
        expect(entry.whatAffectsIt[lang].length).toBeGreaterThanOrEqual(3);
        for (const fact of entry.facts) {
          expect(fact[lang].trim().length).toBeGreaterThan(15);
          expect(fact[lang]).not.toMatch(/AI\s*Doctor|prescrib(e|ing)/i);
        }
      }
    }
    expect(ORGAN_KNOWLEDGE.length).toBe(BODY_ATLAS_MARKERS.length);
  });

  it('has valid interactive quiz questions pointing to real marker IDs', () => {
    const validIds = new Set(BODY_ATLAS_MARKERS.map((m) => m.id));
    expect(HEALTH_IQ_QUIZ.length).toBeGreaterThanOrEqual(3);
    for (const q of HEALTH_IQ_QUIZ) {
      expect(validIds.has(q.targetMarkerId)).toBe(true);
      expect(q.options.some((o) => o.id === q.targetMarkerId)).toBe(true);
    }
  });
});

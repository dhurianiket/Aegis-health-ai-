import { describe, it, expect } from 'vitest';
import {
  ATLAS_LANGUAGES,
  BODY_ATLAS_MARKERS,
  buildSpokenExplanation,
  findMarkerByMeshName,
  getMarkerById,
} from '../bodyAtlasData';
import { ANATOMICAL_ORGAN_MAP } from '../../../lib/three/anatomy';

describe('bodyAtlasData', () => {
  it('maps every sample lab marker to valid NIH anatomy GLB mesh names', () => {
    expect(BODY_ATLAS_MARKERS.length).toBeGreaterThanOrEqual(5);
    const validMeshes = new Set(Object.keys(ANATOMICAL_ORGAN_MAP));

    for (const marker of BODY_ATLAS_MARKERS) {
      expect(marker.meshNames.length).toBeGreaterThan(0);
      for (const meshName of marker.meshNames) {
        expect(validMeshes.has(meshName)).toBe(true);
      }
    }
  });

  it('provides educational EN, HI, and MR copy plus audio paths without diagnostic claims', () => {
    const langCodes = ATLAS_LANGUAGES.map((l) => l.code);
    expect(langCodes).toEqual(['en', 'hi', 'mr']);

    for (const marker of BODY_ATLAS_MARKERS) {
      for (const lang of langCodes) {
        const localized = marker.copy[lang];
        expect(localized.organTitle.trim().length).toBeGreaterThan(2);
        expect(localized.headline.trim().length).toBeGreaterThan(4);
        expect(localized.plainSummary.trim().length).toBeGreaterThan(20);
        expect(localized.askDoctor.trim().length).toBeGreaterThan(15);
        expect(marker.audioSrc[lang]).toBe(`/audio/landing/${marker.id}-${lang}.mp3`);

        const spoken = buildSpokenExplanation(marker, lang);
        expect(spoken).not.toMatch(/AI\s*Doctor|diagnos(e|is)\s+you|prescrib(e|ing)/i);
      }
    }
  });

  it('resolves markers by id and by 3D mesh click cleanly', () => {
    expect(getMarkerById('hba1c').meshNames).toContain('pancreas');
    expect(findMarkerByMeshName('liver')?.id).toBe('alt');
    expect(findMarkerByMeshName('kidney_left')?.id).toBe('creatinine');
    expect(findMarkerByMeshName('heart')?.id).toBe('ldl');
    expect(findMarkerByMeshName('nonexistent')).toBeUndefined();
  });
});

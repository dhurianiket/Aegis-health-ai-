import { describe, it, expect } from 'vitest';
import { detectGraphicsTier } from '../useGraphicsTier';

describe('detectGraphicsTier', () => {
  it('returns 1 (lightweight 3D, never 2D) when prefers-reduced-motion is enabled on WebGL devices', () => {
    expect(
      detectGraphicsTier({
        prefersReducedMotion: true,
        hardwareConcurrency: 12,
        deviceMemory: 16,
        webglSupported: true,
      }),
    ).toBe(1);
  });

  it('returns 1 (lightweight 3D) when Save-Data or slow 2G connection is active on WebGL devices', () => {
    expect(detectGraphicsTier({ saveData: true, webglSupported: true })).toBe(1);
    expect(detectGraphicsTier({ effectiveType: '2g', webglSupported: true })).toBe(1);
    expect(detectGraphicsTier({ effectiveType: 'slow-2g', webglSupported: true })).toBe(1);
  });

  it('returns 0 only when WebGL is unavailable', () => {
    expect(
      detectGraphicsTier({
        prefersReducedMotion: false,
        hardwareConcurrency: 8,
        deviceMemory: 8,
        webglSupported: false,
      }),
    ).toBe(0);
  });

  it('returns 1 on constrained memory, low CPU cores, or 3G network', () => {
    expect(
      detectGraphicsTier({
        prefersReducedMotion: false,
        hardwareConcurrency: 4,
        deviceMemory: 8,
        webglSupported: true,
      }),
    ).toBe(1);

    expect(
      detectGraphicsTier({
        prefersReducedMotion: false,
        hardwareConcurrency: 8,
        deviceMemory: 4,
        webglSupported: true,
      }),
    ).toBe(1);

    expect(
      detectGraphicsTier({
        prefersReducedMotion: false,
        hardwareConcurrency: 8,
        deviceMemory: 8,
        effectiveType: '3g',
        webglSupported: true,
      }),
    ).toBe(1);
  });

  it('returns 2 on capable desktop or flagship mobile devices', () => {
    expect(
      detectGraphicsTier({
        prefersReducedMotion: false,
        hardwareConcurrency: 8,
        deviceMemory: 8,
        effectiveType: '4g',
        saveData: false,
        webglSupported: true,
      }),
    ).toBe(2);
  });
});

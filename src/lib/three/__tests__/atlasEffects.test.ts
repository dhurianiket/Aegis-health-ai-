import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  computeBreathScale,
  computeCardiacPulse,
  projectWorldToScreen,
} from '../atlasEffects';
import {
  ANATOMICAL_ORGAN_MAP,
  NIH_ANATOMY_GLB_PATH,
  extractNormalizedGeometry,
  getAnatomyGlbPaths,
} from '../anatomy';

describe('atlasEffects & anatomy v3 immutable asset', () => {
  it('points to the versioned v3 meshopt-compressed Male & Female NIH anatomy GLBs with uncompressed fallbacks', () => {
    expect(NIH_ANATOMY_GLB_PATH).toBe('/models/nih-human-anatomy-male.v3.glb');
    expect(getAnatomyGlbPaths('male')).toEqual({
      compressed: '/models/nih-human-anatomy-male.v3.glb',
      fallback: '/models/nih-human-anatomy-male.v3.raw.glb',
    });
    expect(getAnatomyGlbPaths('female')).toEqual({
      compressed: '/models/nih-human-anatomy-female.v3.glb',
      fallback: '/models/nih-human-anatomy-female.v3.raw.glb',
    });
    expect(ANATOMICAL_ORGAN_MAP.brain).toBeDefined();
    expect(ANATOMICAL_ORGAN_MAP.spleen).toBeDefined();
    expect(ANATOMICAL_ORGAN_MAP.uterus).toBeDefined();
  });

  it('computes realistic double-beat cardiac pulse values bounded in [0, 1.15]', () => {
    const peakLub = computeCardiacPulse(0.12 * (60 / 72), 72);
    const restDiastole = computeCardiacPulse(0.75 * (60 / 72), 72);

    expect(peakLub).toBeGreaterThan(0.8);
    expect(restDiastole).toBeLessThan(0.1);
    expect(computeCardiacPulse(0, NaN)).toBeGreaterThanOrEqual(0);
    expect(computeCardiacPulse(10, 140)).toBeLessThanOrEqual(1.15);
  });

  it('computes smooth pulmonary breath scales around 1.0', () => {
    const inhale = computeBreathScale(2.0);
    const exhale = computeBreathScale(0.0);
    expect(inhale.xz).toBeGreaterThan(exhale.xz);
    expect(inhale.y).toBeGreaterThanOrEqual(1.0);
  });

  it('projects 3D world positions to container pixels accurately', () => {
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 20);
    camera.position.set(0, 0, 2);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    const center = projectWorldToScreen(new THREE.Vector3(0, 0, 0), camera, 500, 500);
    expect(center.visible).toBe(true);
    expect(center.x).toBeCloseTo(250, 1);
    expect(center.y).toBeCloseTo(250, 1);

    const zeroDim = projectWorldToScreen(new THREE.Vector3(0, 0, 0), camera, 0, 500);
    expect(zeroDim.visible).toBe(false);
  });

  it('de-quantizes KHR_mesh_quantization Int16 positions & Int8 normals into Float32 world-space geometry', () => {
    const quantizedGeo = new THREE.BufferGeometry();
    // Normalized Int16 triangle in [-1, 1] scaled by node matrix to 0.2m
    const pos = new THREE.Int16BufferAttribute(new Int16Array([0, 0, 0, 32767, 0, 0, 0, 32767, 0]), 3, true);
    const norm = new THREE.Int8BufferAttribute(new Int8Array([0, 0, 127, 0, 0, 127, 0, 0, 127]), 3, true);
    quantizedGeo.setAttribute('position', pos);
    quantizedGeo.setAttribute('normal', norm);

    const mesh = new THREE.Mesh(quantizedGeo);
    mesh.scale.set(0.2, 0.2, 0.2);
    mesh.position.set(0.1, 0.3, 0);
    mesh.updateMatrixWorld(true);

    const out = extractNormalizedGeometry(THREE, mesh);
    const outPos = out.getAttribute('position');
    const outNorm = out.getAttribute('normal');

    expect(outPos.array).toBeInstanceOf(Float32Array);
    expect(outNorm.array).toBeInstanceOf(Float32Array);
    expect(outPos.getX(0)).toBeCloseTo(0.1, 3);
    expect(outPos.getX(1)).toBeCloseTo(0.3, 3);
    expect(outPos.getY(2)).toBeCloseTo(0.5, 3);
    expect(outNorm.getZ(0)).toBeCloseTo(1.0, 3);
  });
});

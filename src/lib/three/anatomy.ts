import * as THREE from 'three';
import type { OrganSystemKey } from '../../services/clinical/organHealthService';

export type AnatomySex = 'male' | 'female';

export const NIH_ANATOMY_GLB_PATH = '/models/nih-human-anatomy-male.v3.glb';
export const NIH_ANATOMY_GLB_FALLBACK_PATH = '/models/nih-human-anatomy-male.v3.raw.glb';

export const NIH_ANATOMY_MODELS: Record<AnatomySex, { compressed: string; fallback: string }> = {
  male: {
    compressed: NIH_ANATOMY_GLB_PATH,
    fallback: NIH_ANATOMY_GLB_FALLBACK_PATH,
  },
  female: {
    compressed: '/models/nih-human-anatomy-female.v3.glb',
    fallback: '/models/nih-human-anatomy-female.v3.raw.glb',
  },
};

export function getAnatomyGlbPaths(sex: AnatomySex = 'male'): {
  compressed: string;
  fallback: string;
} {
  return NIH_ANATOMY_MODELS[sex] ?? NIH_ANATOMY_MODELS.male;
}

export interface AnatomicalMeshMeta {
  meshName: string;
  organKey: OrganSystemKey;
  displayName: string;
  anatomicalColor: number;
  emissiveColor: number;
  baseOpacity: number;
}

export const ANATOMICAL_ORGAN_MAP: Record<string, AnatomicalMeshMeta> = {
  brain: {
    meshName: 'brain',
    organKey: 'hematology',
    displayName: 'Brain & Nervous System (Vitamin B12)',
    anatomicalColor: 0x38bdf8,
    emissiveColor: 0x0284c7,
    baseOpacity: 0.92,
  },
  heart: {
    meshName: 'heart',
    organKey: 'cardiovascular',
    displayName: 'Heart (Cardiovascular)',
    anatomicalColor: 0xf43f5e,
    emissiveColor: 0xe11d48,
    baseOpacity: 0.95,
  },
  lungs: {
    meshName: 'lungs',
    organKey: 'pulmonary',
    displayName: 'Lungs & Bronchi',
    anatomicalColor: 0x38bdf8,
    emissiveColor: 0x0284c7,
    baseOpacity: 0.8,
  },
  liver: {
    meshName: 'liver',
    organKey: 'hepatic',
    displayName: 'Liver (Hepatic)',
    anatomicalColor: 0xf97316,
    emissiveColor: 0xc2410c,
    baseOpacity: 0.92,
  },
  pancreas: {
    meshName: 'pancreas',
    organKey: 'metabolic',
    displayName: 'Pancreas (Metabolic)',
    anatomicalColor: 0xfacc15,
    emissiveColor: 0xca8a04,
    baseOpacity: 0.94,
  },
  kidney_left: {
    meshName: 'kidney_left',
    organKey: 'renal',
    displayName: 'Left Kidney (Renal)',
    anatomicalColor: 0xa855f7,
    emissiveColor: 0x7e22ce,
    baseOpacity: 0.94,
  },
  kidney_right: {
    meshName: 'kidney_right',
    organKey: 'renal',
    displayName: 'Right Kidney (Renal)',
    anatomicalColor: 0xa855f7,
    emissiveColor: 0x7e22ce,
    baseOpacity: 0.94,
  },
  spleen: {
    meshName: 'spleen',
    organKey: 'hematology',
    displayName: 'Spleen (Blood Filter & Immunity)',
    anatomicalColor: 0xa855f7,
    emissiveColor: 0x7e22ce,
    baseOpacity: 0.9,
  },
  uterus: {
    meshName: 'uterus',
    organKey: 'metabolic',
    displayName: 'Uterus (Reproductive & Endocrine Health)',
    anatomicalColor: 0xf472b6,
    emissiveColor: 0xdb2777,
    baseOpacity: 0.88,
  },
  vasculature: {
    meshName: 'vasculature',
    organKey: 'hematology',
    displayName: 'Aorta & Vena Cava',
    anatomicalColor: 0xec4899,
    emissiveColor: 0xbe185d,
    baseOpacity: 0.9,
  },
};

export const VALID_ANATOMY_MESH_NAMES = Object.keys(ANATOMICAL_ORGAN_MAP) as ReadonlyArray<string>;

// Custom GLSL X-Ray Fresnel Aurora Shader for NIH Visible Human Skin Shell
export const XRAY_VERTEX_SHADER = `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorldPos;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    vWorldPos = position;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const XRAY_FRAGMENT_SHADER = `
  uniform vec3 uRimColor;
  uniform vec3 uSecondaryRimColor;
  uniform vec3 uCoreColor;
  uniform float uScanY;
  uniform float uScanActive;
  uniform float uTime;
  uniform float uShellOpacity;
  uniform float uDissolve;

  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorldPos;

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);

    // Angle-dependent Fresnel rim illumination with vertical aurora gradient (teal -> sky -> indigo)
    float viewDot = abs(dot(normal, viewDir));
    float fresnel = pow(1.0 - viewDot, 2.05);
    float innerEdge = pow(1.0 - viewDot, 4.5);

    float verticalMix = clamp((vWorldPos.y + 0.9) / 1.8, 0.0, 1.0);
    vec3 auroraRim = mix(uSecondaryRimColor, uRimColor, smoothstep(0.15, 0.85, verticalMix));

    // Subtle holographic micro-scanlines
    float scanline = 0.90 + 0.10 * sin(vWorldPos.y * 195.0 - uTime * 2.4);

    // Volumetric laser cross-section ring
    float distToScan = abs(vWorldPos.y - uScanY);
    float laserLine = uScanActive * smoothstep(0.016, 0.0, distToScan);
    float laserHalo = uScanActive * smoothstep(0.10, 0.0, distToScan) * 0.36;

    // Camera-facing "look inside" dissolve keeps contour rim crisp while clearing torso center
    float centerFade = mix(1.0, smoothstep(0.15, 0.65, 1.0 - viewDot), clamp(uDissolve, 0.0, 1.0));

    vec3 baseCol = mix(uCoreColor, auroraRim, fresnel) * scanline + auroraRim * innerEdge * 0.45;
    vec3 finalCol = baseCol + vec3(0.45, 0.96, 1.0) * (laserLine * 1.45 + laserHalo);

    float alpha = ((0.03 + fresnel * 0.62 + innerEdge * 0.18) * centerFade) * uShellOpacity
      + laserLine * 0.72 + laserHalo;
    gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.92));
  }
`;

export interface BodyShellUniforms {
  uRimColor: { value: THREE.Color };
  uSecondaryRimColor: { value: THREE.Color };
  uCoreColor: { value: THREE.Color };
  uScanY: { value: number };
  uScanActive: { value: number };
  uTime: { value: number };
  uShellOpacity: { value: number };
  uDissolve: { value: number };
}

export function createBodyShellMaterial(options?: {
  rimColor?: number;
  secondaryRimColor?: number;
  coreColor?: number;
  scanActive?: number;
  shellOpacity?: number;
  dissolve?: number;
}): { material: THREE.ShaderMaterial; uniforms: BodyShellUniforms } {
  const uniforms: BodyShellUniforms = {
    uRimColor: { value: new THREE.Color(options?.rimColor ?? 0x2dd4bf) },
    uSecondaryRimColor: { value: new THREE.Color(options?.secondaryRimColor ?? 0x818cf8) },
    uCoreColor: { value: new THREE.Color(options?.coreColor ?? 0x091a38) },
    uScanY: { value: 0.75 },
    uScanActive: { value: options?.scanActive ?? 1.0 },
    uTime: { value: 0.0 },
    uShellOpacity: { value: options?.shellOpacity ?? 1.0 },
    uDissolve: { value: options?.dissolve ?? 0.0 },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: XRAY_VERTEX_SHADER,
    fragmentShader: XRAY_FRAGMENT_SHADER,
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  return { material, uniforms };
}

/**
 * Extracts a clean Float32 world-space BufferGeometry from a glTF mesh, safely de-quantizing
 * KHR_mesh_quantization attributes (i16_norm positions / i8_norm normals) and baking node
 * transforms so Fresnel shaders and PBR organs render with smooth normals at exact NIH scale.
 */
export function extractNormalizedGeometry(
  THREE_MOD: typeof THREE,
  rawMesh: THREE.Mesh,
): THREE.BufferGeometry {
  const srcGeo = rawMesh.geometry;
  const geo = new THREE_MOD.BufferGeometry();

  if (srcGeo.index) {
    geo.setIndex(srcGeo.index.clone());
  }

  const posAttr = srcGeo.getAttribute('position');
  if (posAttr) {
    const count = posAttr.count;
    const out = new Float32Array(count * 3);
    const v = new THREE_MOD.Vector3();
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(posAttr, i);
      v.applyMatrix4(rawMesh.matrixWorld);
      out[i * 3] = v.x;
      out[i * 3 + 1] = v.y;
      out[i * 3 + 2] = v.z;
    }
    geo.setAttribute('position', new THREE_MOD.BufferAttribute(out, 3));
  }

  // Recompute smooth Float32 vertex normals (avoids truncating floats into quantized Int8Array)
  geo.computeVertexNormals();
  return geo;
}

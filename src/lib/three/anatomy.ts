import * as THREE from 'three';
import type { OrganSystemKey } from '../../services/organHealthService';

export const NIH_ANATOMY_GLB_PATH = '/models/nih-human-anatomy.glb';

export interface AnatomicalMeshMeta {
  meshName: string;
  organKey: OrganSystemKey;
  displayName: string;
  anatomicalColor: number;
  emissiveColor: number;
  baseOpacity: number;
}

export const ANATOMICAL_ORGAN_MAP: Record<string, AnatomicalMeshMeta> = {
  heart: {
    meshName: 'heart',
    organKey: 'cardiovascular',
    displayName: 'Heart (Cardiovascular)',
    anatomicalColor: 0xf43f5e,
    emissiveColor: 0xe11d48,
    baseOpacity: 0.94,
  },
  lungs: {
    meshName: 'lungs',
    organKey: 'pulmonary',
    displayName: 'Lungs & Bronchi',
    anatomicalColor: 0x38bdf8,
    emissiveColor: 0x0284c7,
    baseOpacity: 0.78,
  },
  liver: {
    meshName: 'liver',
    organKey: 'hepatic',
    displayName: 'Liver (Hepatic)',
    anatomicalColor: 0xf97316,
    emissiveColor: 0xc2410c,
    baseOpacity: 0.9,
  },
  pancreas: {
    meshName: 'pancreas',
    organKey: 'metabolic',
    displayName: 'Pancreas (Metabolic)',
    anatomicalColor: 0xfacc15,
    emissiveColor: 0xca8a04,
    baseOpacity: 0.92,
  },
  kidney_left: {
    meshName: 'kidney_left',
    organKey: 'renal',
    displayName: 'Left Kidney (Renal)',
    anatomicalColor: 0xa855f7,
    emissiveColor: 0x7e22ce,
    baseOpacity: 0.92,
  },
  kidney_right: {
    meshName: 'kidney_right',
    organKey: 'renal',
    displayName: 'Right Kidney (Renal)',
    anatomicalColor: 0xa855f7,
    emissiveColor: 0x7e22ce,
    baseOpacity: 0.92,
  },
  vasculature: {
    meshName: 'vasculature',
    organKey: 'hematology',
    displayName: 'Aorta & Vena Cava',
    anatomicalColor: 0xec4899,
    emissiveColor: 0xbe185d,
    baseOpacity: 0.88,
  },
};

export const VALID_ANATOMY_MESH_NAMES = Object.keys(ANATOMICAL_ORGAN_MAP) as ReadonlyArray<string>;

// Custom GLSL X-Ray Fresnel Hologram Shader for NIH Visible Human Skin Shell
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
  uniform vec3 uCoreColor;
  uniform float uScanY;
  uniform float uScanActive;
  uniform float uTime;
  uniform float uShellOpacity;

  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorldPos;

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);

    // Angle-dependent Fresnel rim illumination:
    // Center of torso is crystal-clear (dot ~ 1 -> fresnel ~ 0),
    // Anatomical contours & musculature edges glow brightly (dot ~ 0 -> fresnel ~ 1)
    float viewDot = abs(dot(normal, viewDir));
    float fresnel = pow(1.0 - viewDot, 2.15);

    // Subtle micro-holographic horizontal scanlines
    float scanline = 0.88 + 0.12 * sin(vWorldPos.y * 210.0 - uTime * 2.5);

    // Live volumetric laser cross-section ring
    float distToScan = abs(vWorldPos.y - uScanY);
    float laserLine = uScanActive * smoothstep(0.018, 0.0, distToScan);
    float laserHalo = uScanActive * smoothstep(0.11, 0.0, distToScan) * 0.38;

    vec3 baseCol = mix(uCoreColor, uRimColor, fresnel) * scanline;
    vec3 finalCol = baseCol + vec3(0.45, 0.98, 1.0) * (laserLine * 1.6 + laserHalo);

    float alpha = (0.025 + fresnel * 0.64) * uShellOpacity + laserLine * 0.75 + laserHalo;
    gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.92));
  }
`;

export interface BodyShellUniforms {
  uRimColor: { value: THREE.Color };
  uCoreColor: { value: THREE.Color };
  uScanY: { value: number };
  uScanActive: { value: number };
  uTime: { value: number };
  uShellOpacity: { value: number };
}

export function createBodyShellMaterial(options?: {
  rimColor?: number;
  coreColor?: number;
  scanActive?: number;
  shellOpacity?: number;
}): { material: THREE.ShaderMaterial; uniforms: BodyShellUniforms } {
  const uniforms: BodyShellUniforms = {
    uRimColor: { value: new THREE.Color(options?.rimColor ?? 0x22d3ee) },
    uCoreColor: { value: new THREE.Color(options?.coreColor ?? 0x083344) },
    uScanY: { value: 0.9 },
    uScanActive: { value: options?.scanActive ?? 1.0 },
    uTime: { value: 0.0 },
    uShellOpacity: { value: options?.shellOpacity ?? 1.0 },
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

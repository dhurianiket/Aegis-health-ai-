import type * as THREE_NS from 'three';

type ThreeModule = typeof THREE_NS;

/**
 * Physiological double-beat ("lub-dub") systolic/diastolic pulse curve.
 * Returns normalized pulse amplitude in [0, 1.1] for the given elapsed seconds & BPM.
 */
export function computeCardiacPulse(elapsedSeconds: number, bpm = 72): number {
  const safeBpm = Math.max(40, Math.min(180, Number.isFinite(bpm) ? bpm : 72));
  const cycleSeconds = 60 / safeBpm;
  const phase = ((elapsedSeconds % cycleSeconds) + cycleSeconds) % cycleSeconds / cycleSeconds;
  const lub = Math.exp(-Math.pow(phase - 0.12, 2) / 0.0018);
  const dub = 0.56 * Math.exp(-Math.pow(phase - 0.31, 2) / 0.0028);
  return Math.min(1.15, lub + dub);
}

/**
 * Smooth pulmonary breathing scale multiplier (~15 breaths/min = 4s cycle).
 */
export function computeBreathScale(elapsedSeconds: number): { xz: number; y: number } {
  const wave = 0.5 + 0.5 * Math.sin(elapsedSeconds * ((Math.PI * 2) / 4.0) - Math.PI / 2);
  return {
    xz: 1 + wave * 0.036,
    y: 1 + wave * 0.022,
  };
}

export interface ProjectedPoint2D {
  x: number;
  y: number;
  visible: boolean;
}

/**
 * Projects a 3D world-space point into container pixel coordinates.
 */
export function projectWorldToScreen(
  worldPos: THREE_NS.Vector3,
  camera: THREE_NS.Camera,
  width: number,
  height: number,
): ProjectedPoint2D {
  if (width <= 0 || height <= 0) {
    return { x: 0, y: 0, visible: false };
  }
  const ndc = worldPos.clone().project(camera);
  const visible = ndc.z >= -1 && ndc.z <= 1;
  return {
    x: (ndc.x * 0.5 + 0.5) * width,
    y: (-ndc.y * 0.5 + 0.5) * height,
    visible,
  };
}

/**
 * Builds an image-based studio reflection map using Three.js RoomEnvironment + PMREMGenerator
 * so anatomical MeshPhysicalMaterials catch realistic soft specular highlights instead of flat clay.
 */
export async function createStudioEnvironment(
  THREE: ThreeModule,
  renderer: THREE_NS.WebGLRenderer,
): Promise<{ envTexture: THREE_NS.Texture | null; dispose: () => void }> {
  try {
    const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();

    return {
      envTexture: envRT.texture,
      dispose: () => {
        envRT.dispose();
      },
    };
  } catch {
    return {
      envTexture: null,
      dispose: () => {},
    };
  }
}

/**
 * Wires Three.js built-in MeshoptDecoder onto a GLTFLoader so meshopt-compressed GLBs decode cleanly.
 */
export async function attachMeshoptDecoder(loader: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setMeshoptDecoder?: (decoder: any) => unknown;
}): Promise<boolean> {
  if (typeof loader.setMeshoptDecoder !== 'function') return false;
  try {
    const mod = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
    if (mod.MeshoptDecoder) {
      if (mod.MeshoptDecoder.ready) {
        let timerId: ReturnType<typeof setTimeout> | undefined;
        const readyOk = await Promise.race<boolean>([
          mod.MeshoptDecoder.ready.then(() => true).catch(() => false),
          new Promise<boolean>((resolve) => {
            timerId = setTimeout(() => resolve(false), 2500);
          }),
        ]);
        if (timerId !== undefined) clearTimeout(timerId);
        if (!readyOk) return false;
      }
      if (mod.MeshoptDecoder.supported === false) {
        return false;
      }
      loader.setMeshoptDecoder(mod.MeshoptDecoder);
      return true;
    }
    return false;
  } catch {
    // WASM blocked (e.g. strict CSP, iOS Safari Lockdown Mode, or legacy browser) — caller loads uncompressed fallback GLB
    return false;
  }
}

/**
 * Creates a soft procedural radial glow Sprite positioned behind the active organ.
 */
export function createOrganHaloSprite(
  THREE: ThreeModule,
  initialColor = 0x2dd4bf,
): { sprite: THREE_NS.Sprite; material: THREE_NS.SpriteMaterial; texture: THREE_NS.CanvasTexture | null } {
  let texture: THREE_NS.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.45)');
      grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.12)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      texture = new THREE.CanvasTexture(canvas);
    }
  }

  const material = new THREE.SpriteMaterial({
    map: texture ?? undefined,
    color: initialColor,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });

  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.36, 0.36, 1);
  sprite.renderOrder = 4;

  return { sprite, material, texture };
}

/**
 * Builds the dashboard-parity holographic pedestal (3 counter-rotating aurora floor rings + base glow)
 * and a volumetric translucent scan disc.
 */
export function createHolographicPedestal(THREE: ThreeModule): {
  floorGroup: THREE_NS.Group;
  rings: THREE_NS.Mesh[];
  scanPlane: THREE_NS.Mesh;
  geometries: THREE_NS.BufferGeometry[];
  materials: THREE_NS.Material[];
} {
  const geometries: THREE_NS.BufferGeometry[] = [];
  const materials: THREE_NS.Material[] = [];

  const floorGroup = new THREE.Group();
  floorGroup.position.y = -0.93;

  const makeRing = (radius: number, thickness: number, color: number, opacity: number) => {
    const geo = new THREE.RingGeometry(radius - thickness, radius + thickness, 64);
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    geometries.push(geo);
    materials.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  };

  const ring1 = makeRing(0.56, 0.008, 0x2dd4bf, 0.55);
  const ring2 = makeRing(0.41, 0.006, 0x38bdf8, 0.45);
  const ring3 = makeRing(0.26, 0.005, 0x818cf8, 0.42);
  floorGroup.add(ring1, ring2, ring3);

  // Soft contact-glow disc beneath feet
  const discGeo = new THREE.CircleGeometry(0.46, 48);
  const discMat = new THREE.MeshBasicMaterial({
    color: 0x0e2a4d,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  geometries.push(discGeo);
  materials.push(discMat);
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = -0.004;
  floorGroup.add(disc);

  // Volumetric translucent scan ring
  const scanGeo = new THREE.RingGeometry(0.03, 0.48, 64);
  const scanMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const scanEdgeGeo = new THREE.RingGeometry(0.47, 0.485, 64);
  const scanEdgeMat = new THREE.MeshBasicMaterial({
    color: 0x5eead4,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  geometries.push(scanGeo, scanEdgeGeo);
  materials.push(scanMat, scanEdgeMat);

  const scanPlane = new THREE.Mesh(scanGeo, scanMat);
  scanPlane.rotation.x = Math.PI / 2;
  scanPlane.position.y = 0.62;
  const scanEdge = new THREE.Mesh(scanEdgeGeo, scanEdgeMat);
  scanPlane.add(scanEdge);

  return {
    floorGroup,
    rings: [ring1, ring2, ring3],
    scanPlane,
    geometries,
    materials,
  };
}

/**
 * Creates gentle floating bioluminescent aurora dust particles around the 3D body (Tier 2 only).
 */
export function createAmbientParticles(
  THREE: ThreeModule,
  count = 180,
): {
  points: THREE_NS.Points;
  geometry: THREE_NS.BufferGeometry;
  material: THREE_NS.PointsMaterial;
} {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const palette = [
    new THREE.Color(0x2dd4bf),
    new THREE.Color(0x38bdf8),
    new THREE.Color(0x818cf8),
    new THREE.Color(0xa78bfa),
  ];

  // Deterministic pseudo-random distribution so particles look balanced on every visit
  let seed = 4219;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    const angle = nextRand() * Math.PI * 2;
    const radius = 0.42 + nextRand() * 0.78;
    const y = -0.75 + nextRand() * 1.75;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(angle) * radius;

    const col = palette[i % palette.length];
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 0.015,
    vertexColors: true,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const points = new THREE.Points(geometry, material);
  return { points, geometry, material };
}

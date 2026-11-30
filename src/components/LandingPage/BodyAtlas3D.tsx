import React, { useEffect, useRef, useState } from 'react';
import { Layers, Maximize2, Minimize2, MoveHorizontal, RotateCcw } from 'lucide-react';
import { useGraphicsTier, type GraphicsTier } from '../../hooks/useGraphicsTier';
import type { AnatomicalMeshMeta, AnatomySex } from '../../lib/three/anatomy';
import {
  BODY_ATLAS_MARKERS,
  findMarkerByMeshName,
  type BodyAtlasMarker,
} from './bodyAtlasData';
import { getOrganKnowledgeByMarkerId } from './organKnowledge';
import { trackLandingEvent } from '../../lib/landingAnalytics';

export type AtlasLayerMode = 'all' | 'organs' | 'vessels';

export interface BodyAtlas3DProps {
  activeMarker: BodyAtlasMarker;
  onSelectMarker?: (markerId: BodyAtlasMarker['id']) => void;
  /** Biological sex reference model from the NIH Human Reference Atlas (Male or Female) */
  anatomySex?: AnatomySex;
  onSelectAnatomySex?: (sex: AnatomySex) => void;
  /** Live heart rate BPM for physiological cardiac beat animation */
  heartRateBpm?: number;
  /** Show projected floating callout pins next to 3D organs */
  showCallouts?: boolean;
  /** Enable gentle idle auto-tour cycling until first user interaction */
  autoTour?: boolean;
  /** External scroll/camera overrides */
  externalRotY?: number;
  externalZoom?: number;
  externalCamY?: number;
  /** Compact variant used in secondary sections */
  compact?: boolean;
  /** When false, renders seamlessly full-bleed inside an Aurora hero without a heavy card box */
  framed?: boolean;
  className?: string;
}

interface OrganBeacon {
  id: BodyAtlasMarker['id'];
  label: string;
  cx: number;
  cy: number;
  accentHex: string;
}

const POSTER_BEACONS: ReadonlyArray<OrganBeacon> = [
  { id: 'b12', label: 'Brain & nerves', cx: 150, cy: 48, accentHex: '#38BDF8' },
  { id: 'hemoglobin', label: 'Lungs & blood', cx: 136, cy: 130, accentHex: '#38BDF8' },
  { id: 'ldl', label: 'Heart & vessels', cx: 162, cy: 144, accentHex: '#FB7185' },
  { id: 'alt', label: 'Liver', cx: 126, cy: 178, accentHex: '#F97316' },
  { id: 'hba1c', label: 'Pancreas', cx: 156, cy: 186, accentHex: '#F59E0B' },
  { id: 'creatinine', label: 'Kidneys', cx: 176, cy: 204, accentHex: '#A78BFA' },
];

/** Side offsets so 3D projected callout pins sit cleanly beside organs without colliding */
const CALLOUT_OFFSETS: Record<BodyAtlasMarker['id'], { dx: number; dy: number; shortValue: string }> = {
  b12: { dx: -88, dy: 4, shortValue: 'B12 215' },
  hemoglobin: { dx: -92, dy: -26, shortValue: 'Hb 13.8' },
  ldl: { dx: 82, dy: -20, shortValue: 'LDL 142' },
  alt: { dx: -92, dy: 6, shortValue: 'ALT 34' },
  hba1c: { dx: 86, dy: 18, shortValue: 'HbA1c 5.8%' },
  creatinine: { dx: -92, dy: 38, shortValue: 'Cr 0.9' },
};

const BodyAtlasPoster: React.FC<{
  activeMarker: BodyAtlasMarker;
  onSelectMarker?: (markerId: BodyAtlasMarker['id']) => void;
  showHint?: boolean;
  isLoading3D?: boolean;
}> = ({ activeMarker, onSelectMarker, showHint = true, isLoading3D = false }) => {
  const knowledge = getOrganKnowledgeByMarkerId(activeMarker.id);
  const accentHex = knowledge.accentHex;

  return (
    <div className="relative w-full h-full flex items-center justify-center select-none overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          background: `radial-gradient(62% 54% at 50% 45%, ${accentHex}2e 0%, rgba(56, 189, 248, 0.14) 38%, rgba(129, 140, 248, 0.08) 65%, transparent 80%)`,
        }}
      />

      <svg
        viewBox="0 0 300 420"
        className="relative z-10 w-full max-w-[280px] h-auto max-h-[88%] drop-shadow-[0_18px_38px_rgba(2,6,23,0.65)]"
        role="img"
        aria-label={`Interactive human anatomy preview highlighting ${activeMarker.copy.en.organTitle}`}
      >
        <defs>
          <linearGradient id="aegisAuroraBodyRim" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.82" />
            <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#818CF8" stopOpacity="0.72" />
          </linearGradient>
          <linearGradient id="aegisAuroraBodyFill" x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="#132A54" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#07132B" stopOpacity="0.72" />
          </linearGradient>
          <radialGradient id="aegisAuroraOrganGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accentHex} stopOpacity="0.92" />
            <stop offset="55%" stopColor={accentHex} stopOpacity="0.28" />
            <stop offset="100%" stopColor={accentHex} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Holographic pedestal floor rings */}
        <ellipse cx="150" cy="390" rx="92" ry="15" fill="none" stroke="rgba(45, 212, 191, 0.4)" strokeWidth="1.2" />
        <ellipse cx="150" cy="390" rx="64" ry="10" fill="none" stroke="rgba(56, 189, 248, 0.32)" strokeWidth="1" strokeDasharray="4 4" />
        <ellipse cx="150" cy="390" rx="38" ry="6" fill="none" stroke="rgba(129, 140, 248, 0.38)" strokeWidth="1" />

        {/* Human head & torso silhouette */}
        <ellipse
          cx="150"
          cy="48"
          rx="24"
          ry="29"
          fill="url(#aegisAuroraBodyFill)"
          stroke="url(#aegisAuroraBodyRim)"
          strokeWidth="1.5"
        />
        <path
          d="M136 74 C136 86 124 91 104 97 C86 102 74 114 70 138 L58 228 C56 240 65 247 75 243 L89 166 L94 252 C95 274 96 296 98 378 L136 378 L145 278 C147 268 153 268 155 278 L164 378 L202 378 C204 296 205 274 206 252 L211 166 L225 243 C235 247 244 240 242 228 L230 138 C226 114 214 102 196 97 C176 91 164 86 164 74 Z"
          fill="url(#aegisAuroraBodyFill)"
          stroke="url(#aegisAuroraBodyRim)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Organ silhouettes with anatomical colours */}
        <ellipse
          cx="128"
          cy="178"
          rx="20"
          ry="12"
          fill={activeMarker.id === 'alt' ? 'rgba(249, 115, 22, 0.45)' : 'rgba(249, 115, 22, 0.16)'}
          stroke="#F97316"
          strokeOpacity={activeMarker.id === 'alt' ? 0.95 : 0.35}
          strokeWidth="1.1"
        />
        <ellipse
          cx="157"
          cy="144"
          rx="13"
          ry="15"
          fill={activeMarker.id === 'ldl' ? 'rgba(251, 113, 133, 0.48)' : 'rgba(251, 113, 133, 0.18)'}
          stroke="#FB7185"
          strokeOpacity={activeMarker.id === 'ldl' ? 0.95 : 0.35}
          strokeWidth="1.1"
        />
        <rect
          x="139"
          y="181"
          width="34"
          height="11"
          rx="5.5"
          fill={activeMarker.id === 'hba1c' ? 'rgba(245, 158, 11, 0.48)' : 'rgba(245, 158, 11, 0.18)'}
          stroke="#F59E0B"
          strokeOpacity={activeMarker.id === 'hba1c' ? 0.95 : 0.35}
          strokeWidth="1.1"
        />
        <ellipse
          cx="126"
          cy="202"
          rx="8"
          ry="12"
          fill={activeMarker.id === 'creatinine' ? 'rgba(167, 139, 250, 0.48)' : 'rgba(167, 139, 250, 0.16)'}
          stroke="#A78BFA"
          strokeOpacity={activeMarker.id === 'creatinine' ? 0.95 : 0.35}
          strokeWidth="1.1"
        />
        <ellipse
          cx="174"
          cy="202"
          rx="8"
          ry="12"
          fill={activeMarker.id === 'creatinine' ? 'rgba(167, 139, 250, 0.48)' : 'rgba(167, 139, 250, 0.16)'}
          stroke="#A78BFA"
          strokeOpacity={activeMarker.id === 'creatinine' ? 0.95 : 0.35}
          strokeWidth="1.1"
        />

        {/* Interactive beacon nodes */}
        {POSTER_BEACONS.map((beacon) => {
          const isActive = beacon.id === activeMarker.id;
          return (
            <g
              key={beacon.id}
              onClick={() => onSelectMarker?.(beacon.id)}
              className={onSelectMarker ? 'cursor-pointer' : undefined}
              role={onSelectMarker ? 'button' : undefined}
              tabIndex={onSelectMarker ? 0 : undefined}
              aria-label={`Highlight ${beacon.label}`}
              onKeyDown={(e) => {
                if (onSelectMarker && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onSelectMarker(beacon.id);
                }
              }}
            >
              {isActive && <circle cx={beacon.cx} cy={beacon.cy} r="30" fill="url(#aegisAuroraOrganGlow)" />}
              <circle
                cx={beacon.cx}
                cy={beacon.cy}
                r={isActive ? 6.5 : 4.2}
                fill={beacon.accentHex}
                stroke="#050B1F"
                strokeWidth="1.5"
              />
            </g>
          );
        })}
      </svg>

      {showHint && isLoading3D && (
        <div className="pointer-events-none absolute bottom-4 left-4 text-[11px] font-medium text-sky-200/80">
          Warming up 3D Digital Twin…
        </div>
      )}
    </div>
  );
};

export const BodyAtlas3D: React.FC<BodyAtlas3DProps> = ({
  activeMarker,
  onSelectMarker,
  anatomySex,
  onSelectAnatomySex,
  heartRateBpm = 72,
  showCallouts = true,
  autoTour = false,
  externalRotY,
  externalZoom,
  externalCamY,
  compact = false,
  framed = true,
  className = '',
}) => {
  const tier: GraphicsTier = useGraphicsTier();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const calloutButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const calloutLineRefs = useRef<Record<string, SVGLineElement | null>>({});
  const calloutDotRefs = useRef<Record<string, SVGCircleElement | null>>({});

  const [internalSex, setInternalSex] = useState<AnatomySex>('male');
  const resolvedSex: AnatomySex = anatomySex ?? internalSex;
  const handleSelectSex = (next: AnatomySex) => {
    setHasInteracted(true);
    setInternalSex(next);
    onSelectAnatomySex?.(next);
    trackLandingEvent('hero_interact', { action: 'anatomy_sex_toggle', sex: next });
  };

  const [shouldHydrate3D, setShouldHydrate3D] = useState(false);
  const [modelReady, setModelReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [fullBodyView, setFullBodyView] = useState(false);
  const [layerMode, setLayerMode] = useState<AtlasLayerMode>('all');
  const [hasInteracted, setHasInteracted] = useState(false);
  const [hoveredOrganLabel, setHoveredOrganLabel] = useState<string | null>(null);

  const propsRef = useRef({
    activeMarker,
    onSelectMarker,
    heartRateBpm,
    showCallouts,
    externalRotY,
    externalZoom,
    externalCamY,
    fullBodyView,
    layerMode,
  });

  useEffect(() => {
    propsRef.current = {
      activeMarker,
      onSelectMarker,
      heartRateBpm,
      showCallouts,
      externalRotY,
      externalZoom,
      externalCamY,
      fullBodyView,
      layerMode,
    };
  }, [
    activeMarker,
    onSelectMarker,
    heartRateBpm,
    showCallouts,
    externalRotY,
    externalZoom,
    externalCamY,
    fullBodyView,
    layerMode,
  ]);

  // Idle-after-load hydration so H1 LCP paints immediately before WebGL compiles shaders
  useEffect(() => {
    if (tier === 0 || webglFailed) {
      setShouldHydrate3D(false);
      return;
    }

    let cancelled = false;
    let idleId: number | undefined;
    let timerId: number | undefined;

    const scheduleIdle = () => {
      if (cancelled) return;
      const idleWin = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof idleWin.requestIdleCallback === 'function') {
        idleId = idleWin.requestIdleCallback(() => {
          if (!cancelled) setShouldHydrate3D(true);
        }, { timeout: 650 });
      } else {
        timerId = window.setTimeout(() => {
          if (!cancelled) setShouldHydrate3D(true);
        }, 220);
      }
    };

    if (document.readyState === 'complete') {
      window.requestAnimationFrame(scheduleIdle);
    } else {
      window.addEventListener('load', scheduleIdle, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('load', scheduleIdle);
      const idleWin = window as Window & { cancelIdleCallback?: (id: number) => void };
      if (idleId !== undefined) idleWin.cancelIdleCallback?.(idleId);
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [tier, webglFailed]);

  // Gentle idle auto-tour cycling through markers every 6.5s until first interaction
  useEffect(() => {
    if (!autoTour || hasInteracted || tier === 0 || !onSelectMarker) return;
    const interval = window.setInterval(() => {
      const idx = BODY_ATLAS_MARKERS.findIndex((m) => m.id === propsRef.current.activeMarker.id);
      const next = BODY_ATLAS_MARKERS[(idx + 1) % BODY_ATLAS_MARKERS.length];
      onSelectMarker(next.id);
    }, 6500);
    return () => window.clearInterval(interval);
  }, [autoTour, hasInteracted, tier, onSelectMarker]);

  const cameraStateRef = useRef({
    rotY: activeMarker.camera.rotY,
    rotX: 0.04,
    userYawOffset: 0,
    zoom: compact ? 2.15 : 2.04,
    camY: compact ? 0.38 : 0.44,
    isDragging: false,
    dragDistance: 0,
    prevX: 0,
    prevY: 0,
    scanY: 0.65,
    scanDir: -1,
    hoveredMeshName: null as string | null,
  });

  useEffect(() => {
    cameraStateRef.current.userYawOffset = 0;
  }, [activeMarker.id]);

  useEffect(() => {
    if (!shouldHydrate3D || tier === 0 || webglFailed) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let isDisposed = false;
    let rafId = 0;
    let isVisible = true;
    let isDocumentVisible = typeof document !== 'undefined' ? !document.hidden : true;
    let cleanupHandlers: (() => void) | null = null;

    const initScene = async () => {
      try {
        setModelReady(false);
        const [THREE, { GLTFLoader }, anatomy, effects] = await Promise.all([
          import('three'),
          import('three/examples/jsm/loaders/GLTFLoader.js'),
          import('../../lib/three/anatomy'),
          import('../../lib/three/atlasEffects'),
        ]);
        const {
          ANATOMICAL_ORGAN_MAP,
          getAnatomyGlbPaths,
          createBodyShellMaterial,
          extractNormalizedGeometry,
        } = anatomy;
        const { compressed: glbCompressedPath, fallback: glbFallbackPath } =
          getAnatomyGlbPaths(resolvedSex);

        if (isDisposed || !containerRef.current || !canvasRef.current) return;

        const renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: tier === 2,
          alpha: true,
          powerPreference: tier === 2 ? 'high-performance' : 'default',
        });

        let viewportW = Math.max(container.clientWidth, 280);
        let viewportH = Math.max(container.clientHeight, 320);
        const maxDpr = tier === 2 ? 1.85 : 1;

        renderer.setSize(viewportW, viewportH, false);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.22;

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(36, viewportW / viewportH, 0.05, 45);
        camera.position.set(0, cameraStateRef.current.camY, cameraStateRef.current.zoom);

        // Studio PMREM image-based environment lighting for realistic translucent organ speculars
        const studioEnv = await effects.createStudioEnvironment(THREE, renderer);
        if (isDisposed) {
          studioEnv.dispose();
          renderer.dispose();
          return;
        }
        if (studioEnv.envTexture) {
          scene.environment = studioEnv.envTexture;
          scene.environmentIntensity = 0.52;
        }

        // Aurora 4-point medical studio lighting (teal key, sky fill, indigo rim)
        const ambientLight = new THREE.AmbientLight(0xdbeafe, 1.05);
        scene.add(ambientLight);

        const keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
        keyLight.position.set(1.9, 2.6, 3.2);
        scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0x38bdf8, 1.65);
        fillLight.position.set(-2.5, 0.9, 2.1);
        scene.add(fillLight);

        const rimLight = new THREE.DirectionalLight(0x818cf8, 2.0);
        rimLight.position.set(0.3, -1.6, -2.6);
        scene.add(rimLight);

        const pivot = new THREE.Group();
        scene.add(pivot);

        const { material: bodyShellMaterial, uniforms: bodyShellUniforms } = createBodyShellMaterial({
          rimColor: 0x2dd4bf,
          secondaryRimColor: 0x818cf8,
          coreColor: 0x0a1c3f,
          scanActive: tier === 2 ? 0.65 : 0.28,
          shellOpacity: 0.92,
          dissolve: 0.35,
        });

        const geometriesToDispose: import('three').BufferGeometry[] = [];
        const materialsToDispose: import('three').Material[] = [bodyShellMaterial];
        const texturesToDispose: import('three').Texture[] = [];

        // Dashboard-parity holographic pedestal rings + volumetric scan plane
        const pedestal = effects.createHolographicPedestal(THREE);
        pivot.add(pedestal.floorGroup);
        pivot.add(pedestal.scanPlane);
        geometriesToDispose.push(...pedestal.geometries);
        materialsToDispose.push(...pedestal.materials);

        // Active-organ soft radial glow sprite
        const halo = effects.createOrganHaloSprite(THREE, 0x2dd4bf);
        pivot.add(halo.sprite);
        materialsToDispose.push(halo.material);
        if (halo.texture) texturesToDispose.push(halo.texture);

        // Tier 2 ambient aurora dust field
        let particleField: ReturnType<typeof effects.createAmbientParticles> | null = null;
        if (tier === 2) {
          particleField = effects.createAmbientParticles(THREE, 150);
          scene.add(particleField.points);
          geometriesToDispose.push(particleField.geometry);
          materialsToDispose.push(particleField.material);
        }

        let shellMesh: import('three').Mesh | null = null;
        const organEntries: {
          mesh: import('three').Mesh;
          material: import('three').MeshPhysicalMaterial;
          meta: AnatomicalMeshMeta;
          anatomicalColor: import('three').Color;
          emissiveColor: import('three').Color;
        }[] = [];

        const loader = new GLTFLoader();
        const meshoptReady = await effects.attachMeshoptDecoder(loader);
        if (isDisposed) return;

        const handleLoadedGltf = (gltf: { scene: import('three').Group }) => {
          if (isDisposed) {
            gltf.scene.traverse((child) => {
              const m = child as import('three').Mesh;
              if (m.isMesh) m.geometry?.dispose();
            });
            return;
          }

          gltf.scene.updateMatrixWorld(true);
          const rawMeshes: import('three').Mesh[] = [];
          gltf.scene.traverse((child) => {
            if ((child as import('three').Mesh).isMesh) {
              rawMeshes.push(child as import('three').Mesh);
            }
          });

          rawMeshes.forEach((rawMesh) => {
            const name = rawMesh.name;
            // De-quantize KHR_mesh_quantization positions & compute clean Float32 smooth normals
            const geometry = extractNormalizedGeometry(THREE, rawMesh);
            geometriesToDispose.push(geometry);

            if (name === 'body_shell') {
              shellMesh = new THREE.Mesh(geometry, bodyShellMaterial);
              shellMesh.renderOrder = 2;
              pivot.add(shellMesh);
              return;
            }

            const meta = ANATOMICAL_ORGAN_MAP[name];
            if (!meta) return;

            geometry.computeBoundingBox();
            const center = new THREE.Vector3();
            geometry.boundingBox?.getCenter(center);
            geometry.translate(-center.x, -center.y, -center.z);

            const anatomicalColor = new THREE.Color(meta.anatomicalColor);
            const emissiveColor = new THREE.Color(meta.emissiveColor);

            const mat = new THREE.MeshPhysicalMaterial({
              color: anatomicalColor.clone(),
              emissive: emissiveColor.clone(),
              emissiveIntensity: 0.34,
              roughness: 0.28,
              metalness: 0.06,
              clearcoat: 0.72,
              clearcoatRoughness: 0.18,
              sheen: 0.45,
              sheenRoughness: 0.4,
              sheenColor: new THREE.Color(0x99f6e4),
              envMapIntensity: 1.1,
              transparent: true,
              opacity: meta.baseOpacity,
              side: THREE.DoubleSide,
            });
            materialsToDispose.push(mat);

            const organMesh = new THREE.Mesh(geometry, mat);
            organMesh.position.copy(center);
            organMesh.name = name;
            organMesh.userData.meshName = name;
            organMesh.userData.displayName = meta.displayName;
            organMesh.renderOrder = 3;
            pivot.add(organMesh);
            organEntries.push({
              mesh: organMesh,
              material: mat,
              meta,
              anatomicalColor,
              emissiveColor,
            });
          });

          rawMeshes.forEach((m) => m.geometry?.dispose());
          setModelReady(true);
        };

        const loadAnatomyAsset = (url: string, allowFallback: boolean) => {
          loader.load(
            url,
            handleLoadedGltf,
            undefined,
            () => {
              if (isDisposed) return;
              if (allowFallback && url !== glbFallbackPath) {
                loadAnatomyAsset(glbFallbackPath, false);
                return;
              }
              setWebglFailed(true);
            },
          );
        };

        loadAnatomyAsset(
          meshoptReady ? glbCompressedPath : glbFallbackPath,
          meshoptReady,
        );

        const raycaster = new THREE.Raycaster();
        const pointerNdc = new THREE.Vector2();
        const tempWorldPos = new THREE.Vector3();
        const haloTargetPos = new THREE.Vector3();
        const haloColor = new THREE.Color(0x2dd4bf);
        const attentionColor = new THREE.Color(0xfbbf24);

        const updatePointerNdc = (clientX: number, clientY: number) => {
          const rect = canvas.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return false;
          pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
          pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
          return true;
        };

        const handlePointerDown = (e: PointerEvent) => {
          cameraStateRef.current.isDragging = true;
          cameraStateRef.current.dragDistance = 0;
          cameraStateRef.current.prevX = e.clientX;
          cameraStateRef.current.prevY = e.clientY;
          canvas.setPointerCapture?.(e.pointerId);
        };

        const handlePointerMove = (e: PointerEvent) => {
          const st = cameraStateRef.current;
          if (st.isDragging) {
            const dx = e.clientX - st.prevX;
            const dy = e.clientY - st.prevY;
            st.dragDistance += Math.hypot(dx, dy);
            st.userYawOffset += dx * 0.0085;
            st.rotX = Math.max(-0.24, Math.min(0.24, st.rotX + dy * 0.004));
            st.prevX = e.clientX;
            st.prevY = e.clientY;
            if (st.dragDistance > 8) {
              setHasInteracted(true);
            }
            return;
          }

          if (organEntries.length > 0 && updatePointerNdc(e.clientX, e.clientY)) {
            raycaster.setFromCamera(pointerNdc, camera);
            const hits = raycaster.intersectObjects(
              organEntries.filter((o) => o.mesh.visible).map((o) => o.mesh),
              false,
            );
            if (hits.length > 0) {
              const hitMesh = hits[0].object;
              const hitName = hitMesh.userData.meshName as string;
              st.hoveredMeshName = hitName;
              canvas.style.cursor = 'pointer';
              setHoveredOrganLabel((hitMesh.userData.displayName as string) || null);
            } else {
              st.hoveredMeshName = null;
              canvas.style.cursor = 'grab';
              setHoveredOrganLabel(null);
            }
          }
        };

        const handlePointerUp = (e: PointerEvent) => {
          const st = cameraStateRef.current;
          const wasClick = st.isDragging && st.dragDistance < 6;
          st.isDragging = false;
          try {
            canvas.releasePointerCapture?.(e.pointerId);
          } catch {
            // ignore
          }

          if (wasClick && organEntries.length > 0 && updatePointerNdc(e.clientX, e.clientY)) {
            raycaster.setFromCamera(pointerNdc, camera);
            const hits = raycaster.intersectObjects(
              organEntries.filter((o) => o.mesh.visible).map((o) => o.mesh),
              false,
            );
            if (hits.length > 0) {
              const hitMeshName = hits[0].object.userData.meshName as string | undefined;
              if (hitMeshName) {
                const matched = findMarkerByMeshName(hitMeshName);
                if (matched) {
                  setHasInteracted(true);
                  trackLandingEvent('hero_interact', { action: 'mesh_click', marker: matched.id });
                  propsRef.current.onSelectMarker?.(matched.id);
                }
              }
            }
          }
        };

        canvas.addEventListener('pointerdown', handlePointerDown);
        canvas.addEventListener('pointermove', handlePointerMove);
        canvas.addEventListener('pointerup', handlePointerUp);
        canvas.addEventListener('pointercancel', handlePointerUp);

        const resizeObserver = new ResizeObserver((entries) => {
          const entry = entries[0];
          if (!entry) return;
          viewportW = Math.max(Math.round(entry.contentRect.width), 240);
          viewportH = Math.max(Math.round(entry.contentRect.height), 280);
          renderer.setSize(viewportW, viewportH, false);
          camera.aspect = viewportW / viewportH;
          camera.updateProjectionMatrix();
        });
        resizeObserver.observe(container);

        const intersectionObserver = new IntersectionObserver(
          (entries) => {
            isVisible = entries[0]?.isIntersecting ?? true;
          },
          { threshold: 0.05 },
        );
        intersectionObserver.observe(container);

        const handleVisibilityChange = () => {
          isDocumentVisible = !document.hidden;
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        const clock = new THREE.Clock();

        const animate = () => {
          if (isDisposed) return;
          rafId = window.requestAnimationFrame(animate);

          if (!isVisible || !isDocumentVisible) {
            clock.getDelta();
            return;
          }

          const dt = Math.min(clock.getDelta(), 0.05);
          const elapsed = clock.elapsedTime;
          const st = cameraStateRef.current;
          const {
            activeMarker: currentMarker,
            heartRateBpm: bpm,
            showCallouts: calloutsVisible,
            externalRotY: extRot,
            externalZoom: extZoom,
            externalCamY: extCamY,
            fullBodyView: isFullBody,
            layerMode: activeLayer,
          } = propsRef.current;

          // Smooth camera orbit framing full head (with Brain) + torso or full standing anatomy with clean headroom
          const targetCamY =
            typeof extCamY === 'number'
              ? extCamY
              : isFullBody
                ? 0.03
                : Math.min(0.68, Math.max(0.42, currentMarker.camera.camY + 0.14));
          const targetZoom =
            typeof extZoom === 'number'
              ? extZoom
              : isFullBody
                ? 3.12
                : Math.min(2.14, Math.max(currentMarker.camera.zoom + 0.44, 2.04));
          const idleSway = st.isDragging ? 0 : Math.sin(elapsed * 0.45) * 0.14;
          const targetRotY =
            (typeof extRot === 'number' ? extRot : currentMarker.camera.rotY) +
            st.userYawOffset +
            idleSway;

          const lerpAlpha = 1 - Math.exp(-5.2 * dt);
          st.camY += (targetCamY - st.camY) * lerpAlpha;
          st.zoom += (targetZoom - st.zoom) * lerpAlpha;
          st.rotY += (targetRotY - st.rotY) * lerpAlpha;

          pivot.rotation.y = st.rotY;
          pivot.rotation.x += (st.rotX - pivot.rotation.x) * lerpAlpha;
          camera.position.set(0, st.camY, st.zoom);
          camera.lookAt(0, st.camY - 0.02, 0);

          // Rotate pedestal rings (dashboard parity)
          pedestal.rings[0].rotation.z += dt * 0.35;
          pedestal.rings[1].rotation.z -= dt * 0.52;
          pedestal.rings[2].rotation.z += dt * 0.72;

          // Gentle floating dust drift
          if (particleField) {
            particleField.points.rotation.y = elapsed * 0.045;
            particleField.points.position.y = Math.sin(elapsed * 0.35) * 0.03;
          }

          // Volumetric scan sweep across torso
          st.scanY += st.scanDir * dt * 0.28;
          if (st.scanY < 0.14) {
            st.scanY = 0.14;
            st.scanDir = 1;
          } else if (st.scanY > 0.70) {
            st.scanY = 0.70;
            st.scanDir = -1;
          }
          bodyShellUniforms.uScanY.value = st.scanY;
          bodyShellUniforms.uTime.value = elapsed;
          pedestal.scanPlane.position.y = st.scanY;
          pedestal.scanPlane.visible = activeLayer !== 'vessels' && tier === 2;

          // Layer visibility & camera-facing shell dissolve
          if (shellMesh) {
            shellMesh.visible = activeLayer === 'all';
          }
          const goalDissolve = isFullBody ? 0.12 : 0.42;
          bodyShellUniforms.uDissolve.value +=
            (goalDissolve - bodyShellUniforms.uDissolve.value) * lerpAlpha;

          // Physiological animations
          const cardiacBeat = effects.computeCardiacPulse(elapsed, bpm);
          const breath = effects.computeBreathScale(elapsed);
          const activePulse = 0.5 + 0.5 * Math.sin(elapsed * 2.8);
          const knowledge = getOrganKnowledgeByMarkerId(currentMarker.id);

          let primaryActiveMesh: import('three').Mesh | null = null;

          for (const entry of organEntries) {
            const meshName = entry.meta.meshName;
            const isSelected = currentMarker.meshNames.includes(meshName);
            const isHovered = st.hoveredMeshName === meshName;

            // Layer filter
            if (activeLayer === 'vessels') {
              entry.mesh.visible = meshName === 'vasculature' || meshName === 'heart';
            } else {
              entry.mesh.visible = true;
            }

            // Preserve rich anatomical colours while giving the active organ radiant glow & emphasis
            const goalColor =
              isSelected && currentMarker.status === 'attention' && meshName === 'pancreas'
                ? attentionColor
                : entry.anatomicalColor;
            const goalEmissiveIntensity = isSelected
              ? 0.78 + activePulse * 0.32
              : isHovered
                ? 0.58
                : meshName === 'brain'
                  ? 0.48
                  : 0.28;
            const goalOpacity = isSelected
              ? 0.98
              : isHovered
                ? 0.85
                : meshName === 'brain'
                  ? 0.74
                  : 0.42;

            entry.material.color.lerp(goalColor, lerpAlpha);
            entry.material.emissive.lerp(entry.emissiveColor, lerpAlpha);
            entry.material.emissiveIntensity +=
              (goalEmissiveIntensity - entry.material.emissiveIntensity) * lerpAlpha;
            entry.material.opacity += (goalOpacity - entry.material.opacity) * lerpAlpha;

            // Living physiological scale
            if (meshName === 'heart') {
              const s = 1 + cardiacBeat * (isSelected ? 0.085 : 0.055);
              entry.mesh.scale.setScalar(s);
            } else if (meshName === 'lungs') {
              entry.mesh.scale.set(breath.xz, breath.y, breath.xz);
            } else {
              const s = isSelected ? 1 + 0.032 * activePulse : isHovered ? 1.03 : 1.0;
              const cur = entry.mesh.scale.x;
              entry.mesh.scale.setScalar(cur + (s - cur) * lerpAlpha);
            }

            if (meshName === currentMarker.meshNames[0]) {
              primaryActiveMesh = entry.mesh;
            }
          }

          // Smoothly glide the radial glow halo behind the primary active organ
          if (primaryActiveMesh) {
            haloTargetPos.copy(primaryActiveMesh.position);
            halo.sprite.position.lerp(haloTargetPos, lerpAlpha);
            haloColor.set(knowledge.accentHex);
            halo.material.color.lerp(haloColor, lerpAlpha);
            const haloSize = 0.28 + activePulse * 0.06;
            halo.sprite.scale.set(haloSize, haloSize, 1);
            halo.material.opacity = 0.36 + activePulse * 0.14;
          }

          renderer.render(scene, camera);

          // Imperatively project 3D organ centroids to floating callout pins (zero React re-renders)
          if (calloutsVisible && !compact && organEntries.length > 0 && viewportW >= 360) {
            pivot.updateMatrixWorld();
            camera.updateMatrixWorld();

            for (const marker of BODY_ATLAS_MARKERS) {
              const btn = calloutButtonRefs.current[marker.id];
              const line = calloutLineRefs.current[marker.id];
              const dot = calloutDotRefs.current[marker.id];
              if (!btn) continue;

              const targetEntry = organEntries.find((o) => o.meta.meshName === marker.meshNames[0]);
              if (!targetEntry || !targetEntry.mesh.visible) {
                btn.style.opacity = '0';
                continue;
              }

              targetEntry.mesh.getWorldPosition(tempWorldPos);
              const pt = effects.projectWorldToScreen(tempWorldPos, camera, viewportW, viewportH);
              const offset = CALLOUT_OFFSETS[marker.id];
              const chipX = Math.max(66, Math.min(viewportW - 66, pt.x + offset.dx));
              const chipY = Math.max(54, Math.min(viewportH - 58, pt.y + offset.dy));

              if (pt.visible && pt.y > 24 && pt.y < viewportH - 24) {
                btn.style.opacity = '1';
                btn.style.transform = `translate3d(${chipX}px, ${chipY}px, 0) translate(-50%, -50%)`;
                if (line) {
                  line.setAttribute('x1', String(pt.x));
                  line.setAttribute('y1', String(pt.y));
                  line.setAttribute('x2', String(chipX));
                  line.setAttribute('y2', String(chipY));
                  line.style.opacity = marker.id === currentMarker.id ? '0.85' : '0.32';
                }
                if (dot) {
                  dot.setAttribute('cx', String(pt.x));
                  dot.setAttribute('cy', String(pt.y));
                  dot.style.opacity = '1';
                }
              } else {
                btn.style.opacity = '0';
                if (line) line.style.opacity = '0';
                if (dot) dot.style.opacity = '0';
              }
            }
          }
        };

        animate();

        cleanupHandlers = () => {
          window.cancelAnimationFrame(rafId);
          canvas.removeEventListener('pointerdown', handlePointerDown);
          canvas.removeEventListener('pointermove', handlePointerMove);
          canvas.removeEventListener('pointerup', handlePointerUp);
          canvas.removeEventListener('pointercancel', handlePointerUp);
          document.removeEventListener('visibilitychange', handleVisibilityChange);
          resizeObserver.disconnect();
          intersectionObserver.disconnect();
          geometriesToDispose.forEach((g) => g.dispose());
          materialsToDispose.forEach((m) => m.dispose());
          texturesToDispose.forEach((t) => t.dispose());
          studioEnv.dispose();
          renderer.dispose();
        };
      } catch {
        if (!isDisposed) setWebglFailed(true);
      }
    };

    void initScene();

    return () => {
      isDisposed = true;
      cleanupHandlers?.();
    };
  }, [shouldHydrate3D, tier, webglFailed, compact, resolvedSex]);

  const knowledge = getOrganKnowledgeByMarkerId(activeMarker.id);

  const cycleLayer = () => {
    setHasInteracted(true);
    setLayerMode((prev) => (prev === 'all' ? 'organs' : prev === 'organs' ? 'vessels' : 'all'));
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden ${
        framed
          ? 'rounded-[30px] bg-gradient-to-b from-[#0C193D]/85 via-[#07112B]/90 to-[#050B1F]/95 border border-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_30px_80px_-24px_rgba(2,6,23,0.85),0_0_55px_-22px_rgba(56,189,248,0.3)]'
          : 'rounded-[32px] bg-gradient-to-b from-[#0E1E4A]/45 via-[#07112B]/35 to-transparent border border-white/[0.08]'
      } ${
        compact ? 'h-[330px] sm:h-[370px]' : 'h-[370px] sm:h-[460px] lg:h-[560px]'
      } ${className}`}
    >
      {/* Top 1px specular glass edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-sky-300/45 to-transparent z-20"
      />

      {/* Aurora volumetric glow behind the 3D body keyed to active organ colour */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          background: `radial-gradient(58% 54% at 50% 45%, ${knowledge.accentHex}2a 0%, rgba(56, 189, 248, 0.14) 36%, rgba(129, 140, 248, 0.10) 62%, transparent 82%)`,
        }}
      />

      {/* Instant LCP poster & Tier 0 / WebGL fallback */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ease-out ${
          modelReady && !webglFailed && tier > 0 ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <BodyAtlasPoster
          activeMarker={activeMarker}
          onSelectMarker={(id) => {
            setHasInteracted(true);
            onSelectMarker?.(id);
          }}
          showHint={!compact}
          isLoading3D={tier > 0 && !webglFailed && !modelReady}
        />
      </div>

      {/* Live WebGL Canvas */}
      {tier > 0 && !webglFailed && (
        <canvas
          ref={canvasRef}
          className={`relative z-10 block w-full h-full touch-pan-y transition-opacity duration-500 ease-out ${
            modelReady ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ cursor: 'grab' }}
          aria-label={`Interactive 3D Digital Twin highlighting ${activeMarker.copy.en.organTitle}`}
        />
      )}

      {/* 3D-to-2D Projected Leader Lines & Interactive Callout Chips (desktop/tablet when 3D is live) */}
      {showCallouts && !compact && modelReady && tier > 0 && !webglFailed && (
        <div className="pointer-events-none hidden sm:block absolute inset-0 z-20 overflow-hidden">
          <svg className="absolute inset-0 w-full h-full" aria-hidden="true">
            {BODY_ATLAS_MARKERS.map((marker) => {
              const mk = getOrganKnowledgeByMarkerId(marker.id);
              return (
                <g key={marker.id}>
                  <line
                    ref={(el) => {
                      calloutLineRefs.current[marker.id] = el;
                    }}
                    stroke={mk.accentHex}
                    strokeWidth={marker.id === activeMarker.id ? 1.5 : 1}
                    strokeDasharray={marker.id === activeMarker.id ? undefined : '3 3'}
                    style={{ opacity: 0 }}
                  />
                  <circle
                    ref={(el) => {
                      calloutDotRefs.current[marker.id] = el;
                    }}
                    r={marker.id === activeMarker.id ? 3.5 : 2.5}
                    fill={mk.accentHex}
                    style={{ opacity: 0 }}
                  />
                </g>
              );
            })}
          </svg>

          {BODY_ATLAS_MARKERS.map((marker) => {
            const isSelected = marker.id === activeMarker.id;
            const mk = getOrganKnowledgeByMarkerId(marker.id);
            const offset = CALLOUT_OFFSETS[marker.id];
            return (
              <button
                key={marker.id}
                ref={(el) => {
                  calloutButtonRefs.current[marker.id] = el;
                }}
                type="button"
                onClick={() => {
                  setHasInteracted(true);
                  trackLandingEvent('hero_interact', { action: 'callout_click', marker: marker.id });
                  onSelectMarker?.(marker.id);
                }}
                style={{ opacity: 0, willChange: 'transform' }}
                className={`pointer-events-auto absolute top-0 left-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md border transition-[background-color,border-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 ${
                  isSelected
                    ? 'bg-[#081533]/92 text-white border-white/35 shadow-[0_0_24px_-4px_rgba(45,212,191,0.55)]'
                    : 'bg-[#060E24]/78 text-slate-200 border-white/12 hover:bg-[#0D1C42]/92 hover:border-white/25'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: mk.accentHex,
                    boxShadow: isSelected ? `0 0 10px ${mk.accentHex}` : undefined,
                  }}
                />
                <span className="tabular-nums whitespace-nowrap">{offset.shortValue}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Top-left active organ / hover status pill */}
      <div className="pointer-events-none absolute top-4 left-4 z-30 flex items-center gap-2 rounded-full bg-[#060E26]/82 border border-white/15 px-3 py-1.5 backdrop-blur-md shadow-lg">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{
            backgroundColor: knowledge.accentHex,
            boxShadow: `0 0 12px ${knowledge.accentHex}`,
          }}
        />
        <span className="text-xs font-semibold text-white">
          {hoveredOrganLabel ?? activeMarker.copy.en.organTitle}
        </span>
      </div>

      {/* Top-right interactive 3D controls (Male/Female, Layers, Full body, Reset) */}
      {!compact && modelReady && tier > 0 && !webglFailed && (
        <div className="absolute top-4 right-4 z-30 flex items-center gap-1.5">
          <div
            role="group"
            aria-label="Choose 3D body reference model"
            className="inline-flex items-center rounded-full bg-[#060E26]/86 border border-white/15 p-0.5 backdrop-blur-md"
          >
            {(['male', 'female'] as const).map((sex) => {
              const active = resolvedSex === sex;
              return (
                <button
                  key={sex}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectSex(sex)}
                  className={`px-2 py-1 rounded-full text-[11px] font-semibold capitalize transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                    active
                      ? 'bg-gradient-to-r from-teal-400 to-sky-400 text-[#050B1F]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {sex === 'male' ? 'Male' : 'Female'}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={cycleLayer}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#060E26]/82 hover:bg-[#10204C] border border-white/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-100 backdrop-blur-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
            aria-label={`Switch anatomy layer (current: ${layerMode})`}
          >
            <Layers className="w-3.5 h-3.5 text-sky-300" />
            <span className="capitalize">{layerMode}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setHasInteracted(true);
              setFullBodyView((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#060E26]/82 hover:bg-[#10204C] border border-white/15 px-2.5 py-1.5 text-[11px] font-medium text-slate-100 backdrop-blur-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
            aria-label={fullBodyView ? 'Focus on selected organ' : 'Show full body'}
          >
            {fullBodyView ? (
              <Minimize2 className="w-3.5 h-3.5 text-teal-300" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 text-teal-300" />
            )}
            <span className="hidden sm:inline">{fullBodyView ? 'Focus organ' : 'Full body'}</span>
          </button>

          {hasInteracted && (
            <button
              type="button"
              onClick={() => {
                cameraStateRef.current.userYawOffset = 0;
                cameraStateRef.current.rotX = 0.04;
                setFullBodyView(false);
                setLayerMode('all');
              }}
              className="inline-flex items-center justify-center rounded-full bg-[#060E26]/82 hover:bg-[#10204C] border border-white/15 p-1.5 text-slate-200 hover:text-white backdrop-blur-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              aria-label="Reset 3D angle"
              title="Reset 3D angle"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Bottom interaction cue */}
      {!compact && modelReady && tier > 0 && !webglFailed && (
        <div className="pointer-events-none absolute bottom-3.5 inset-x-4 z-30 flex items-center justify-between text-[11px] text-slate-200/90">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#060E26]/80 border border-white/12 px-3 py-1 backdrop-blur-md">
            <MoveHorizontal className="w-3.5 h-3.5 text-teal-300" />
            Drag 360° · Tap any organ to explore
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#060E26]/80 border border-white/12 px-2.5 py-1 backdrop-blur-md text-sky-200 tabular-nums">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
            {heartRateBpm} bpm
          </span>
        </div>
      )}
    </div>
  );
};

export default BodyAtlas3D;

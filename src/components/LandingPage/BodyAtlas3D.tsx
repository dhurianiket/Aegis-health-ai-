import React, { useEffect, useRef, useState } from 'react';
import { Layers, Maximize2, Minimize2, MoveHorizontal, RotateCcw } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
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

/** Side offsets so 3D projected callout pins sit cleanly beside organs without colliding */
const CALLOUT_OFFSETS: Record<BodyAtlasMarker['id'], { dx: number; dy: number; shortValue: string }> = {
  b12: { dx: -88, dy: 4, shortValue: 'B12 215' },
  hemoglobin: { dx: -92, dy: -26, shortValue: 'Hb 13.8' },
  ldl: { dx: 82, dy: -20, shortValue: 'LDL 142' },
  alt: { dx: -92, dy: 6, shortValue: 'ALT 34' },
  hba1c: { dx: 86, dy: 18, shortValue: 'HbA1c 5.8%' },
  creatinine: { dx: -92, dy: 38, shortValue: 'Cr 0.9' },
};

const AtlasLoadingOverlay: React.FC<{
  accentHex: string;
  unavailable: boolean;
  onRetry?: () => void;
}> = ({ accentHex, unavailable, onRetry }) => (
  <div className="relative w-full h-full flex items-center justify-center select-none overflow-hidden px-6">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{
        background: `radial-gradient(62% 54% at 50% 45%, ${accentHex}26 0%, rgba(56, 189, 248, 0.12) 40%, rgba(129, 140, 248, 0.08) 68%, transparent 82%)`,
      }}
    />

    {unavailable ? (
      <div className="relative z-10 text-center max-w-xs space-y-3 rounded-2xl bg-[#07122D]/85 border border-white/15 p-5 backdrop-blur-md">
        <p className="text-sm font-semibold text-white">3D WebGL view unavailable on this browser</p>
        <p className="text-xs text-slate-300 leading-relaxed">
          Your device blocked or ran out of 3D WebGL acceleration. You can retry loading the interactive 3D anatomy or inspect every marker below.
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-teal-400 to-sky-400 text-[#050B1F] font-bold text-xs px-4 py-2 transition-[filter,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry 3D view</span>
          </button>
        )}
      </div>
    ) : (
      <div className="relative z-10 flex flex-col items-center gap-3 text-center">
        <div className="relative h-14 w-14 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border-2 border-teal-400/25" />
          <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-teal-300 border-r-sky-400 animate-spin" />
          <div
            className="h-3 w-3 rounded-full"
            style={{
              backgroundColor: accentHex,
              boxShadow: `0 0 16px ${accentHex}`,
            }}
          />
        </div>
        <p className="text-xs font-medium text-sky-100/90 tracking-wide">
          Loading 3D Digital Twin…
        </p>
      </div>
    )}
  </div>
);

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
  const prefersReducedMotion = Boolean(useReducedMotion());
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
  const [retryToken, setRetryToken] = useState(0);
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
    prefersReducedMotion,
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
      prefersReducedMotion,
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
    prefersReducedMotion,
  ]);

  // Immediate post-first-paint hydration (never waits on window.load, which stalls on slow/blocked mobile third-party requests)
  useEffect(() => {
    if (tier === 0 || webglFailed) {
      setShouldHydrate3D(false);
      return;
    }

    let cancelled = false;
    const raf = window.requestAnimationFrame(() => {
      if (!cancelled) setShouldHydrate3D(true);
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [tier, webglFailed, retryToken]);

  // Gentle idle auto-tour cycling through markers every 6.5s until first interaction (disabled under Reduce Motion)
  useEffect(() => {
    if (!autoTour || hasInteracted || prefersReducedMotion || tier === 0 || !onSelectMarker) return;
    const interval = window.setInterval(() => {
      const idx = BODY_ATLAS_MARKERS.findIndex((m) => m.id === propsRef.current.activeMarker.id);
      const next = BODY_ATLAS_MARKERS[(idx + 1) % BODY_ATLAS_MARKERS.length];
      onSelectMarker(next.id);
    }, 6500);
    return () => window.clearInterval(interval);
  }, [autoTour, hasInteracted, prefersReducedMotion, tier, onSelectMarker]);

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

        const isTouchViewport =
          typeof window !== 'undefined' &&
          (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768);

        let renderer: import('three').WebGLRenderer;
        try {
          renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: true,
            powerPreference: isTouchViewport ? 'default' : tier === 2 ? 'high-performance' : 'default',
          });
        } catch {
          renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: false,
            alpha: true,
            powerPreference: 'default',
          });
        }

        let viewportW = Math.max(container.clientWidth, 280);
        let viewportH = Math.max(container.clientHeight, 320);
        const maxDpr = isTouchViewport ? 1.5 : tier === 2 ? 1.85 : 1.25;

        renderer.setSize(viewportW, viewportH, false);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.22;

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(36, viewportW / viewportH, 0.05, 45);
        camera.position.set(0, cameraStateRef.current.camY, cameraStateRef.current.zoom);

        // Studio PMREM image-based environment lighting runs asynchronously on capable non-touch desktop devices
        // (never blocks GLB streaming and avoids Metal/WebKit HalfFloat FBO pressure on iPhones)
        let disposeStudioEnv: () => void = () => {};
        if (tier === 2 && !isTouchViewport && !propsRef.current.prefersReducedMotion) {
          void effects.createStudioEnvironment(THREE, renderer).then((studioEnv) => {
            if (isDisposed) {
              studioEnv.dispose();
              return;
            }
            disposeStudioEnv = studioEnv.dispose;
            if (studioEnv.envTexture) {
              scene.environment = studioEnv.envTexture;
              scene.environmentIntensity = 0.52;
            }
          });
        }

        // Aurora 4-point medical studio lighting (teal key, sky fill, indigo rim)
        const ambientLight = new THREE.AmbientLight(0xdbeafe, 1.12);
        scene.add(ambientLight);

        const keyLight = new THREE.DirectionalLight(0xffffff, 2.35);
        keyLight.position.set(1.9, 2.6, 3.2);
        scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0x38bdf8, 1.7);
        fillLight.position.set(-2.5, 0.9, 2.1);
        scene.add(fillLight);

        const rimLight = new THREE.DirectionalLight(0x818cf8, 2.05);
        rimLight.position.set(0.3, -1.6, -2.6);
        scene.add(rimLight);

        const pivot = new THREE.Group();
        scene.add(pivot);

        const { material: bodyShellMaterial, uniforms: bodyShellUniforms } = createBodyShellMaterial({
          rimColor: 0x2dd4bf,
          secondaryRimColor: 0x818cf8,
          coreColor: 0x0a1c3f,
          scanActive: propsRef.current.prefersReducedMotion ? 0.0 : tier === 2 ? 0.65 : 0.35,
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

        // Tier 2 ambient aurora dust field (skipped on touch phones & Reduce Motion for 60fps iOS smoothness)
        let particleField: ReturnType<typeof effects.createAmbientParticles> | null = null;
        if (tier === 2 && !isTouchViewport && !propsRef.current.prefersReducedMotion) {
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
        if (isDisposed) {
          disposeStudioEnv();
          renderer.dispose();
          return;
        }

        const handleLoadedGltf = (
          gltf: { scene: import('three').Group },
          sourceUrl: string,
          allowFallback: boolean,
        ) => {
          if (isDisposed) {
            gltf.scene.traverse((child) => {
              const m = child as import('three').Mesh;
              if (m.isMesh) m.geometry?.dispose();
            });
            return;
          }

          try {
            gltf.scene.updateMatrixWorld(true);
            const rawMeshes: import('three').Mesh[] = [];
            gltf.scene.traverse((child) => {
              if ((child as import('three').Mesh).isMesh) {
                rawMeshes.push(child as import('three').Mesh);
              }
            });

            if (rawMeshes.length === 0) {
              throw new Error('GLB contained zero meshes');
            }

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
          } catch {
            if (allowFallback && sourceUrl !== glbFallbackPath) {
              loadAnatomyAsset(glbFallbackPath, false);
              return;
            }
            if (!isDisposed) setWebglFailed(true);
          }
        };

        const loadAnatomyAsset = (url: string, allowFallback: boolean) => {
          loader.load(
            url,
            (gltf) => handleLoadedGltf(gltf, url, allowFallback),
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

        const handleContextLost = (e: Event) => {
          e.preventDefault();
        };
        const handleContextRestored = () => {
          renderer.setSize(viewportW, viewportH, false);
        };
        canvas.addEventListener('webglcontextlost', handleContextLost, false);
        canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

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
            prefersReducedMotion: reducedMotion,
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
          const idleSway = st.isDragging || reducedMotion ? 0 : Math.sin(elapsed * 0.45) * 0.14;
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

          if (!reducedMotion) {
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
          }
          bodyShellUniforms.uScanY.value = st.scanY;
          bodyShellUniforms.uScanActive.value = reducedMotion ? 0.0 : tier === 2 ? 0.65 : 0.35;
          bodyShellUniforms.uTime.value = reducedMotion ? 0.0 : elapsed;
          pedestal.scanPlane.position.y = st.scanY;
          pedestal.scanPlane.visible = !reducedMotion && activeLayer !== 'vessels' && tier === 2 && !isTouchViewport;

          // Layer visibility & camera-facing shell dissolve
          if (shellMesh) {
            shellMesh.visible = activeLayer === 'all';
          }
          const goalDissolve = isFullBody ? 0.12 : 0.42;
          bodyShellUniforms.uDissolve.value +=
            (goalDissolve - bodyShellUniforms.uDissolve.value) * lerpAlpha;

          // Physiological animations (static under Reduce Motion while keeping 3D live & interactive)
          const cardiacBeat = reducedMotion ? 0 : effects.computeCardiacPulse(elapsed, bpm);
          const breath = reducedMotion ? { xz: 1, y: 1 } : effects.computeBreathScale(elapsed);
          const activePulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(elapsed * 2.8);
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
          canvas.removeEventListener('webglcontextlost', handleContextLost);
          canvas.removeEventListener('webglcontextrestored', handleContextRestored);
          document.removeEventListener('visibilitychange', handleVisibilityChange);
          resizeObserver.disconnect();
          intersectionObserver.disconnect();
          geometriesToDispose.forEach((g) => g.dispose());
          materialsToDispose.forEach((m) => m.dispose());
          texturesToDispose.forEach((t) => t.dispose());
          disposeStudioEnv();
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
  }, [shouldHydrate3D, tier, webglFailed, compact, resolvedSex, retryToken]);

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
        compact ? 'h-[330px] sm:h-[370px]' : 'h-[400px] sm:h-[460px] lg:h-[560px]'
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

      {/* Minimal Aurora loading overlay while 3D WebGL streams (no 2D cartoon silhouette) */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 ease-out ${
          modelReady && !webglFailed && tier > 0 ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <AtlasLoadingOverlay
          accentHex={knowledge.accentHex}
          unavailable={tier === 0 || webglFailed}
          onRetry={
            webglFailed
              ? () => {
                  setWebglFailed(false);
                  setModelReady(false);
                  setRetryToken((n) => n + 1);
                }
              : undefined
          }
        />
      </div>

      {/* Live WebGL Canvas — fresh keyed canvas per model/tier prevents WebKit context reuse failures */}
      {tier > 0 && !webglFailed && (
        <canvas
          key={`atlas-canvas-${resolvedSex}-${tier}-${retryToken}`}
          ref={canvasRef}
          className={`relative z-10 block w-full h-full touch-pan-y transition-opacity duration-300 ease-out ${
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

      {/* Top bar: active organ pill + interactive 3D controls (responsive non-overlapping flex layout for 390px iPhone+) */}
      <div className="pointer-events-none absolute top-3 inset-x-3 sm:top-4 sm:inset-x-4 z-30 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 max-w-[46%] sm:max-w-none rounded-full bg-[#060E26]/82 border border-white/15 px-2.5 sm:px-3 py-1 sm:py-1.5 backdrop-blur-md shadow-lg">
          <span
            className="h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full shrink-0"
            style={{
              backgroundColor: knowledge.accentHex,
              boxShadow: `0 0 12px ${knowledge.accentHex}`,
            }}
          />
          <span className="text-[11px] sm:text-xs font-semibold text-white truncate">
            {hoveredOrganLabel ?? activeMarker.copy.en.organTitle}
          </span>
        </div>

        {/* Interactive 3D controls (Male/Female, Layers, Full body, Reset) */}
        {!compact && modelReady && tier > 0 && !webglFailed && (
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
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
                    className={`px-2 py-1 rounded-full text-[10px] sm:text-[11px] font-semibold capitalize transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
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
              className="inline-flex items-center gap-1 sm:gap-1.5 rounded-full bg-[#060E26]/82 hover:bg-[#10204C] border border-white/15 px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-[11px] font-medium text-sky-100 backdrop-blur-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              aria-label={`Switch anatomy layer (current: ${layerMode})`}
            >
              <Layers className="w-3.5 h-3.5 text-sky-300" />
              <span className="hidden sm:inline capitalize">{layerMode}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setHasInteracted(true);
                setFullBodyView((prev) => !prev);
              }}
              className="inline-flex items-center gap-1 sm:gap-1.5 rounded-full bg-[#060E26]/82 hover:bg-[#10204C] border border-white/15 px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-[11px] font-medium text-slate-100 backdrop-blur-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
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
      </div>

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

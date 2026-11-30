import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, MoveHorizontal, RotateCcw } from 'lucide-react';
import { useGraphicsTier, type GraphicsTier } from '../../hooks/useGraphicsTier';
import type { AnatomicalMeshMeta } from '../../lib/three/anatomy';
import {
  findMarkerByMeshName,
  type BodyAtlasMarker,
} from './bodyAtlasData';

export interface BodyAtlas3DProps {
  activeMarker: BodyAtlasMarker;
  onSelectMarker?: (markerId: BodyAtlasMarker['id']) => void;
  /** Optional external rotation offset (e.g. scroll-linked storytelling) */
  externalRotY?: number;
  /** Optional external camera zoom override */
  externalZoom?: number;
  /** Optional external camera Y override */
  externalCamY?: number;
  /** Compact variant used inside secondary sections */
  compact?: boolean;
  className?: string;
}

interface OrganBeacon {
  id: BodyAtlasMarker['id'];
  label: string;
  cx: number;
  cy: number;
  meshNames: ReadonlyArray<string>;
}

const POSTER_BEACONS: ReadonlyArray<OrganBeacon> = [
  { id: 'hemoglobin', label: 'Blood & lungs', cx: 146, cy: 132, meshNames: ['vasculature', 'lungs'] },
  { id: 'ldl', label: 'Heart & vessels', cx: 162, cy: 144, meshNames: ['heart', 'vasculature'] },
  { id: 'alt', label: 'Liver', cx: 128, cy: 178, meshNames: ['liver'] },
  { id: 'hba1c', label: 'Pancreas', cx: 156, cy: 186, meshNames: ['pancreas'] },
  { id: 'creatinine', label: 'Kidneys', cx: 176, cy: 202, meshNames: ['kidney_left', 'kidney_right'] },
];

const BodyAtlasPoster: React.FC<{
  activeMarker: BodyAtlasMarker;
  onSelectMarker?: (markerId: BodyAtlasMarker['id']) => void;
  showHint?: boolean;
  isLoading3D?: boolean;
}> = ({ activeMarker, onSelectMarker, showHint = true, isLoading3D = false }) => {
  const isAttention = activeMarker.status === 'attention';
  const accentHex = isAttention ? '#F59E0B' : '#2DD4BF';
  const accentSoft = isAttention ? 'rgba(245, 158, 11, 0.22)' : 'rgba(45, 212, 191, 0.20)';

  return (
    <div className="relative w-full h-full flex items-center justify-center select-none overflow-hidden">
      {/* Volumetric backdrop glow keyed to active status */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          background: `radial-gradient(58% 52% at 50% 44%, ${accentSoft} 0%, rgba(13, 148, 136, 0.08) 45%, transparent 74%)`,
        }}
      />

      <svg
        viewBox="0 0 300 420"
        className="relative z-10 w-full max-w-[270px] h-auto max-h-[86%] drop-shadow-[0_14px_34px_rgba(0,0,0,0.55)]"
        role="img"
        aria-label={`Interactive human anatomy preview highlighting ${activeMarker.copy.en.organTitle}`}
      >
        <defs>
          <linearGradient id="aegisBodyRim" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#5EEAD4" stopOpacity="0.65" />
            <stop offset="50%" stopColor="#2DD4BF" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id="aegisBodyFill" x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="#0F293A" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#05101F" stopOpacity="0.65" />
          </linearGradient>
          <radialGradient id="aegisOrganGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accentHex} stopOpacity="0.85" />
            <stop offset="60%" stopColor={accentHex} stopOpacity="0.24" />
            <stop offset="100%" stopColor={accentHex} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Minimal architectural reference rings */}
        <ellipse
          cx="150"
          cy="388"
          rx="86"
          ry="14"
          fill="none"
          stroke="rgba(45, 212, 191, 0.22)"
          strokeWidth="1"
        />
        <ellipse
          cx="150"
          cy="388"
          rx="54"
          ry="8"
          fill="none"
          stroke="rgba(148, 163, 184, 0.14)"
          strokeWidth="1"
          strokeDasharray="3 4"
        />

        {/* Sculpted human head & torso silhouette */}
        <ellipse
          cx="150"
          cy="48"
          rx="24"
          ry="29"
          fill="url(#aegisBodyFill)"
          stroke="url(#aegisBodyRim)"
          strokeWidth="1.4"
        />
        <path
          d="M136 74 C136 86 124 91 104 97 C86 102 74 114 70 138 L58 228 C56 240 65 247 75 243 L89 166 L94 252 C95 274 96 296 98 378 L136 378 L145 278 C147 268 153 268 155 278 L164 378 L202 378 C204 296 205 274 206 252 L211 166 L225 243 C235 247 244 240 242 228 L230 138 C226 114 214 102 196 97 C176 91 164 86 164 74 Z"
          fill="url(#aegisBodyFill)"
          stroke="url(#aegisBodyRim)"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* Subtle rib & centerline architectural guides */}
        <line
          x1="150"
          y1="88"
          x2="150"
          y2="256"
          stroke="rgba(148, 163, 184, 0.16)"
          strokeWidth="1"
          strokeDasharray="2 5"
        />
        <path
          d="M114 128 C126 118 174 118 186 128 M112 146 C126 136 174 136 188 146 M115 164 C128 156 172 156 185 164"
          fill="none"
          stroke="rgba(148, 163, 184, 0.14)"
          strokeWidth="1"
          strokeLinecap="round"
        />

        {/* Subtle organ contours */}
        <ellipse
          cx="128"
          cy="178"
          rx="20"
          ry="12"
          fill={activeMarker.id === 'alt' ? 'rgba(45, 212, 191, 0.34)' : 'rgba(148, 163, 184, 0.10)'}
          stroke={activeMarker.id === 'alt' ? '#2DD4BF' : 'rgba(148, 163, 184, 0.2)'}
          strokeWidth="1"
        />
        <ellipse
          cx="157"
          cy="144"
          rx="13"
          ry="15"
          fill={activeMarker.id === 'ldl' ? 'rgba(245, 158, 11, 0.36)' : 'rgba(148, 163, 184, 0.10)'}
          stroke={activeMarker.id === 'ldl' ? '#F59E0B' : 'rgba(148, 163, 184, 0.2)'}
          strokeWidth="1"
        />
        <rect
          x="139"
          y="181"
          width="34"
          height="11"
          rx="5.5"
          fill={activeMarker.id === 'hba1c' ? 'rgba(245, 158, 11, 0.38)' : 'rgba(148, 163, 184, 0.10)'}
          stroke={activeMarker.id === 'hba1c' ? '#F59E0B' : 'rgba(148, 163, 184, 0.2)'}
          strokeWidth="1"
        />
        <ellipse
          cx="126"
          cy="202"
          rx="8"
          ry="12"
          fill={activeMarker.id === 'creatinine' ? 'rgba(45, 212, 191, 0.36)' : 'rgba(148, 163, 184, 0.10)'}
          stroke={activeMarker.id === 'creatinine' ? '#2DD4BF' : 'rgba(148, 163, 184, 0.2)'}
          strokeWidth="1"
        />
        <ellipse
          cx="174"
          cy="202"
          rx="8"
          ry="12"
          fill={activeMarker.id === 'creatinine' ? 'rgba(45, 212, 191, 0.36)' : 'rgba(148, 163, 184, 0.10)'}
          stroke={activeMarker.id === 'creatinine' ? '#2DD4BF' : 'rgba(148, 163, 184, 0.2)'}
          strokeWidth="1"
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
              {isActive && <circle cx={beacon.cx} cy={beacon.cy} r="28" fill="url(#aegisOrganGlow)" />}
              <circle
                cx={beacon.cx}
                cy={beacon.cy}
                r={isActive ? 6.5 : 4}
                fill={isActive ? accentHex : '#64748B'}
                stroke="#040B16"
                strokeWidth="1.5"
              />
            </g>
          );
        })}
      </svg>

      {showHint && isLoading3D && (
        <div className="pointer-events-none absolute bottom-4 left-4 text-[11px] font-medium text-slate-400">
          Loading interactive 3D anatomy…
        </div>
      )}
    </div>
  );
};

export const BodyAtlas3D: React.FC<BodyAtlas3DProps> = ({
  activeMarker,
  onSelectMarker,
  externalRotY,
  externalZoom,
  externalCamY,
  compact = false,
  className = '',
}) => {
  const tier: GraphicsTier = useGraphicsTier();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [shouldHydrate3D, setShouldHydrate3D] = useState(false);
  const [modelReady, setModelReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [fullBodyView, setFullBodyView] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  const propsRef = useRef({
    activeMarker,
    onSelectMarker,
    externalRotY,
    externalZoom,
    externalCamY,
    fullBodyView,
  });

  useEffect(() => {
    propsRef.current = {
      activeMarker,
      onSelectMarker,
      externalRotY,
      externalZoom,
      externalCamY,
      fullBodyView,
    };
  }, [activeMarker, onSelectMarker, externalRotY, externalZoom, externalCamY, fullBodyView]);

  // Defer WebGL hydration briefly so the poster + hero headline paint as fast LCP first
  useEffect(() => {
    if (tier === 0 || webglFailed) {
      setShouldHydrate3D(false);
      return;
    }

    let cancelled = false;
    const activate = () => {
      if (!cancelled) setShouldHydrate3D(true);
    };

    const idleWindow = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof idleWindow.requestIdleCallback === 'function') {
      const id = idleWindow.requestIdleCallback(activate, { timeout: 260 });
      return () => {
        cancelled = true;
        idleWindow.cancelIdleCallback?.(id);
      };
    }

    const timer = window.setTimeout(activate, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [tier, webglFailed]);

  const cameraStateRef = useRef({
    rotY: activeMarker.camera.rotY,
    rotX: 0.04,
    userYawOffset: 0,
    zoom: compact ? 2.05 : 1.62,
    camY: compact ? 0.36 : 0.43,
    isDragging: false,
    dragDistance: 0,
    prevX: 0,
    prevY: 0,
    scanY: 0.62,
    scanDir: -1,
  });

  // Reset manual drag offset whenever user picks a new lab row so camera cleanly frames the new organ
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
        const [THREE, { GLTFLoader }, anatomy] = await Promise.all([
          import('three'),
          import('three/examples/jsm/loaders/GLTFLoader.js'),
          import('../../lib/three/anatomy'),
        ]);
        const { ANATOMICAL_ORGAN_MAP, NIH_ANATOMY_GLB_PATH, createBodyShellMaterial } = anatomy;

        if (isDisposed || !containerRef.current || !canvasRef.current) return;

        const renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: tier === 2,
          alpha: true,
          powerPreference: tier === 2 ? 'high-performance' : 'default',
        });

        const initialWidth = Math.max(container.clientWidth, 280);
        const initialHeight = Math.max(container.clientHeight, 340);
        const maxDpr = tier === 2 ? 1.75 : 1;

        renderer.setSize(initialWidth, initialHeight, false);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(36, initialWidth / initialHeight, 0.05, 40);
        camera.position.set(0, cameraStateRef.current.camY, cameraStateRef.current.zoom);

        // Restrained 3-point obsidian studio lighting (no rainbow rim wash)
        const ambientLight = new THREE.AmbientLight(0xe2f1f8, 1.25);
        scene.add(ambientLight);

        const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
        keyLight.position.set(1.8, 2.4, 3.0);
        scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0x2dd4bf, 1.35);
        fillLight.position.set(-2.4, 0.9, 1.8);
        scene.add(fillLight);

        const backLight = new THREE.DirectionalLight(0x94a3b8, 1.1);
        backLight.position.set(0.2, -1.2, -2.6);
        scene.add(backLight);

        const pivot = new THREE.Group();
        scene.add(pivot);

        const { material: bodyShellMaterial, uniforms: bodyShellUniforms } = createBodyShellMaterial({
          rimColor: 0x2dd4bf,
          coreColor: 0x06202a,
          scanActive: tier === 2 ? 0.16 : 0.0,
          shellOpacity: 0.88,
        });

        const organEntries: {
          mesh: import('three').Mesh;
          material: import('three').MeshPhysicalMaterial;
          meta: AnatomicalMeshMeta;
        }[] = [];

        const geometriesToDispose: import('three').BufferGeometry[] = [];
        const materialsToDispose: import('three').Material[] = [bodyShellMaterial];

        // Subtle anatomical base ring beneath the standing model
        const ringGeometry = new THREE.RingGeometry(0.32, 0.34, 64);
        const ringMaterial = new THREE.MeshBasicMaterial({
          color: 0x2dd4bf,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
        });
        const baseRing = new THREE.Mesh(ringGeometry, ringMaterial);
        baseRing.rotation.x = -Math.PI / 2;
        baseRing.position.y = -0.92;
        pivot.add(baseRing);
        geometriesToDispose.push(ringGeometry);
        materialsToDispose.push(ringMaterial);

        const loader = new GLTFLoader();
        loader.load(
          NIH_ANATOMY_GLB_PATH,
          (gltf) => {
            if (isDisposed) {
              gltf.scene.traverse((child) => {
                const m = child as import('three').Mesh;
                if (m.isMesh) m.geometry?.dispose();
              });
              return;
            }

            const rawMeshes: import('three').Mesh[] = [];
            gltf.scene.traverse((child) => {
              if ((child as import('three').Mesh).isMesh) {
                rawMeshes.push(child as import('three').Mesh);
              }
            });

            rawMeshes.forEach((rawMesh) => {
              const name = rawMesh.name;
              const geometry = rawMesh.geometry.clone();
              geometry.computeVertexNormals();
              geometriesToDispose.push(geometry);

              if (name === 'body_shell') {
                const shellMesh = new THREE.Mesh(geometry, bodyShellMaterial);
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

              const mat = new THREE.MeshPhysicalMaterial({
                color: 0x2dd4bf,
                emissive: 0x0d9488,
                emissiveIntensity: 0.2,
                roughness: 0.32,
                metalness: 0.08,
                clearcoat: 0.45,
                clearcoatRoughness: 0.28,
                transparent: true,
                opacity: 0.28,
                side: THREE.DoubleSide,
              });
              materialsToDispose.push(mat);

              const organMesh = new THREE.Mesh(geometry, mat);
              organMesh.position.copy(center);
              organMesh.name = name;
              organMesh.userData.meshName = name;
              organMesh.renderOrder = 3;
              pivot.add(organMesh);
              organEntries.push({ mesh: organMesh, material: mat, meta });
            });

            // Dispose original glTF scene geometries now that clones are mounted
            rawMeshes.forEach((m) => m.geometry?.dispose());
            setModelReady(true);
          },
          undefined,
          () => {
            if (!isDisposed) {
              setWebglFailed(true);
            }
          },
        );

        const raycaster = new THREE.Raycaster();
        const pointerNdc = new THREE.Vector2();
        const activeColorTeal = new THREE.Color(0x2dd4bf);
        const activeEmissiveTeal = new THREE.Color(0x0d9488);
        const activeColorAmber = new THREE.Color(0xfbbf24);
        const activeEmissiveAmber = new THREE.Color(0xd97706);
        const mutedColor = new THREE.Color(0x2d4a5e);
        const mutedEmissive = new THREE.Color(0x081c29);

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
            st.rotX = Math.max(-0.22, Math.min(0.24, st.rotX + dy * 0.004));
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
              organEntries.map((o) => o.mesh),
              false,
            );
            canvas.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
          }
        };

        const handlePointerUp = (e: PointerEvent) => {
          const st = cameraStateRef.current;
          const wasClick = st.isDragging && st.dragDistance < 6;
          st.isDragging = false;
          try {
            canvas.releasePointerCapture?.(e.pointerId);
          } catch {
            // ignore if pointer already released
          }

          if (wasClick && organEntries.length > 0 && updatePointerNdc(e.clientX, e.clientY)) {
            raycaster.setFromCamera(pointerNdc, camera);
            const hits = raycaster.intersectObjects(
              organEntries.map((o) => o.mesh),
              false,
            );
            if (hits.length > 0) {
              const hitMeshName = hits[0].object.userData.meshName as string | undefined;
              if (hitMeshName) {
                const matched = findMarkerByMeshName(hitMeshName);
                if (matched) {
                  setHasInteracted(true);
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
          const w = Math.max(Math.round(entry.contentRect.width), 240);
          const h = Math.max(Math.round(entry.contentRect.height), 300);
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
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
            externalRotY: extRot,
            externalZoom: extZoom,
            externalCamY: extCamY,
            fullBodyView: isFullBody,
          } = propsRef.current;

          // Target camera framing: full head, shoulders & upper torso cleanly framed (never clipping head or showing lower pelvis)
          const targetCamY =
            typeof extCamY === 'number'
              ? extCamY
              : isFullBody
                ? -0.01
                : Math.max(0.41, currentMarker.camera.camY + 0.16);
          const targetZoom =
            typeof extZoom === 'number'
              ? extZoom
              : isFullBody
                ? 2.86
                : Math.min(1.66, Math.max(currentMarker.camera.zoom + 0.08, 1.58));
          const idleSway = st.isDragging ? 0 : Math.sin(elapsed * 0.45) * 0.12;
          const targetRotY =
            (typeof extRot === 'number' ? extRot : currentMarker.camera.rotY) +
            st.userYawOffset +
            idleSway;

          const lerpAlpha = 1 - Math.exp(-5.5 * dt);
          st.camY += (targetCamY - st.camY) * lerpAlpha;
          st.zoom += (targetZoom - st.zoom) * lerpAlpha;
          st.rotY += (targetRotY - st.rotY) * lerpAlpha;

          pivot.rotation.y = st.rotY;
          pivot.rotation.x += (st.rotX - pivot.rotation.x) * lerpAlpha;
          camera.position.set(0, st.camY, st.zoom);
          camera.lookAt(0, st.camY - 0.02, 0);

          // Whisper-subtle chest/abdomen light band on tier 2 only (never below abdomen)
          if (tier === 2) {
            st.scanY += st.scanDir * dt * 0.24;
            if (st.scanY < 0.16) {
              st.scanY = 0.16;
              st.scanDir = 1;
            } else if (st.scanY > 0.66) {
              st.scanY = 0.66;
              st.scanDir = -1;
            }
            bodyShellUniforms.uScanY.value = st.scanY;
          }
          bodyShellUniforms.uTime.value = elapsed;

          // Highlight active organ(s) in amber ('attention') or teal ('normal'), softly dimming the rest
          const isAttention = currentMarker.status === 'attention';
          const targetColor = isAttention ? activeColorAmber : activeColorTeal;
          const targetEmissive = isAttention ? activeEmissiveAmber : activeEmissiveTeal;
          const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.6);

          for (const entry of organEntries) {
            const isSelected = currentMarker.meshNames.includes(entry.meta.meshName);
            const goalColor = isSelected ? targetColor : mutedColor;
            const goalEmissive = isSelected ? targetEmissive : mutedEmissive;
            const goalEmissiveIntensity = isSelected ? 0.62 + pulse * 0.24 : 0.14;
            const goalOpacity = isSelected ? 0.96 : 0.22;
            const goalScale = isSelected ? 1.0 + 0.032 * pulse : 1.0;

            entry.material.color.lerp(goalColor, lerpAlpha);
            entry.material.emissive.lerp(goalEmissive, lerpAlpha);
            entry.material.emissiveIntensity +=
              (goalEmissiveIntensity - entry.material.emissiveIntensity) * lerpAlpha;
            entry.material.opacity += (goalOpacity - entry.material.opacity) * lerpAlpha;
            const currentScale = entry.mesh.scale.x;
            const nextScale = currentScale + (goalScale - currentScale) * lerpAlpha;
            entry.mesh.scale.setScalar(nextScale);
          }

          renderer.render(scene, camera);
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
          renderer.dispose();
        };
      } catch {
        if (!isDisposed) {
          setWebglFailed(true);
        }
      }
    };

    void initScene();

    return () => {
      isDisposed = true;
      cleanupHandlers?.();
    };
  }, [shouldHydrate3D, tier, webglFailed, compact]);

  const isAttention = activeMarker.status === 'attention';

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden rounded-[28px] bg-[#061121] border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_28px_70px_-24px_rgba(0,0,0,0.78)] ${
        compact ? 'h-[320px] sm:h-[360px]' : 'h-[320px] sm:h-[400px] lg:h-full lg:min-h-[490px]'
      } ${className}`}
    >
      {/* Top 1px specular glass edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent z-20"
      />

      {/* Ambient volumetric halo behind the 3D silhouette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          background: isAttention
            ? 'radial-gradient(60% 56% at 50% 46%, rgba(245, 158, 11, 0.16) 0%, rgba(45, 212, 191, 0.08) 46%, transparent 76%)'
            : 'radial-gradient(60% 56% at 50% 46%, rgba(45, 212, 191, 0.18) 0%, rgba(15, 118, 110, 0.08) 48%, transparent 76%)',
        }}
      />

      {/* Immediate LCP poster & Tier 0 / WebGL fallback */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ease-out ${
          modelReady && !webglFailed && tier > 0 ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <BodyAtlasPoster
          activeMarker={activeMarker}
          onSelectMarker={onSelectMarker}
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
          aria-label={`Interactive 3D human body showing ${activeMarker.copy.en.organTitle}`}
        />
      )}

      {/* Top-left active organ tag */}
      <div className="pointer-events-none absolute top-4 left-4 z-20 flex items-center gap-2 rounded-full bg-[#040B16]/80 border border-white/10 px-3 py-1.5 backdrop-blur-md">
        <span
          className={`h-2 w-2 rounded-full ${
            isAttention ? 'bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.8)]' : 'bg-teal-400 shadow-[0_0_10px_rgba(45,212,191,0.8)]'
          }`}
        />
        <span className="text-xs font-medium text-slate-100">
          {activeMarker.copy.en.organTitle}
        </span>
      </div>

      {/* Top-right view toggle & reset (only when 3D is active and not compact) */}
      {!compact && modelReady && tier > 0 && !webglFailed && (
        <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFullBodyView((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#040B16]/80 hover:bg-[#0B1B30] border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 backdrop-blur-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
            aria-label={fullBodyView ? 'Focus on selected organ' : 'Show full body'}
          >
            {fullBodyView ? <Minimize2 className="w-3.5 h-3.5 text-teal-300" /> : <Maximize2 className="w-3.5 h-3.5 text-teal-300" />}
            <span className="hidden sm:inline">{fullBodyView ? 'Focus organ' : 'Full body'}</span>
          </button>
          {hasInteracted && (
            <button
              type="button"
              onClick={() => {
                cameraStateRef.current.userYawOffset = 0;
                cameraStateRef.current.rotX = 0.04;
                setFullBodyView(false);
              }}
              className="inline-flex items-center justify-center rounded-full bg-[#040B16]/80 hover:bg-[#0B1B30] border border-white/10 p-1.5 text-slate-300 hover:text-white backdrop-blur-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              aria-label="Reset 3D angle"
              title="Reset 3D angle"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Subtle interaction cue that disappears once the visitor drags or taps */}
      {!compact && modelReady && tier > 0 && !webglFailed && !hasInteracted && (
        <div className="pointer-events-none absolute bottom-4 inset-x-4 z-20 flex items-center justify-between text-[11px] text-slate-300/90">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#040B16]/75 border border-white/10 px-3 py-1 backdrop-blur-md">
            <MoveHorizontal className="w-3.5 h-3.5 text-teal-300" />
            Drag to rotate · Tap an organ
          </span>
        </div>
      )}
    </div>
  );
};

export default BodyAtlas3D;

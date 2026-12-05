import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrganHealthOverview, OrganSystemKey } from '../../services/clinical/organHealthService';
import { WearableBiometrics } from '../../types/wearables';
import {
  ANATOMICAL_ORGAN_MAP,
  AnatomicalMeshMeta,
  AnatomySex,
  getAnatomyGlbPaths,
  createBodyShellMaterial,
  extractNormalizedGeometry,
} from '../../lib/three/anatomy';
import {
  attachMeshoptDecoder,
  computeBreathScale,
  computeCardiacPulse,
  createAmbientParticles,
  createOrganHaloSprite,
  createStudioEnvironment,
} from '../../lib/three/atlasEffects';
import {
  Rotate3d,
  ZoomIn,
  ZoomOut,
  RefreshCw,
  Sparkles,
  Focus,
  Maximize2,
  Eye,
} from 'lucide-react';

export interface ThreeBodyScanner3DProps {
  overview: OrganHealthOverview;
  telemetry?: WearableBiometrics | null;
  selectedOrganKey: OrganSystemKey | null;
  onSelectOrgan: (organKey: OrganSystemKey) => void;
  scanActive: boolean;
  initialAnatomySex?: AnatomySex;
  className?: string;
}

const QUICK_ORGAN_PILLS: {
  key: OrganSystemKey;
  label: string;
  dotColor: string;
  side: 'left' | 'right';
}[] = [
  { key: 'pulmonary', label: 'Pulmonary 3D', dotColor: '#38bdf8', side: 'left' },
  { key: 'hepatic', label: 'Hepatic 3D', dotColor: '#f97316', side: 'left' },
  { key: 'hematology', label: 'Vasculature 3D', dotColor: '#ec4899', side: 'left' },
  { key: 'cardiovascular', label: 'Cardiac 3D', dotColor: '#f43f5e', side: 'right' },
  { key: 'metabolic', label: 'Metabolic 3D', dotColor: '#facc15', side: 'right' },
  { key: 'renal', label: 'Renal 3D', dotColor: '#a855f7', side: 'right' },
];

export const ThreeBodyScanner3D: React.FC<ThreeBodyScanner3DProps> = ({
  overview,
  telemetry,
  selectedOrganKey,
  onSelectOrgan,
  scanActive,
  initialAnatomySex = 'male',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [hoveredOrgan, setHoveredOrgan] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{
    x: number;
    y: number;
    name: string;
    status: string;
    score: number;
  } | null>(null);
  const [isRotating, setIsRotating] = useState<boolean>(true);
  const [webGLSupported, setWebGLSupported] = useState<boolean>(true);
  const [modelLoaded, setModelLoaded] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<'full-body' | 'torso-focus'>('full-body');
  const [xrayIntensity, setXrayIntensity] = useState<'standard' | 'deep-organ'>('standard');
  const [twinPro, setTwinPro] = useState<boolean>(false);
  const [anatomySex, setAnatomySex] = useState<AnatomySex>(initialAnatomySex);

  useEffect(() => {
    setAnatomySex(initialAnatomySex);
  }, [initialAnatomySex]);

  // Latest props in refs so event handlers & render loop don't tear down WebGL context
  const propsRef = useRef({
    overview,
    telemetry,
    selectedOrganKey,
    onSelectOrgan,
    scanActive,
    isRotating,
    xrayIntensity,
    twinPro,
  });
  useEffect(() => {
    propsRef.current = {
      overview,
      telemetry,
      selectedOrganKey,
      onSelectOrgan,
      scanActive,
      isRotating,
      xrayIntensity,
      twinPro,
    };
  }, [overview, telemetry, selectedOrganKey, onSelectOrgan, scanActive, isRotating, xrayIntensity, twinPro]);

  // Camera & orbit state (calibrated using ModelViewer.tsx bounding-sphere math for 1.824m NIH body)
  const stateRef = useRef({
    isDragging: false,
    prevMouseX: 0,
    prevMouseY: 0,
    rotY: -0.18,
    rotX: 0.04,
    velY: 0,
    velX: 0,
    zoom: 3.04,
    targetZoom: 3.04,
    camY: 0.03,
    targetCamY: 0.03,
    scanY: 0.9,
    scanDir: -1,
  });

  const applyCameraPreset = useCallback((preset: 'full-body' | 'torso-focus') => {
    setCameraPreset(preset);
    if (preset === 'torso-focus') {
      // Focuses directly on thoracic & abdominal organs (Y: +0.05m to +0.68m)
      stateRef.current.targetCamY = 0.38;
      stateRef.current.targetZoom = 1.18;
      stateRef.current.rotX = 0.06;
    } else {
      // Full 1.824m NIH Visible Human standing anatomy (Y: -0.913m to +0.911m) with clean head/brain headroom
      stateRef.current.targetCamY = 0.03;
      stateRef.current.targetZoom = 3.04;
      stateRef.current.rotX = 0.02;
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const hasWebGL = (() => {
      try {
        if (typeof window.WebGLRenderingContext === 'undefined') return false;
        const testCanvas = document.createElement('canvas');
        const gl =
          testCanvas.getContext('webgl2') ||
          testCanvas.getContext('webgl') ||
          testCanvas.getContext('experimental-webgl');
        const ok = Boolean(gl);
        if (gl) {
          (gl as WebGLRenderingContext).getExtension?.('WEBGL_lose_context')?.loseContext();
        }
        return ok;
      } catch {
        return false;
      }
    })();

    if (!hasWebGL) {
      setWebGLSupported(false);
      return;
    }

    const isTouchViewport =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: isTouchViewport ? 'default' : 'high-performance',
      });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: false,
          alpha: true,
          powerPreference: 'default',
        });
      } catch {
        setWebGLSupported(false);
        return;
      }
    }

    const width = container.clientWidth || 460;
    const height = container.clientHeight || 540;

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouchViewport ? 1.5 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);

    const scene = new THREE.Scene();

    // FOV = 36 deg for distortion-free medical orthographic-like perspective
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 50);
    camera.position.set(0, stateRef.current.camY, stateRef.current.zoom);

    // 3-Point Medical Studio Lighting for sculpted 3D organ topography
    const ambientLight = new THREE.AmbientLight(0xdbeafe, 1.35);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(1.8, 2.5, 3.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x22d3ee, 1.6);
    fillLight.position.set(-2.5, 0.8, 2.0);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x818cf8, 1.8);
    rimLight.position.set(0, -2.0, -2.5);
    scene.add(rimLight);

    // Root Hologram Pivot
    const holoPivot = new THREE.Group();
    scene.add(holoPivot);

    // X-Ray Fresnel Aurora Shader Material for the outer NIH Visible Human skin mesh
    const { material: bodyShellMaterial, uniforms: bodyShellUniforms } = createBodyShellMaterial({
      rimColor: 0x22d3ee,
      secondaryRimColor: 0x818cf8,
      coreColor: 0x083344,
      scanActive: 1.0,
      shellOpacity: 1.0,
      dissolve: 0.0,
    });

    // Twin Pro studio environment, organ halo sprite, and aurora particles (enabled on demand via Twin Pro toggle)
    let studioEnvTexture: THREE.Texture | null = null;
    let disposeStudioEnv: (() => void) | null = null;
    if (!isTouchViewport) {
      void createStudioEnvironment(THREE, renderer).then((env) => {
        if (isDisposed) {
          env.dispose();
          return;
        }
        studioEnvTexture = env.envTexture;
        disposeStudioEnv = env.dispose;
      });
    }

    const proHalo = createOrganHaloSprite(THREE, 0x22d3ee);
    proHalo.sprite.visible = false;
    holoPivot.add(proHalo.sprite);

    const proParticles = createAmbientParticles(THREE, 140);
    proParticles.points.visible = false;
    scene.add(proParticles.points);

    // Track loaded interactive organ meshes
    const organEntries: {
      mesh: THREE.Mesh;
      material: THREE.MeshPhysicalMaterial;
      meta: AnatomicalMeshMeta;
    }[] = [];

    // Load the meshopt-compressed NIH Visible Human Male/Female GLB (with automatic uncompressed fallback if WASM is unavailable)
    let isDisposed = false;
    setModelLoaded(false);
    const { compressed: glbCompressedPath, fallback: glbFallbackPath } =
      getAnatomyGlbPaths(anatomySex);
    const loader = new GLTFLoader();
    const handleLoadedGltf = (
      gltf: { scene: THREE.Group },
      sourceUrl: string,
      allowFallback: boolean,
    ) => {
      if (isDisposed) return;

      try {
        gltf.scene.updateMatrixWorld(true);
        const meshesToProcess: THREE.Mesh[] = [];
        gltf.scene.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            meshesToProcess.push(child as THREE.Mesh);
          }
        });

        if (meshesToProcess.length === 0) {
          throw new Error('GLB contained zero meshes');
        }

        meshesToProcess.forEach((rawMesh) => {
          const name = rawMesh.name;
          // De-quantize KHR_mesh_quantization positions & compute clean Float32 smooth normals
          const geometry = extractNormalizedGeometry(THREE, rawMesh);

          if (name === 'body_shell') {
            const shellMesh = new THREE.Mesh(geometry, bodyShellMaterial);
            shellMesh.renderOrder = 2;
            holoPivot.add(shellMesh);
            return;
          }

          const meta = ANATOMICAL_ORGAN_MAP[name];
          if (!meta) return;

          // Center geometry at its own 3D anatomical centroid so cardiac/respiratory scaling
          // expands from the organ's own center while keeping exact NIH world placement
          geometry.computeBoundingBox();
          const center = new THREE.Vector3();
          geometry.boundingBox?.getCenter(center);
          geometry.translate(-center.x, -center.y, -center.z);

          const mat = new THREE.MeshPhysicalMaterial({
            color: meta.anatomicalColor,
            emissive: meta.emissiveColor,
            emissiveIntensity: 0.28,
            roughness: 0.3,
            metalness: 0.08,
            clearcoat: 0.68,
            clearcoatRoughness: 0.2,
            sheen: 0.35,
            sheenColor: new THREE.Color(0x99f6e4),
            transparent: true,
            opacity: meta.baseOpacity,
          });

          const organMesh = new THREE.Mesh(geometry, mat);
          organMesh.position.copy(center);
          organMesh.renderOrder = 1;
          organMesh.userData = {
            organKey: meta.organKey,
            name: meta.displayName,
            meshName: name,
          };

          holoPivot.add(organMesh);
          organEntries.push({ mesh: organMesh, material: mat, meta });
        });

        setModelLoaded(true);
      } catch {
        if (allowFallback && sourceUrl !== glbFallbackPath) {
          loadAnatomyAsset(glbFallbackPath, false);
          return;
        }
        setModelLoaded(true);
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
          // Graceful fallback if asset fails to fetch in isolated environments
          setModelLoaded(true);
        },
      );
    };

    void attachMeshoptDecoder(loader).then((meshoptReady) => {
      if (isDisposed) return;
      loadAnatomyAsset(
        meshoptReady ? glbCompressedPath : glbFallbackPath,
        meshoptReady,
      );
    });

    // ─────────────────────────────────────────────────────────────
    // VOLUMETRIC LASER SCAN DISC & HOLOGRAPHIC PEDESTAL
    // ─────────────────────────────────────────────────────────────
    const scanRingGeo = new THREE.RingGeometry(0.02, 0.56, 64);
    const scanRingMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const scanPlane = new THREE.Mesh(scanRingGeo, scanRingMat);
    scanPlane.rotation.x = Math.PI / 2;
    scanPlane.position.y = 0.85;
    holoPivot.add(scanPlane);

    // Outer laser ring border
    const scanEdgeGeo = new THREE.RingGeometry(0.55, 0.57, 64);
    const scanEdgeMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const scanEdge = new THREE.Mesh(scanEdgeGeo, scanEdgeMat);
    scanPlane.add(scanEdge);

    // Holographic Ground Emitter Base right below the feet (Y = -0.93m)
    const floorRingsGroup = new THREE.Group();
    floorRingsGroup.position.y = -0.93;
    holoPivot.add(floorRingsGroup);

    const makeRing = (radius: number, thickness: number, color: number, opacity: number) => {
      const ringGeo = new THREE.RingGeometry(radius - thickness, radius + thickness, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const rMesh = new THREE.Mesh(ringGeo, ringMat);
      rMesh.rotation.x = Math.PI / 2;
      return rMesh;
    };

    const ring1 = makeRing(0.58, 0.008, 0x22d3ee, 0.55);
    const ring2 = makeRing(0.42, 0.006, 0x2dd4bf, 0.4);
    const ring3 = makeRing(0.26, 0.005, 0x818cf8, 0.35);
    floorRingsGroup.add(ring1, ring2, ring3);

    // ─────────────────────────────────────────────────────────────
    // INTERACTIVE RAYCASTER & POINTER EVENTS
    // ─────────────────────────────────────────────────────────────
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handlePointerMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(
        organEntries.map((o) => o.mesh),
        false
      );

      if (intersects.length > 0) {
        const hit = intersects[0].object as THREE.Mesh;
        const organKey = hit.userData.organKey as OrganSystemKey;
        const organName = hit.userData.name as string;
        const organData = propsRef.current.overview.organSystems[organKey];

        setHoveredOrgan(organName);
        setTooltipPos({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          name: organName,
          status: organData?.status || 'optimal',
          score: organData?.score || 90,
        });
      } else {
        setHoveredOrgan(null);
        setTooltipPos(null);
      }
    };

    const handleClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(
        organEntries.map((o) => o.mesh),
        false
      );

      if (intersects.length > 0) {
        const hit = intersects[0].object as THREE.Mesh;
        const organKey = hit.userData.organKey as OrganSystemKey;
        propsRef.current.onSelectOrgan(organKey);
      }
    };

    canvas.addEventListener('mousemove', handlePointerMove);
    canvas.addEventListener('click', handleClick);

    // ─────────────────────────────────────────────────────────────
    // DRAG-TO-ROTATE 3D ORBIT TRACKING
    // ─────────────────────────────────────────────────────────────
    const handleMouseDown = (e: MouseEvent) => {
      stateRef.current.isDragging = true;
      stateRef.current.prevMouseX = e.clientX;
      stateRef.current.prevMouseY = e.clientY;
      setIsRotating(false);
    };

    const handleWindowMouseMove = (e: MouseEvent) => {
      if (!stateRef.current.isDragging) return;
      const dx = e.clientX - stateRef.current.prevMouseX;
      const dy = e.clientY - stateRef.current.prevMouseY;

      stateRef.current.velY = dx * 0.008;
      stateRef.current.velX = dy * 0.004;

      stateRef.current.rotY += stateRef.current.velY;
      stateRef.current.rotX = Math.max(
        -0.4,
        Math.min(0.4, stateRef.current.rotX + stateRef.current.velX)
      );

      stateRef.current.prevMouseX = e.clientX;
      stateRef.current.prevMouseY = e.clientY;
    };

    const handleWindowMouseUp = () => {
      stateRef.current.isDragging = false;
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      stateRef.current.targetZoom = Math.max(
        0.85,
        Math.min(3.5, stateRef.current.targetZoom + e.deltaY * 0.002)
      );
    };

    canvas.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    canvas.addEventListener('wheel', handleWheel, { passive: false });

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        stateRef.current.isDragging = true;
        stateRef.current.prevMouseX = e.touches[0].clientX;
        stateRef.current.prevMouseY = e.touches[0].clientY;
        setIsRotating(false);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (stateRef.current.isDragging && e.touches.length === 1) {
        const dx = e.touches[0].clientX - stateRef.current.prevMouseX;
        const dy = e.touches[0].clientY - stateRef.current.prevMouseY;

        stateRef.current.rotY += dx * 0.009;
        stateRef.current.rotX = Math.max(
          -0.4,
          Math.min(0.4, stateRef.current.rotX + dy * 0.005)
        );

        stateRef.current.prevMouseX = e.touches[0].clientX;
        stateRef.current.prevMouseY = e.touches[0].clientY;
      }
    };

    const handleTouchEnd = () => {
      stateRef.current.isDragging = false;
    };

    canvas.addEventListener('touchstart', handleTouchStart, { passive: true });
    canvas.addEventListener('touchmove', handleTouchMove, { passive: true });
    canvas.addEventListener('touchend', handleTouchEnd);

    // ─────────────────────────────────────────────────────────────
    // 60 FPS RENDER LOOP
    // ─────────────────────────────────────────────────────────────
    let animId: number;
    const clock = new THREE.Clock();

    const render = () => {
      animId = requestAnimationFrame(render);
      const delta = clock.getDelta();
      const elapsed = clock.getElapsedTime();
      const currentProps = propsRef.current;

      // Inertia & Auto-rotation
      if (!stateRef.current.isDragging) {
        stateRef.current.velY *= 0.92;
        stateRef.current.velX *= 0.92;
        stateRef.current.rotY += stateRef.current.velY;
        stateRef.current.rotX += stateRef.current.velX;

        if (currentProps.isRotating && Math.abs(stateRef.current.velY) < 0.001) {
          stateRef.current.rotY += 0.0045;
        }
      }

      // Smooth camera zoom and vertical target interpolation
      stateRef.current.zoom += (stateRef.current.targetZoom - stateRef.current.zoom) * 0.1;
      stateRef.current.camY += (stateRef.current.targetCamY - stateRef.current.camY) * 0.1;
      camera.position.set(0, stateRef.current.camY, stateRef.current.zoom);
      camera.lookAt(0, stateRef.current.camY, 0);

      holoPivot.rotation.y = stateRef.current.rotY;
      holoPivot.rotation.x = stateRef.current.rotX;

      ring1.rotation.z += 0.005;
      ring2.rotation.z -= 0.008;
      ring3.rotation.z += 0.011;

      // Physiological animations (Heart beat & Lung respiration)
      const activeTelemetry = currentProps.telemetry;
      const heartRateBpm =
        activeTelemetry?.heartRate && activeTelemetry.heartRate > 0
          ? activeTelemetry.heartRate
          : 68;
      const isPro = currentProps.twinPro;
      const cardiacPulse = isPro
        ? 1 + computeCardiacPulse(elapsed, heartRateBpm) * 0.085
        : 1 + Math.pow(Math.max(0, Math.sin(elapsed * ((heartRateBpm / 60) * Math.PI * 2))), 3) * 0.075;
      const breath = computeBreathScale(elapsed);
      const breathScale = isPro ? breath.xz : 1 + Math.sin(elapsed * 1.6) * 0.032;

      // Twin Pro scene environment, floating aurora dust, and selected-organ halo
      scene.environment = isPro ? studioEnvTexture : null;
      scene.environmentIntensity = isPro ? 0.55 : 1.0;
      proParticles.points.visible = isPro;
      if (isPro) {
        proParticles.points.rotation.y = elapsed * 0.04;
      }

      const selectedKey = currentProps.selectedOrganKey;
      let selectedHaloMesh: THREE.Mesh | null = null;
      let selectedHaloColorHex = 0x22d3ee;

      organEntries.forEach(({ mesh, material, meta }) => {
        if (meta.meshName === 'heart') {
          mesh.scale.set(cardiacPulse, cardiacPulse, cardiacPulse);
        } else if (meta.meshName === 'lungs') {
          mesh.scale.set(breathScale, isPro ? breath.y : 1 + (breathScale - 1) * 0.6, breathScale);
        }

        const scoreObj = currentProps.overview.organSystems[meta.organKey];
        const isSelected = selectedKey === meta.organKey;
        const isDimmed = selectedKey !== null && !isSelected;

        // Clinical alert override for warning / critical organs
        if (scoreObj?.status === 'critical') {
          material.emissive.setHex(0xf43f5e);
          material.emissiveIntensity = 0.65 + Math.sin(elapsed * 5) * 0.3;
        } else if (scoreObj?.status === 'warning') {
          material.emissive.setHex(0xf59e0b);
          material.emissiveIntensity = 0.5 + Math.sin(elapsed * 3.5) * 0.2;
        } else {
          material.emissive.setHex(meta.emissiveColor);
          material.emissiveIntensity = isSelected
            ? 0.78 + Math.sin(elapsed * 4) * 0.18
            : isPro
              ? 0.36
              : 0.28;
        }

        if (isSelected && !selectedHaloMesh) {
          selectedHaloMesh = mesh;
          selectedHaloColorHex =
            scoreObj?.status === 'critical'
              ? 0xf43f5e
              : scoreObj?.status === 'warning'
                ? 0xf59e0b
                : meta.anatomicalColor;
        }

        const targetOpacity = isSelected
          ? 0.98
          : isDimmed
          ? 0.28
          : meta.baseOpacity;
        material.opacity += (targetOpacity - material.opacity) * 0.15;
      });

      if (isPro && selectedHaloMesh) {
        proHalo.sprite.visible = true;
        proHalo.sprite.position.lerp((selectedHaloMesh as THREE.Mesh).position, 0.12);
        proHalo.material.color.setHex(selectedHaloColorHex);
        const s = 0.34 + Math.sin(elapsed * 3.0) * 0.04;
        proHalo.sprite.scale.set(s, s, 1);
      } else {
        proHalo.sprite.visible = false;
      }

      // Update X-ray body shell shader uniforms
      bodyShellUniforms.uTime.value = elapsed;
      const targetDissolve = isPro && selectedKey !== null ? 0.5 : 0.0;
      bodyShellUniforms.uDissolve.value +=
        (targetDissolve - bodyShellUniforms.uDissolve.value) * 0.12;
      const targetShellOpacity =
        currentProps.xrayIntensity === 'deep-organ'
          ? 0.42
          : selectedKey !== null
          ? 0.55
          : 1.0;
      bodyShellUniforms.uShellOpacity.value +=
        (targetShellOpacity - bodyShellUniforms.uShellOpacity.value) * 0.12;

      // Volumetric laser sweep across the 1.824m NIH Visible Human bounds (-0.91m to +0.91m)
      if (currentProps.scanActive) {
        scanPlane.visible = true;
        bodyShellUniforms.uScanActive.value = 1.0;
        stateRef.current.scanY += stateRef.current.scanDir * delta * 0.52;
        if (stateRef.current.scanY > 0.91) {
          stateRef.current.scanY = 0.91;
          stateRef.current.scanDir = -1;
        } else if (stateRef.current.scanY < -0.91) {
          stateRef.current.scanY = -0.91;
          stateRef.current.scanDir = 1;
        }
        scanPlane.position.y = stateRef.current.scanY;
        bodyShellUniforms.uScanY.value = stateRef.current.scanY;
      } else {
        scanPlane.visible = false;
        bodyShellUniforms.uScanActive.value = 0.0;
      }

      renderer.render(scene, camera);
    };

    render();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 460;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      canvas.removeEventListener('mousemove', handlePointerMove);
      canvas.removeEventListener('click', handleClick);
      canvas.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
      canvas.removeEventListener('wheel', handleWheel);
      canvas.removeEventListener('touchstart', handleTouchStart);
      canvas.removeEventListener('touchmove', handleTouchMove);
      canvas.removeEventListener('touchend', handleTouchEnd);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      proHalo.material.dispose();
      proHalo.texture?.dispose();
      proParticles.geometry.dispose();
      proParticles.material.dispose();
      disposeStudioEnv?.();
      renderer.dispose();
    };
  }, [anatomySex]);

  const handleResetCamera = () => {
    stateRef.current.rotX = 0.02;
    stateRef.current.rotY = -0.18;
    applyCameraPreset('full-body');
    setIsRotating(true);
  };

  const handleZoomIn = () => {
    stateRef.current.targetZoom = Math.max(0.85, stateRef.current.targetZoom - 0.35);
  };

  const handleZoomOut = () => {
    stateRef.current.targetZoom = Math.min(3.5, stateRef.current.targetZoom + 0.35);
  };

  const leftPills = QUICK_ORGAN_PILLS.filter((p) => p.side === 'left');
  const rightPills = QUICK_ORGAN_PILLS.filter((p) => p.side === 'right');

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-[560px] flex items-center justify-center select-none overflow-hidden rounded-3xl ${className}`}
      style={{
        background:
          'radial-gradient(ellipse at 50% 42%, rgba(6, 182, 212, 0.16) 0%, rgba(15, 23, 42, 0.92) 55%, rgba(2, 6, 23, 0.99) 85%)',
        border: '1px solid rgba(34, 211, 238, 0.28)',
        boxShadow:
          '0 0 60px -10px rgba(6, 182, 212, 0.18), inset 0 0 80px -20px rgba(6, 182, 212, 0.12)',
      }}
    >
      {/* Top-Left Camera Framing & X-Ray Depth Switcher */}
      <div className="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-1.5">
        <button
          onClick={() =>
            applyCameraPreset(cameraPreset === 'full-body' ? 'torso-focus' : 'full-body')
          }
          className={`px-3 py-1.5 rounded-xl border text-[11px] font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 backdrop-blur-md shadow-lg ${
            cameraPreset === 'torso-focus'
              ? 'bg-cyan-100/95 dark:bg-cyan-500/25 text-cyan-950 dark:text-cyan-200 border-cyan-500/60'
              : 'bg-white/95 dark:bg-slate-900/85 text-slate-900 dark:text-slate-200 border-slate-300 dark:border-cyan-500/30 hover:border-cyan-500/60'
          } focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500`}
          title="Switch between Full Standing Body and Close-Up Organ Torso View"
        >
          {cameraPreset === 'torso-focus' ? (
            <>
              <Maximize2 className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-300" />
              <span>Full Body View</span>
            </>
          ) : (
            <>
              <Focus className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-300" />
              <span>Zoom to Organs</span>
            </>
          )}
        </button>

        <button
          onClick={() =>
            setXrayIntensity((prev) => (prev === 'standard' ? 'deep-organ' : 'standard'))
          }
          className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-mono font-semibold transition-all cursor-pointer flex items-center gap-1.5 backdrop-blur-md shadow-lg ${
            xrayIntensity === 'deep-organ'
              ? 'bg-indigo-100/95 dark:bg-indigo-500/25 text-indigo-950 dark:text-indigo-200 border-indigo-500/60'
              : 'bg-white/95 dark:bg-slate-900/80 text-slate-800 dark:text-slate-300 border-slate-300 dark:border-white/15 hover:border-cyan-500/40'
          } focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500`}
          title="Toggle X-Ray Skin Shell Transparency"
        >
          <Eye className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-300" />
          <span>{xrayIntensity === 'deep-organ' ? 'Deep Organ X-Ray' : 'X-Ray Shell'}</span>
        </button>

        <div
          role="group"
          aria-label="Select 3D anatomy reference model"
          className="inline-flex items-center rounded-xl bg-white/95 dark:bg-slate-900/85 border border-slate-300 dark:border-white/15 p-0.5 backdrop-blur-md shadow-lg"
        >
          {(['male', 'female'] as const).map((sex) => {
            const active = anatomySex === sex;
            return (
              <button
                key={sex}
                type="button"
                aria-pressed={active}
                onClick={() => setAnatomySex(sex)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {sex === 'male' ? 'Male' : 'Female'}
              </button>
            );
          })}
        </div>
      </div>

      {/* Left Spatial Organ Selector Rail */}
      <div className="absolute left-3 top-1/2 -translate-y-1/2 z-20 hidden sm:flex flex-col gap-2">
        {leftPills.map((pill) => {
          const scoreObj = overview.organSystems[pill.key];
          const isSelected = selectedOrganKey === pill.key;
          return (
            <button
              key={pill.key}
              onClick={() => {
                onSelectOrgan(pill.key);
                applyCameraPreset('torso-focus');
              }}
              className={`px-2.5 py-1.5 rounded-xl border text-left transition-all cursor-pointer backdrop-blur-md flex items-center gap-2 min-w-[124px] shadow-md ${
                isSelected
                  ? 'bg-cyan-100/95 dark:bg-cyan-500/25 border-cyan-500 dark:border-cyan-400 text-slate-950 dark:text-white shadow-[0_0_20px_rgba(34,211,238,0.3)]'
                  : 'bg-white/95 dark:bg-slate-950/75 border-slate-300/90 dark:border-white/10 text-slate-900 dark:text-slate-300 hover:border-cyan-500/60 dark:hover:text-white'
              } focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor: pill.dotColor,
                  boxShadow: `0 0 8px ${pill.dotColor}`,
                }}
              />
              <div className="min-w-0">
                <div className="text-[11px] font-bold truncate leading-tight text-slate-900 dark:text-slate-100">{pill.label}</div>
                <div className="text-[9px] font-mono text-slate-600 dark:text-slate-400">
                  {scoreObj ? `${scoreObj.score}% · ${scoreObj.status}` : '90% · optimal'}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Right Spatial Organ Selector Rail */}
      <div className="absolute right-14 top-1/2 -translate-y-1/2 z-20 hidden sm:flex flex-col gap-2">
        {rightPills.map((pill) => {
          const scoreObj = overview.organSystems[pill.key];
          const isSelected = selectedOrganKey === pill.key;
          return (
            <button
              key={pill.key}
              onClick={() => {
                onSelectOrgan(pill.key);
                applyCameraPreset('torso-focus');
              }}
              className={`px-2.5 py-1.5 rounded-xl border text-left transition-all cursor-pointer backdrop-blur-md flex items-center gap-2 min-w-[116px] shadow-md ${
                isSelected
                  ? 'bg-cyan-100/95 dark:bg-cyan-500/25 border-cyan-500 dark:border-cyan-400 text-slate-950 dark:text-white shadow-[0_0_20px_rgba(34,211,238,0.3)]'
                  : 'bg-white/95 dark:bg-slate-950/75 border-slate-300/90 dark:border-white/10 text-slate-900 dark:text-slate-300 hover:border-cyan-500/60 dark:hover:text-white'
              } focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor: pill.dotColor,
                  boxShadow: `0 0 8px ${pill.dotColor}`,
                }}
              />
              <div className="min-w-0">
                <div className="text-[11px] font-bold truncate leading-tight text-slate-900 dark:text-slate-100">{pill.label}</div>
                <div className="text-[9px] font-mono text-slate-600 dark:text-slate-400">
                  {scoreObj ? `${scoreObj.score}% · ${scoreObj.status}` : '90% · optimal'}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Three.js Canvas Element — keyed per anatomySex to avoid WebKit context reuse failures */}
      {webGLSupported ? (
        <canvas
          key={`scanner-canvas-${anatomySex}`}
          ref={canvasRef}
          className="w-full h-full cursor-grab active:cursor-grabbing block touch-pan-y"
          aria-label="3D Holographic Patient Anatomical Model"
        />
      ) : (
        <div className="flex flex-col items-center justify-center p-8 text-center text-slate-400">
          <p className="text-sm font-semibold">WebGL acceleration active in fallback view.</p>
        </div>
      )}

      {/* Loading Indicator while NIH Visible Human GLB streams */}
      {webGLSupported && !modelLoaded && (
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-10">
          <div className="w-10 h-10 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin mb-2" />
          <span className="text-xs font-mono text-cyan-300">
            Loading NIH Visible Human 3D Anatomy...
          </span>
        </div>
      )}

      {/* 3D Spatial Interactive Controls Overlay */}
      <div className="absolute top-4 right-4 z-20 flex flex-col gap-2">
        <button
          onClick={handleResetCamera}
          className="p-2.5 rounded-xl bg-white/95 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-cyan-800 dark:text-cyan-300 border border-slate-300 dark:border-cyan-500/30 hover:border-cyan-500 backdrop-blur-md shadow-lg transition-all cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          title="Reset Anatomical Orientation"
          aria-label="Reset View"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
        <button
          onClick={handleZoomIn}
          className="p-2.5 rounded-xl bg-white/95 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-cyan-800 dark:text-cyan-300 border border-slate-300 dark:border-cyan-500/30 hover:border-cyan-500 backdrop-blur-md shadow-lg transition-all cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          title="Zoom In"
          aria-label="Zoom In"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          onClick={handleZoomOut}
          className="p-2.5 rounded-xl bg-white/95 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-cyan-800 dark:text-cyan-300 border border-slate-300 dark:border-cyan-500/30 hover:border-cyan-500 backdrop-blur-md shadow-lg transition-all cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          title="Zoom Out"
          aria-label="Zoom Out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          onClick={() => setIsRotating((r) => !r)}
          className={`p-2.5 rounded-xl border backdrop-blur-md shadow-lg transition-all cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center ${
            isRotating
              ? 'bg-cyan-100/95 dark:bg-cyan-500/20 text-cyan-800 dark:text-cyan-300 border-cyan-500/50'
              : 'bg-white/95 dark:bg-slate-900/80 text-slate-700 dark:text-slate-400 border-slate-300 dark:border-slate-700 hover:text-slate-950 dark:hover:text-white'
          } focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500`}
          title={isRotating ? 'Pause 3D Orbit' : 'Resume 3D Orbit'}
          aria-label="Toggle Auto-Orbit"
        >
          <Rotate3d className="w-4 h-4" />
        </button>
        <button
          onClick={() => setTwinPro((p) => !p)}
          aria-pressed={twinPro}
          className={`px-2 py-2 rounded-xl border backdrop-blur-md shadow-lg transition-all cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center gap-1 text-[10px] font-mono font-bold ${
            twinPro
              ? 'bg-indigo-500/25 text-indigo-200 border-indigo-400/60 shadow-[0_0_18px_rgba(129,140,248,0.45)]'
              : 'bg-white/95 dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-indigo-400/50'
          } focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400`}
          title={twinPro ? 'Disable Twin Pro Studio IBL & Halo' : 'Enable Twin Pro Studio IBL & Halo'}
          aria-label="Toggle Twin Pro lighting"
        >
          <Sparkles className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Orbit Helper & NIH Attribution Badge */}
      <div className="absolute bottom-3 inset-x-4 z-20 pointer-events-none flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 dark:bg-slate-950/85 border border-slate-300 dark:border-cyan-500/30 text-[10px] font-mono text-cyan-900 dark:text-cyan-300 backdrop-blur-md shadow-sm">
          <Sparkles className="w-3 h-3 text-cyan-700 dark:text-cyan-400 animate-pulse shrink-0" />
          <span className="truncate">
            Drag to rotate 360° · Scroll to zoom · Click organ to inspect
          </span>
        </div>
        <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 dark:bg-slate-950/75 border border-slate-300 dark:border-white/10 text-[9px] font-mono text-slate-700 dark:text-slate-400 backdrop-blur-md shadow-sm">
          <span>NIH HRA 3D Atlas (CC BY 4.0)</span>
        </div>
      </div>

      {/* Floating 3D Hover Tooltip */}
      {tooltipPos && hoveredOrgan && (
        <div
          className="absolute z-30 pointer-events-none transition-transform duration-75 px-3 py-2 rounded-xl bg-slate-950/90 border border-cyan-400/50 text-white shadow-2xl backdrop-blur-md text-xs font-mono"
          style={{
            left: `${Math.min(tooltipPos.x + 14, 280)}px`,
            top: `${Math.max(tooltipPos.y - 38, 12)}px`,
          }}
        >
          <div className="font-bold text-cyan-300 flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                tooltipPos.status === 'critical'
                  ? 'bg-rose-400'
                  : tooltipPos.status === 'warning'
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
              }`}
            />
            <span>{tooltipPos.name}</span>
          </div>
          <div className="text-[10px] text-slate-300 mt-0.5">
            Clinical Score: <span className="font-bold text-white">{tooltipPos.score} / 100</span>
          </div>
        </div>
      )}
    </div>
  );
};

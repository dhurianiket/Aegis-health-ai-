import { useEffect, useState } from 'react';

export type GraphicsTier = 0 | 1 | 2;

export interface GraphicsEnvironment {
  prefersReducedMotion?: boolean;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  saveData?: boolean;
  effectiveType?: string;
  webglSupported?: boolean;
}

let cachedWebGLSupport: boolean | null = null;

function checkWebGLSupport(): boolean {
  if (cachedWebGLSupport !== null) return cachedWebGLSupport;
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (typeof window.WebGLRenderingContext === 'undefined') {
    cachedWebGLSupport = false;
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    const supported = Boolean(gl);
    if (gl) {
      const loseCtx = (gl as WebGLRenderingContext).getExtension?.('WEBGL_lose_context');
      loseCtx?.loseContext();
    }
    cachedWebGLSupport = supported;
    return supported;
  } catch {
    cachedWebGLSupport = false;
    return false;
  }
}

export function detectGraphicsTier(env?: GraphicsEnvironment): GraphicsTier {
  const webgl = env?.webglSupported ?? checkWebGLSupport();
  if (!webgl) return 0;

  const reducedMotion =
    env?.prefersReducedMotion ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false);

  const nav = typeof navigator !== 'undefined' ? (navigator as any) : undefined;
  const conn = nav?.connection || nav?.mozConnection || nav?.webkitConnection;

  const saveData = env?.saveData ?? Boolean(conn?.saveData);
  const effectiveType =
    env?.effectiveType ??
    (typeof conn?.effectiveType === 'string' ? conn.effectiveType : undefined);

  const cores =
    env?.hardwareConcurrency ??
    (typeof nav?.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined);
  const memory =
    env?.deviceMemory ??
    (typeof nav?.deviceMemory === 'number' ? nav.deviceMemory : undefined);

  // Never downgrade WebGL-capable devices to 2D (Tier 0): reduced-motion, Low Data Mode,
  // slow networks, or modest hardware run lightweight 3D WebGL (Tier 1) instead.
  if (
    reducedMotion ||
    saveData ||
    effectiveType === 'slow-2g' ||
    effectiveType === '2g' ||
    effectiveType === '3g' ||
    (typeof cores === 'number' && cores <= 4) ||
    (typeof memory === 'number' && memory <= 4)
  ) {
    return 1;
  }

  return 2;
}

/**
 * Classifies runtime graphics capability into:
 * - Tier 0: No WebGL hardware/context support available
 * - Tier 1: Lightweight interactive 3D WebGL (reduced motion, Save-Data, 2G/3G, or constrained CPU/RAM)
 * - Tier 2: Full-fidelity 3D WebGL (higher DPR, full studio lighting & orbital atmosphere)
 */
export function useGraphicsTier(): GraphicsTier {
  const [tier, setTier] = useState<GraphicsTier>(() => detectGraphicsTier());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setTier(detectGraphicsTier());
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  return tier;
}

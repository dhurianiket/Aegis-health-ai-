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

function checkWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (typeof window.WebGLRenderingContext === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
  } catch {
    return false;
  }
}

export function detectGraphicsTier(env?: GraphicsEnvironment): GraphicsTier {
  const reducedMotion =
    env?.prefersReducedMotion ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false);

  if (reducedMotion) return 0;

  const nav = typeof navigator !== 'undefined' ? (navigator as any) : undefined;
  const conn = nav?.connection || nav?.mozConnection || nav?.webkitConnection;

  const saveData = env?.saveData ?? Boolean(conn?.saveData);
  const effectiveType = env?.effectiveType ?? (typeof conn?.effectiveType === 'string' ? conn.effectiveType : undefined);

  if (saveData || effectiveType === 'slow-2g' || effectiveType === '2g') {
    return 0;
  }

  const webgl = env?.webglSupported ?? checkWebGLSupport();
  if (!webgl) return 0;

  const cores = env?.hardwareConcurrency ?? (typeof nav?.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined);
  const memory = env?.deviceMemory ?? (typeof nav?.deviceMemory === 'number' ? nav.deviceMemory : undefined);

  if (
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
 * - Tier 0: Static poster / CSS fallback (reduced motion, Save-Data, 2G, no WebGL)
 * - Tier 1: Lightweight WebGL (DPR capped to 1, no extra bloom/glow particles)
 * - Tier 2: Full-fidelity WebGL (DPR up to 2, full lighting & orbital atmosphere)
 */
export function useGraphicsTier(): GraphicsTier {
  const [tier, setTier] = useState<GraphicsTier>(() => detectGraphicsTier());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setTier(detectGraphicsTier());
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  return tier;
}

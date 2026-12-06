/**
 * Google Analytics 4 (GA4) & Privacy-First Telemetry Utility
 * Stream Name: aegis-web | Measurement ID: G-KKGF16H7CY
 *
 * Enforces DPDP Act 2023 Zero-PHI sanitization on every path, query string, and
 * event payload before dispatching to GA4/dataLayer, and observes Core Web Vitals
 * (LCP, CLS, INP) using Modern Web Guidance's `fetchLater()`-compatible lifecycle.
 */

export const GA_MEASUREMENT_ID =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GA_MEASUREMENT_ID) ||
  'G-KKGF16H7CY';

declare global {
  interface Window {
    gtag?: (...args: any[]) => void;
    dataLayer?: any[];
  }
}

const SENSITIVE_QUERY_KEYS = new Set([
  'token',
  'code',
  'oobcode',
  'apikey',
  'email',
  'phone',
  'mobile',
  'aadhaar',
  'abha',
  'patient',
  'name',
  'uid',
  'profileid',
]);

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_IN_PATTERN = /(?:\+91[\s-]?|\b)[6-9]\d{9}\b/g;
const AADHAAR_PATTERN = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;

/**
 * Redacts PII/PHI tokens from any URL path or query string before analytics dispatch.
 */
export function sanitizeAnalyticsPath(rawPath: string, rawSearch: string = ''): string {
  const cleanPath = (rawPath || '/')
    .replace(/\/shared\/[^/]+/gi, '/shared/[redacted]')
    .replace(/\/users\/[^/]+/gi, '/users/[redacted]')
    .replace(EMAIL_PATTERN, '[redacted-email]')
    .replace(PHONE_IN_PATTERN, '[redacted-phone]')
    .replace(AADHAAR_PATTERN, '[redacted-id]');

  if (!rawSearch) return cleanPath;

  try {
    const params = new URLSearchParams(rawSearch);
    const safeParams = new URLSearchParams();
    for (const [k, v] of params.entries()) {
      const lowerKey = k.toLowerCase();
      if (SENSITIVE_QUERY_KEYS.has(lowerKey)) continue;
      if (lowerKey === 'lang' || lowerKey === 'utm_source' || lowerKey === 'utm_medium' || lowerKey === 'utm_campaign' || lowerKey === 'tab') {
        const cleanVal = v
          .replace(EMAIL_PATTERN, '[redacted]')
          .replace(PHONE_IN_PATTERN, '[redacted]')
          .replace(AADHAAR_PATTERN, '[redacted]')
          .slice(0, 64);
        safeParams.set(k, cleanVal);
      }
    }
    const qs = safeParams.toString();
    return qs ? `${cleanPath}?${qs}` : cleanPath;
  } catch {
    return cleanPath;
  }
}

/**
 * Strips any accidental PHI/PII from custom GA4 event parameters.
 */
export function sanitizeAnalyticsParams(
  params?: Record<string, unknown>,
): Record<string, string | number | boolean> {
  if (!params) return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [key, val] of Object.entries(params)) {
    if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) continue;
    if (typeof val === 'number' && Number.isFinite(val)) {
      out[key] = val;
    } else if (typeof val === 'boolean') {
      out[key] = val;
    } else if (typeof val === 'string') {
      out[key] = val
        .replace(EMAIL_PATTERN, '[redacted]')
        .replace(PHONE_IN_PATTERN, '[redacted]')
        .replace(AADHAAR_PATTERN, '[redacted]')
        .slice(0, 120);
    }
  }
  return out;
}

/**
 * Safely resolves or initializes the global gtag & dataLayer functions.
 */
export function getGtag(): (...args: any[]) => void {
  if (typeof window === 'undefined') return () => {};
  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function () {
      window.dataLayer!.push(arguments);
    };
  }
  return window.gtag;
}

/**
 * Tracks Single Page Application (SPA) Page Views cleanly once per route transition
 * with strict zero-PHI path and location sanitization.
 */
export const trackPageView = (url: string, title?: string) => {
  try {
    const gtag = getGtag();
    const pageTitle = title || (typeof document !== 'undefined' ? document.title : 'Aegis Health AI');
    const [rawPath, rawSearch] = url.split('?');
    const safePath = sanitizeAnalyticsPath(rawPath || '/', rawSearch ? `?${rawSearch}` : '');
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://aegishealthai.co.in';
    const safeLocation = `${origin}${safePath}`;

    gtag('event', 'page_view', {
      send_to: GA_MEASUREMENT_ID,
      page_path: safePath,
      page_location: safeLocation,
      page_title: pageTitle.slice(0, 140),
    });

    if (typeof window !== 'undefined' && window.dataLayer) {
      window.dataLayer.push({
        event: 'virtual_page_view',
        page_path: safePath,
        page_location: safeLocation,
        page_title: pageTitle.slice(0, 140),
      });
    }
  } catch (err) {
    console.warn('[Analytics] Page view tracking error:', err);
  }
};

/**
 * Tracks custom user engagement events with strict zero-PHI parameter sanitization.
 */
export const trackEvent = (
  action: string,
  category: string,
  label?: string,
  value?: number,
  customParams?: Record<string, unknown>,
) => {
  try {
    const gtag = getGtag();
    const safeCustom = sanitizeAnalyticsParams(customParams);
    const safeLabel = label
      ? label
          .replace(EMAIL_PATTERN, '[redacted]')
          .replace(PHONE_IN_PATTERN, '[redacted]')
          .replace(AADHAAR_PATTERN, '[redacted]')
          .slice(0, 100)
      : undefined;

    const payload = {
      event_category: category,
      ...(safeLabel ? { event_label: safeLabel } : {}),
      ...(typeof value === 'number' && Number.isFinite(value) ? { value } : {}),
      ...safeCustom,
    };

    gtag('event', action, payload);

    if (typeof window !== 'undefined' && window.dataLayer) {
      window.dataLayer.push({
        event: action,
        ...payload,
      });
    }
  } catch (err) {
    console.warn('[Analytics] Event tracking error:', err);
  }
};

let vitalsObserverInitialized = false;

/**
 * Lightweight Core Web Vitals observer (LCP, CLS, INP) reporting privacy-safe
 * numeric performance telemetry to GA4 on page hide (bfcache-safe, zero unload handlers).
 */
export function initWebVitalsTelemetry(): void {
  if (vitalsObserverInitialized || typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') {
    return;
  }
  vitalsObserverInitialized = true;

  let lcpMs = 0;
  let clsScore = 0;
  let maxInpMs = 0;

  try {
    const lcpObs = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last) lcpMs = Math.round(last.startTime);
    });
    lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
  } catch {
    // Unsupported browser
  }

  try {
    const clsObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>) {
        if (!entry.hadRecentInput && typeof entry.value === 'number') {
          clsScore += entry.value;
        }
      }
    });
    clsObs.observe({ type: 'layout-shift', buffered: true });
  } catch {
    // Unsupported browser
  }

  try {
    const inpObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.duration > maxInpMs) {
          maxInpMs = Math.round(entry.duration);
        }
      }
    });
    inpObs.observe({ type: 'event', buffered: true });
  } catch {
    // Unsupported browser
  }

  const flushVitals = () => {
    if (document.visibilityState !== 'hidden') return;
    if (lcpMs > 0) {
      trackEvent('web_vital_lcp', 'WebVitals', sanitizeAnalyticsPath(window.location.pathname), lcpMs);
    }
    if (clsScore > 0) {
      trackEvent('web_vital_cls', 'WebVitals', sanitizeAnalyticsPath(window.location.pathname), Math.round(clsScore * 1000));
    }
    if (maxInpMs > 0) {
      trackEvent('web_vital_inp', 'WebVitals', sanitizeAnalyticsPath(window.location.pathname), maxInpMs);
    }
  };

  document.addEventListener('visibilitychange', flushVitals, { once: true });
}

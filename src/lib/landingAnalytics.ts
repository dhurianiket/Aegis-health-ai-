export type LandingAnalyticsEvent =
  | 'hero_interact'
  | 'marker_click'
  | 'organ_fact_open'
  | 'listen_click'
  | 'mode_switch'
  | 'quiz_complete'
  | 'share_click'
  | 'cta_click'
  | 'demo_reel_open';

export function trackLandingEvent(
  eventName: LandingAnalyticsEvent,
  params?: Record<string, string | number | boolean>,
): void {
  if (typeof window === 'undefined') return;
  const gtag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag === 'function') {
    try {
      gtag('event', eventName, {
        event_category: 'landing_v4',
        ...params,
      });
    } catch {
      // Analytics must never interrupt user interaction
    }
  }
}

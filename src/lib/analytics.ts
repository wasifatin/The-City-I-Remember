/**
 * Cookieless privacy-first analytics helper.
 * Emits coarse lifecycle events only — never stores cookies, fingerprinting IDs,
 * emails, or any memory content (titles, stories, tags, or coordinates).
 */
export type AnalyticsEventName =
  | 'entered_city'
  | 'opened_memory'
  | 'started_create'
  | 'finished_create'
  | 'page_view'
  | 'fallback_list_view';

declare global {
  interface Window {
    plausible?: (
      eventName: string,
      options?: { props?: Record<string, string | number | boolean> }
    ) => void;
  }
}

export function trackCityEvent(
  eventName: AnalyticsEventName,
  props?: Record<string, string | number | boolean>
): void {
  if (typeof window === 'undefined') return;

  // Strip any accidental content-bearing keys defensively
  const safeProps: Record<string, string | number | boolean> = {};
  if (props) {
    for (const [key, val] of Object.entries(props)) {
      if (key === 'route' || key === 'districtId' || key === 'privacy' || key === 'kind') {
        safeProps[key] = val;
      }
    }
  }

  if (typeof window.plausible === 'function') {
    window.plausible(eventName, { props: safeProps });
    return;
  }

  const endpoint = import.meta.env.VITE_PLAUSIBLE_API as string | undefined;
  const domain = import.meta.env.VITE_PLAUSIBLE_DOMAIN as string | undefined;
  if (endpoint && domain && typeof navigator !== 'undefined' && navigator.sendBeacon) {
    const payload = JSON.stringify({
      name: eventName,
      url: `${window.location.origin}${window.location.pathname}`,
      domain,
      props: safeProps,
    });
    navigator.sendBeacon(endpoint, new Blob([payload], { type: 'application/json' }));
  }
}

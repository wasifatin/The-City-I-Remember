import { useEffect, useState } from 'react';

const REDUCE_MOTION_STORAGE_KEY = 'city_reduce_motion_pref';

function readInitialReduceMotion(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const stored = window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY);
    if (stored === 'true') return true;
    if (stored === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

export function setGlobalReduceMotion(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
  document.documentElement.classList.toggle('reduce-motion', enabled);
  window.dispatchEvent(new CustomEvent('city-reduce-motion-change', { detail: enabled }));
}

export function useReducedMotionPreference(): boolean {
  const [reduced, setReduced] = useState<boolean>(readInitialReduceMotion);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    document.documentElement.classList.toggle('reduce-motion', reduced);

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onMqChange = (event: MediaQueryListEvent) => {
      try {
        if (window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY) !== null) return;
      } catch {
        // fall through
      }
      setReduced(event.matches);
    };
    const onCustomChange = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail;
      if (typeof detail === 'boolean') setReduced(detail);
    };

    if (mq?.addEventListener) mq.addEventListener('change', onMqChange);
    else mq?.addListener?.(onMqChange);
    window.addEventListener('city-reduce-motion-change', onCustomChange);
    return () => {
      if (mq?.removeEventListener) mq.removeEventListener('change', onMqChange);
      else mq?.removeListener?.(onMqChange);
      window.removeEventListener('city-reduce-motion-change', onCustomChange);
    };
  }, [reduced]);

  return reduced;
}

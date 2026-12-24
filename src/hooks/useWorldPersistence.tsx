import { useCallback, useEffect, useRef, useState } from 'react';
import type { UserWorldLayoutData as Layout } from '@/config/expansionPlots';
import { deleteAllUserMemories, getUserWorldLayout, saveUserWorldLayout } from '@/lib/api/cityApi';
import { isSupabaseConfigured } from '@/lib/supabase';
import { safeStorage } from '@/lib/safeStorage';

type Actions = {
  change: (layout: Layout) => void;
  reset: (layout: Layout, clear: boolean) => Promise<void>;
  sync: () => void;
  resolve: (local: boolean) => void;
};

export function useWorldPersistence(
  userId: string | undefined,
  layout: Layout,
  read: (scope: string, key: string) => Layout,
  apply: (layout: Layout) => void
) {
  const actions = useRef<Actions | null>(null);
  const [status, setStatus] = useState('');
  const [retry, setRetry] = useState(false);
  const [conflict, setConflict] = useState(false);

  useEffect(() => {
    const scope = userId ?? 'guest';
    const key = 'city_custom_layout_v3:' + scope;
    const remote = Boolean(userId && isSupabaseConfigured);
    let current = read(scope, key);
    let version: string | null = null;
    let pending = false;
    try {
      const meta = JSON.parse(safeStorage.getItem(key) ?? '{}');
      version = meta.version ?? null;
      pending = remote && meta.pending === true;
    } catch { /* read() already supplied a fallback */ }
    let active = true;
    let busy = false;
    let ready = !remote;
    let other: Awaited<ReturnType<typeof getUserWorldLayout>> = null;
    let timer: ReturnType<typeof setTimeout>;
    let first = true;
    let cached = true;
    const cache = () => {
      cached = safeStorage.setItem(key, JSON.stringify({ ...current, version, pending }));
      return cached;
    };
    const report = (message = '', failed = false) => {
      if (!active) return;
      setRetry(failed);
      setStatus(cached ? message : 'Browser storage unavailable. ' + message);
    };
    const replace = (next: Layout) => {
      current = next;
      apply(next);
    };
    const sync = async () => {
      if (!active || !remote || !userId || busy || other) return;
      busy = true;
      try {
        if (!ready) {
          const cloud = await getUserWorldLayout(userId);
          if (!active) return;
          if (cloud && pending && version !== cloud.version) {
            other = cloud;
            setConflict(true);
            report('This city changed on another device.');
            return;
          }
          version = cloud?.version ?? null;
          ready = true;
          if (cloud && !pending) {
            const { version: _, ...data } = cloud;
            const migrate = !data.sceneTransforms && Object.keys(current.sceneTransforms ?? {}).length > 0;
            replace({ ...data, starterPlot: data.starterPlot ?? current.starterPlot,
              sceneTransforms: data.sceneTransforms ?? current.sceneTransforms });
            pending = migrate;
            cache();
          }
          report();
        }
        while (active && pending) {
          const snapshot = current;
          report('Saving city…');
          const result = await saveUserWorldLayout(userId, snapshot, version);
          if (!active || !result) return;
          version = result.version;
          pending = current !== snapshot;
          cache();
          report('City saved');
          clearTimeout(timer);
          timer = setTimeout(() => report(), 1600);
        }
      } catch {
        ready = false;
        report('City sync failed. Changes may only be on this device.', true);
      } finally {
        busy = false;
      }
    };
    actions.current = {
      change(next) {
        // Ignore the previous account's render and state applied during hydration.
        if (first) { first = false; return; }
        if (Object.entries(next).every(([k, v]) => current[k as keyof Layout] === v)) return;
        current = next;
        pending = remote;
        cache();
        if (other) return;
        clearTimeout(timer);
        report(remote ? 'Saving city…' : '');
        if (remote) timer = setTimeout(sync, 450);
      },
      sync,
      resolve(local) {
        if (!other) return;
        const { version: latest, ...data } = other;
        version = latest;
        other = null;
        ready = true;
        setConflict(false);
        if (!local) {
          pending = false;
          replace({ ...data, starterPlot: data.starterPlot ?? current.starterPlot,
            sceneTransforms: data.sceneTransforms ?? {} });
        }
        cache();
        report();
        void sync();
      },
      async reset(next, clear) {
        if (busy || !ready || other) throw new Error('Finish syncing the city before resetting.');
        busy = true;
        clearTimeout(timer);
        try {
          let warning = '';
          if (userId && remote) {
            const result = await saveUserWorldLayout(userId, next, version, clear);
            if (!active || !result) return;
            version = result.version;
            if (result.cleanupFailed) warning = 'City reset. Some uploaded files could not be removed.';
          } else {
            if (userId && clear) await deleteAllUserMemories(userId);
            if (!active) return;
          }
          pending = false;
          replace(next);
          cache();
          report(warning);
        } catch (error) {
          if (remote) {
            ready = false;
            report('Reset could not be confirmed. Check sync before trying again.', true);
          }
          throw error;
        } finally { busy = false; }
      },
    };
    setConflict(false);
    report();
    replace(current);
    void sync();
    window.addEventListener('online', sync);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener('online', sync);
    };
  }, [userId, read, apply]);

  useEffect(() => { actions.current?.change(layout); }, [layout, userId]);
  const resetLayout = useCallback(async (next: Layout, clear: boolean) => {
    await actions.current?.reset(next, clear);
  }, []);
  const notice = status && (
    <div role="status" className="fixed bottom-4 left-1/2 z-[9999] max-w-[94vw] -translate-x-1/2 rounded-xl bg-midnight px-4 py-2 text-sm text-white shadow-lg">
      {status}
      {retry && <button className="ml-3 underline" onClick={() => actions.current?.sync()}>Retry</button>}
      {conflict && <>
        <button className="ml-3 underline" onClick={() => actions.current?.resolve(true)}>Keep this device</button>
        <button className="ml-3 underline" onClick={() => actions.current?.resolve(false)}>Use cloud</button>
      </>}
    </div>
  );
  return { resetLayout, notice };
}

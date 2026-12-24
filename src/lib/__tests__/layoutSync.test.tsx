// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { DEFAULT_PERSONAL_STARTER_PLOT, type UserWorldLayoutData } from '@/config/expansionPlots';
import { useWorldPersistence } from '@/hooks/useWorldPersistence';
import { getUserWorldLayout, saveUserWorldLayout } from '@/lib/api/cityApi';
import { safeStorage } from '@/lib/safeStorage';

vi.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true }));
vi.mock('@/lib/api/cityApi', () => ({
  getUserWorldLayout: vi.fn(), saveUserWorldLayout: vi.fn(), deleteAllUserMemories: vi.fn(),
}));
const read = (): UserWorldLayoutData => ({
  starterPlot: DEFAULT_PERSONAL_STARTER_PLOT, customPlots: [], customBridges: [],
  buildingPositions: {}, worldElements: [], sceneTransforms: {},
});
const mount = () => renderHook(() => {
  const [layout, edit] = useState(read);
  return { ...useWorldPersistence('a', layout, read, edit), layout, edit };
});
beforeEach(() => {
  const cache = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => cache.get(key) ?? null,
    setItem: (key: string, value: string) => cache.set(key, value),
  });
  vi.mocked(getUserWorldLayout).mockResolvedValue({ ...read(), version: 'v1' });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.clearAllMocks(); });

it('keeps the previous layout when a reset fails', async () => {
  const { result } = mount();
  await waitFor(() => expect(localStorage.getItem('city_custom_layout_v3:a')).toContain('v1'));
  const before = result.current.layout;
  vi.mocked(saveUserWorldLayout).mockRejectedValueOnce(new Error('failed'));
  await act(async () => {
    await expect(result.current.resetLayout(read(), true)).rejects.toThrow('failed');
  });
  expect(result.current.layout).toBe(before);
  expect(saveUserWorldLayout).toHaveBeenCalledWith('a', read(), 'v1', true);
});

it('coalesces edits and saves against the loaded version', async () => {
  vi.mocked(saveUserWorldLayout).mockResolvedValue({ version: 'v2', cleanupFailed: false });
  const { result } = mount();
  await waitFor(() => expect(localStorage.getItem('city_custom_layout_v3:a')).toContain('v1'));
  for (const x of [2, 3]) {
    act(() => result.current.edit({ ...read(), buildingPositions: { b: { x, z: 1 } } }));
  }
  await waitFor(() => expect(localStorage.getItem('city_custom_layout_v3:a')).toContain('v2'));
  expect(saveUserWorldLayout).toHaveBeenCalledTimes(1);
  expect(saveUserWorldLayout).toHaveBeenCalledWith('a', result.current.layout, 'v1');
});

it('keeps pending edits on a cloud conflict', async () => {
  const buildingPositions = { b: { x: 2, z: 3 } };
  localStorage.setItem('city_custom_layout_v3:a', JSON.stringify({ pending: true, version: 'old', buildingPositions }));
  const load = () => ({ ...read(), buildingPositions });
  const { result } = renderHook(() => {
    const [layout, apply] = useState(read);
    return { ...useWorldPersistence('a', layout, load, apply), layout };
  });
  await waitFor(() => expect(result.current.notice).toBeTruthy());
  expect(result.current.layout.buildingPositions).toEqual(buildingPositions);
  expect(saveUserWorldLayout).not.toHaveBeenCalled();
});

it('handles unavailable browser storage', () => {
  vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  expect(safeStorage.setItem('k', 'v')).toBe(false);
});

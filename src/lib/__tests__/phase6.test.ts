// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axe from 'axe-core';
import { createBuildingBlueprints } from '@/components/city/buildingBlueprints';
import { CityErrorPage } from '@/components/common/ErrorBoundary';
import { AccessibleCityListView } from '@/components/views/AccessibleCityListView';
import { LegalAndTrustPages } from '@/components/views/LegalAndTrustPages';
import { CityProvider } from '@/context/CityContext';
import { trackCityEvent } from '@/lib/analytics';
import { createMemoryAndBuilding } from '@/lib/api/cityApi';
import { deleteAccountAndAllData } from '@/lib/api/phase45Api';
import type { AuthUser, CityBuilding, DistrictId } from '@/lib/api/types';
import { findNextFreeBuildingSlot, layoutDistrictBuildings } from '@/lib/cityLayout';
import { getRecordedScrubbedEvents, reportClientError, scrubPii } from '@/lib/observability';
import { escapeHtmlForMeta, sanitizePlainText } from '@/lib/sanitize';
import { buildGlobalConstellationEdges } from '@/lib/similarity';
import { ambientAudio } from '@/lib/ambientAudio';

function installMemoryStorage(target: 'localStorage' | 'sessionStorage') {
  const map = new Map<string, string>();
  const mock: Storage = {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
  };
  Object.defineProperty(window, target, { value: mock, configurable: true, writable: true });
  Object.defineProperty(globalThis, target, { value: mock, configurable: true, writable: true });
}

beforeEach(() => {
  installMemoryStorage('localStorage');
  installMemoryStorage('sessionStorage');
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }),
    });
  }
});

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove('theme-light');
  delete document.documentElement.dataset.theme;
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/');
});

function renderWithProviders(node: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(CityProvider, null, node)
    )
  );
}

describe('Phase 6 — Hardening, Security, Stress & Accessibility', () => {
  it('sanitizes control characters, bidi overrides, and OG card HTML safely', () => {
    const hostile = 'Hello\u0007\u202E<script>alert(1)</script> "world"';
    const cleaned = sanitizePlainText(hostile);
    expect(cleaned).not.toContain('\u0007');
    expect(cleaned).not.toContain('\u202E');

    const escaped = escapeHtmlForMeta('<script>alert("xss")</script> & A\'s');
    expect(escaped).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; A&#39;s');
  });

  it('scrubs PII (emails, tokens, story text, titles) before error telemetry reports', () => {
    const scrubbed = scrubPii({
      email: 'visitor@example.com',
      story: 'Private diary story text',
      title: 'Hidden title',
      nested: {
        token: 'Bearer eyJhbGciOiJIUzI1NiJ9.abcdef.ghijk',
        detail: 'Failed for alice@example.org with eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.aaa.bbb',
      },
    });

    expect(scrubbed.email).toBe('[redacted]');
    expect(scrubbed.story).toBe('[redacted]');
    expect(scrubbed.title).toBe('[redacted]');
    expect(scrubbed.nested.token).toBe('[redacted]');
    expect(scrubbed.nested.detail).not.toContain('alice@example.org');
    expect(scrubbed.nested.detail).not.toContain('eyJhbGci');

    reportClientError(new Error('Upload issue for user@test.org'), {
      story: 'Sensitive story prose',
      districtId: 'quiet-gardens',
    });
    const events = getRecordedScrubbedEvents();
    const latest = events[events.length - 1];
    expect(latest.message).not.toContain('user@test.org');
    expect(latest.context?.story).toBe('[redacted]');
    expect(latest.context?.districtId).toBe('quiet-gardens');
  });

  it('keeps analytics events strictly cookieless and stripped of memory text', () => {
    const plausibleSpy = vi.fn();
    window.plausible = plausibleSpy;

    trackCityEvent('opened_memory', {
      districtId: 'childhood-lane',
      title: 'MUST_NOT_SEND',
      story: 'MUST_NOT_SEND',
      email: 'leak@example.com',
    } as unknown as Record<string, string>);

    expect(plausibleSpy).toHaveBeenCalledWith('opened_memory', {
      props: { districtId: 'childhood-lane' },
    });
    delete window.plausible;
  });

  it('prevents duplicate submissions via idempotencyKey and cascades account deletion', async () => {
    const testUser: AuthUser = {
      id: 'phase6-test-user',
      email: 'phase6@example.com',
      username: 'Tester',
      isAdmin: false,
      needsDisplayNamePrompt: false,
    };

    const payload = {
      category: 'love' as const,
      title: 'Harbor Bench',
      story: 'We sat watching ferries cross the dark harbor until midnight.',
      eventYear: 2019,
      emotionTags: ['peace'],
      buildingType: 'garden' as const,
      districtId: 'quiet-gardens' as const,
      privacy: 'private' as const,
      idempotencyKey: 'idem-same-submit-001',
    };

    const first = await createMemoryAndBuilding(payload, testUser);
    const second = await createMemoryAndBuilding(payload, testUser);
    expect(second.memory.id).toBe(first.memory.id);
    expect(second.building.id).toBe(first.building.id);

    await deleteAccountAndAllData(testUser.id);
    const stored = JSON.parse(window.localStorage.getItem('city_phase3_user_memories_v1') || '{}');
    expect(
      (stored.memories ?? []).filter((m: { userId?: string }) => m.userId === testUser.id)
    ).toHaveLength(0);
    expect(
      (stored.buildings ?? []).filter((b: { memoryId?: string }) => b.memoryId === first.memory.id)
    ).toHaveLength(0);
    expect(stored.savedByUser?.[testUser.id]).toBeUndefined();
    expect(stored.treeSettingsByUser?.[testUser.id]).toBeUndefined();
  });

  it('handles 5,000-memory / 2,000-building stress allocation and blueprint disposal cleanly', () => {
    const start = performance.now();
    const districts: DistrictId[] = [
      'childhood-lane',
      'garden-of-bonds',
      'learning-quarter',
      'forgotten-station',
      'dream-district',
      'quiet-gardens',
    ];

    const simulatedBuildings: CityBuilding[] = [];
    for (const dId of districts) {
      const batch = layoutDistrictBuildings(dId, 30);
      batch.forEach((slot, idx) => {
        simulatedBuildings.push({
          id: `b-${dId}-${idx}`,
          memoryId: `m-${dId}-${idx}`,
          buildingType: 'house',
          districtId: dId,
          posX: slot.posX,
          posZ: slot.posZ,
          rotationY: slot.rotationY,
          scale: slot.scale,
          title: `Memory ${idx}`,
          eventYear: 1990 + (idx % 36),
          category: 'childhood',
          emotionTags: ['nostalgia'],
          privacy: 'public',
          featured: false,
          status: 'approved',
        });
      });
    }

    while (simulatedBuildings.length < 2000) {
      const idx = simulatedBuildings.length;
      const dId = districts[idx % districts.length];
      const slot = findNextFreeBuildingSlot(dId, simulatedBuildings, `overflow-${idx}`);
      simulatedBuildings.push({
        id: `b-ov-${idx}`,
        memoryId: `m-ov-${idx}`,
        buildingType: 'observatory',
        districtId: dId,
        posX: slot.posX,
        posZ: slot.posZ,
        rotationY: slot.rotationY,
        scale: slot.scale,
        title: `Overflow Memory ${idx}`,
        eventYear: 2000 + (idx % 26),
        category: 'growth',
        emotionTags: ['hope'],
        privacy: 'public',
        featured: false,
        status: 'approved',
      });
    }

    const archivePool = Array.from({ length: 5000 }, (_, i) => ({
      id: `arch-${i}`,
      title: i % 50 === 0 ? `Lantern harbor ${i}` : `Ordinary autumn note ${i}`,
      year: 1980 + (i % 46),
    }));
    const filteredArchive = archivePool.filter((r) => r.title.includes('Lantern'));
    const edges = buildGlobalConstellationEdges(simulatedBuildings.slice(0, 120), 150);

    const blueprints = createBuildingBlueprints();
    for (const bp of Object.values(blueprints)) {
      bp.walls.dispose();
      bp.roof.dispose();
      bp.windows.dispose();
    }

    const elapsedMs = performance.now() - start;
    expect(simulatedBuildings).toHaveLength(2000);
    expect(filteredArchive).toHaveLength(100);
    expect(edges.length).toBeLessThanOrEqual(150);
    expect(elapsedMs).toBeLessThan(2500);
  });

  it('passes axe-core WCAG 2.2 AA automated audit with zero serious/critical violations', async () => {
    const listRender = renderWithProviders(React.createElement(AccessibleCityListView));
    const listResults = await axe.run(listRender.container);
    const listSerious = listResults.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(listSerious).toEqual([]);
    cleanup();

    window.history.replaceState({}, '', '/about');
    const aboutRender = renderWithProviders(React.createElement(LegalAndTrustPages));
    const aboutResults = await axe.run(aboutRender.container);
    const aboutSerious = aboutResults.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(aboutSerious).toEqual([]);
    cleanup();

    window.history.replaceState({}, '', '/privacy');
    const legalRender = renderWithProviders(React.createElement(LegalAndTrustPages));
    const legalResults = await axe.run(legalRender.container);
    const legalSerious = legalResults.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(legalSerious).toEqual([]);
    cleanup();

    const errRender = render(
      React.createElement(CityErrorPage, { code: '404', onGoHome: () => undefined })
    );
    const errResults = await axe.run(errRender.container);
    const errSerious = errResults.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(errSerious).toEqual([]);
  });

  it('passes axe-core WCAG 2.2 AA automated audit in Light Mode with zero serious/critical violations', async () => {
    window.localStorage.setItem('city_theme_mode', 'light');
    document.documentElement.classList.add('theme-light');
    document.documentElement.dataset.theme = 'light';

    const listRender = renderWithProviders(React.createElement(AccessibleCityListView));
    const listResults = await axe.run(listRender.container);
    const listSerious = listResults.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(listSerious).toEqual([]);
    cleanup();

    window.history.replaceState({}, '', '/about');
    const aboutRender = renderWithProviders(React.createElement(LegalAndTrustPages));
    const aboutResults = await axe.run(aboutRender.container);
    const aboutSerious = aboutResults.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(aboutSerious).toEqual([]);
    cleanup();

    const errRender = render(
      React.createElement(CityErrorPage, { code: '404', onGoHome: () => undefined })
    );
    const errResults = await axe.run(errRender.container);
    const errSerious = errResults.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(errSerious).toEqual([]);
  });

  it('disables built-in synth when no MP3 is uploaded and loops uploaded MP3 tracks cleanly', async () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-mp3');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    try {
      // Default volume on fresh load must be audible (0.65), not Number(null) === 0
      expect(ambientAudio.getSnapshot().volume).toBe(0.65);

      // With zero tracks, toggle must remain silent / off (no procedural synth fallback)
      expect(ambientAudio.toggle()).toBe(false);
      expect(ambientAudio.getPlaying()).toBe(false);

      const mp3File = new File([new Uint8Array([0x49, 0x44, 0x33, 0x03])], 'evening-piano.mp3', {
        type: 'audio/mpeg',
      });
      const badFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });

      await ambientAudio.uploadSongs([badFile]);
      expect(ambientAudio.getSnapshot().error).toMatch(/not a supported audio file/i);
      expect(ambientAudio.getSnapshot().tracks).toHaveLength(0);

      await ambientAudio.uploadSongs([mp3File]);
      const snap = ambientAudio.getSnapshot();
      expect(snap.tracks).toHaveLength(1);
      expect(snap.tracks[0].name).toBe('evening-piano');
      expect(snap.activeTrackId).toBe(snap.tracks[0].id);

      // Clean up track after test
      await ambientAudio.removeTrack(snap.tracks[0].id);
      expect(ambientAudio.getSnapshot().tracks).toHaveLength(0);
    } finally {
      createSpy.mockRestore();
      revokeSpy.mockRestore();
    }
  });
});

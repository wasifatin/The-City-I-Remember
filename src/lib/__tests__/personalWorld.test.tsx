// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  createMemoryAndBuilding,
  getCityBuildings,
  getUserWorldLayout,
  saveUserWorldLayout,
} from '@/lib/api/cityApi';
import { sendMagicLinkSignIn, updateProfileDisplayName } from '@/lib/api/authApi';
import { fetchEchoMemory, getDiscoverFeed, searchPublicMemories } from '@/lib/api/phase45Api';
import type { SearchFilters } from '@/lib/api/types';
import {
  answerAriaQuestion,
  getBlankCitySteps,
  getWizardStepGuidance,
} from '@/lib/ariaAssistant';
import { WizardAriaCoach } from '@/components/create/WizardAriaCoach';

const DEFAULT_FILTERS: SearchFilters = {
  query: '',
  category: 'all',
  districtId: 'all',
  yearMin: 1950,
  yearMax: 2027,
  emotionTag: 'all',
  buildingType: 'all',
  collectionId: 'all',
  sort: 'newest',
};

function installMockStorage() {
  const map = new Map<string, string>();
  const mockStorage: Storage = {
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
  Object.defineProperty(window, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
}

describe('Logged-out demo vs signed-in personal worlds', () => {
  beforeEach(() => {
    installMockStorage();
  });

  afterEach(() => {
    cleanup();
  });

  it('keeps logged-out overview on 40 demo memories while new Gmail users start with a blank map and isolated saved history', async () => {
    // 1. Logged-out overview sees only the 40 demo showcase memories
    const demoBuildings = await getCityBuildings(null);
    expect(demoBuildings).toHaveLength(40);

    // 2. User A signs in -> blank map, blank discover feed, blank archive search, blank layout
    const authA = await sendMagicLinkSignIn('newuser.a@gmail.com');
    const userA = (await updateProfileDisplayName(authA.user!.id, 'User A'))!;

    expect(await getCityBuildings(userA.id)).toHaveLength(0);
    expect((await getDiscoverFeed('recent', 8, 0, userA.id)).items).toHaveLength(0);
    expect((await searchPublicMemories(DEFAULT_FILTERS, 0, 16, userA.id)).total).toBe(0);
    expect(await getUserWorldLayout(userA.id)).toBeNull();

    // 3. User A creates their own memory (even marked public) & invokes saveUserWorldLayout cleanly
    await createMemoryAndBuilding(
      {
        category: 'childhood',
        title: 'User A Mango Courtyard',
        story: 'Monsoon afternoons under the corrugated tin roof with warm muri and tea.',
        eventYear: 2012,
        emotionTags: ['warmth'],
        buildingType: 'house',
        districtId: 'childhood-lane',
        privacy: 'public',
        isMilestone: true,
      },
      userA
    );

    await expect(
      saveUserWorldLayout(
        userA.id,
        [
          {
            id: 'plot-a',
            name: 'Harbor Pier',
            centerX: 68,
            centerZ: 24,
            radius: 10,
            accentColor: '#E6B951',
            lightColor: '#F4C86A',
            subtitle: 'Warm brass harbor lanterns',
            createdAt: '2026-01-01T00:00:00Z',
          },
        ],
        []
      )
    ).resolves.toBeUndefined();

    // 4. Returning User A sees their saved building, Discover/Archive entries, and no Echo crossover
    const aBuildings = await getCityBuildings(userA.id);
    expect(aBuildings).toHaveLength(1);
    expect(aBuildings[0].title).toBe('User A Mango Courtyard');
    expect((await getDiscoverFeed('featured', 8, 0, userA.id)).items).toHaveLength(1);
    expect((await searchPublicMemories(DEFAULT_FILTERS, 0, 16, userA.id)).total).toBe(1);

    // Echo for a 1-memory personal city gracefully returns null rather than mixing demo memories
    expect(await fetchEchoMemory(aBuildings[0].memoryId, [], aBuildings, userA.id)).toBeNull();

    // 5. User B signs in -> still gets a blank map with zero leakage from User A
    const authB = await sendMagicLinkSignIn('newuser.b@gmail.com');
    const userB = (await updateProfileDisplayName(authB.user!.id, 'User B'))!;
    expect(await getCityBuildings(userB.id)).toHaveLength(0);
    expect((await searchPublicMemories(DEFAULT_FILTERS, 0, 16, userB.id)).total).toBe(0);
    expect((await getDiscoverFeed('recent', 8, 0, userB.id)).items).toHaveLength(0);

    // 6. Logged-out overview STILL shows only the 40 demo memories and never User A's entry
    const demoAfter = await getCityBuildings(null);
    expect(demoAfter).toHaveLength(40);
    const demoSearchForUserA = await searchPublicMemories({
      ...DEFAULT_FILTERS,
      query: 'Mango Courtyard',
    });
    expect(demoSearchForUserA.total).toBe(0);
  });
});

describe('Aria continuous onboarding and wizard guidance', () => {
  beforeEach(() => {
    installMockStorage();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it('produces blank-map onboarding steps, first-building celebration, wizard step tips, and contextual Q&A', () => {
    const blankSteps = getBlankCitySteps(0);
    expect(blankSteps[0].title).toMatch(/blank city/i);
    expect(blankSteps[0].actionId).toBe('open_create');

    const builtSteps = getBlankCitySteps(1);
    expect(builtSteps[0].title).toMatch(/first memory is glowing/i);
    expect(builtSteps[0].actionId).toBe('finish_onboarding');

    const stepTip = getWizardStepGuidance(5, {
      category: 'other',
      districtId: 'dream-district',
      buildingType: 'mosque',
      kind: 'memory',
      privacy: 'private',
      titleLength: 14,
      storyLength: 40,
      hasPhoto: false,
      confirmedRights: false,
    });
    expect(stepTip.stepTitle).toMatch(/Step 6 of 8/i);
    expect(stepTip.readyHint).toMatch(/Dream District/i);

    const blankAnswer = answerAriaQuestion('Why is my map blank?', {
      isSignedIn: true,
      isNewUserOnboarding: true,
      buildingCount: 0,
    });
    expect(blankAnswer.answer).toMatch(/intentionally blank/i);
    expect(blankAnswer.actionId).toBe('open_create');

    const historyAnswer = answerAriaQuestion('Will my history be saved on my gmail?', {
      isSignedIn: true,
      isNewUserOnboarding: true,
      buildingCount: 0,
    });
    expect(historyAnswer.answer).toMatch(/saved to your account/i);
  });

  it('expands WizardAriaCoach automatically only for new users and answers questions without clearing', () => {
    // New user -> expanded automatically
    render(
      <WizardAriaCoach
        stepIndex={1}
        isNewUserOnboarding={true}
        category="childhood"
        districtId="childhood-lane"
        buildingType="house"
        kind="memory"
        privacy="private"
        titleLength={0}
        storyLength={0}
        hasPhoto={false}
        confirmedRights={false}
        buildingCount={0}
      />
    );

    expect(screen.getByText(/Step 2 of 8 · Name Your Memory/i)).toBeTruthy();
    const input = screen.getByPlaceholderText(/Ask Aria anything about this step/i);
    fireEvent.change(input, { target: { value: 'Who can see this?' } });
    fireEvent.submit(input.closest('form')!);
    expect(screen.getByText(/Logged-out visitors see only the curated demo city/i)).toBeTruthy();

    cleanup();

    // Returning ("old") user -> starts collapsed so workflow stays uncluttered
    render(
      <WizardAriaCoach
        stepIndex={1}
        isNewUserOnboarding={false}
        category="childhood"
        districtId="childhood-lane"
        buildingType="house"
        kind="memory"
        privacy="private"
        titleLength={10}
        storyLength={30}
        hasPhoto={false}
        confirmedRights={true}
        buildingCount={4}
      />
    );
    expect(screen.queryByPlaceholderText(/Ask Aria anything about this step/i)).toBeNull();
    expect(screen.getByRole('button', { name: /Aria help/i })).toBeTruthy();

    // Clicking "Aria help" still opens on demand for returning users
    fireEvent.click(screen.getByRole('button', { name: /Aria help/i }));
    expect(screen.getByPlaceholderText(/Ask Aria anything about this step/i)).toBeTruthy();
  });

  it('AriaGuide auto-opens for new blank-map users and stays quiet for returning users', async () => {
    const setGuideSpy = vi.fn();
    let mockCityState = {
      route: '/',
      enteredCity: true,
      createWizardOpen: false,
      openCreateWizard: vi.fn(),
      flyToDistrict: vi.fn(),
      listViewOpen: false,
      user: { id: 'new-user-1', email: 'new@gmail.com', displayName: 'New' },
      buildings: [] as Array<{ memoryId: string }>,
      isLoadingCity: false,
      isNewUserOnboarding: true,
      dismissNewUserOnboarding: vi.fn(),
      setPlotsModalOpen: vi.fn(),
      justBuiltMemoryId: null as string | null,
    };

    vi.resetModules();
    vi.doMock('@/context/CityContext', () => ({
      useCity: () => mockCityState,
    }));
    vi.doMock('@/lib/futureFx', () => ({
      futureFx: {
        setGuide: setGuideSpy,
        setTour: vi.fn(),
      },
      useFutureFx: () => ({ guide: true, tour: false, neon: false }),
    }));

    const { AriaGuide } = await import('@/components/experience/AriaGuide');

    const rendered = render(<AriaGuide />);
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(setGuideSpy).toHaveBeenCalledWith(true);
    expect(screen.getByText(/Welcome to your blank city/i)).toBeTruthy();

    setGuideSpy.mockClear();
    mockCityState = {
      ...mockCityState,
      user: { id: 'old-user-2', email: 'old@gmail.com', displayName: 'Old' },
      buildings: [{ memoryId: 'mem-1' }],
      isNewUserOnboarding: false,
    };
    rendered.rerender(<AriaGuide />);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    // Returning users never get forced auto-open onboarding (only setGuide(false) on switch)
    expect(setGuideSpy).not.toHaveBeenCalledWith(true);
  });
});

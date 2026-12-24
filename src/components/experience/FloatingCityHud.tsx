import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  CalendarHeart,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Eraser,
  Hand,
  Info,
  Lightbulb,
  List,
  LogOut,
  MapPin,
  Moon,
  MoreHorizontal,
  Plus,
  RotateCcw,
  RotateCw,
  Shield,
  Sliders,
  Sun,
  Trees,
  User,
  Waypoints,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCity } from '@/context/CityContext';
import { subscribeCameraHeading } from '@/config/environmentPresets';
import { usePopoverAnchor } from '@/hooks/usePopoverAnchor';
import { useWalkMode } from '@/lib/walkMode';
import { MusicPlayerControl } from '@/components/experience/MusicPlayerControl';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { CitySearchBar } from '@/components/explore/CitySearchBar';
import {
  LayersControl,
  TimeTravelBar,
  WeatherAtmospherePill,
} from '@/components/explore/LayersAndTimeTravel';

const CompassNeedle: React.FC = () => {
  const needleRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    return subscribeCameraHeading((deg) => {
      if (needleRef.current) {
        needleRef.current.style.transform = `rotate(${(-deg).toFixed(1)}deg)`;
      }
    });
  }, []);
  return (
    <svg
      ref={needleRef}
      viewBox="0 0 24 24"
      className="h-4 w-4 transition-transform duration-75"
      aria-hidden="true"
    >
      <polygon points="12,3 15.2,12 8.8,12" fill="currentColor" className="text-gold" />
      <polygon points="12,21 15.2,12 8.8,12" fill="currentColor" className="text-muted-blue/65" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" className="text-cream" />
    </svg>
  );
};

export const FloatingCityHud: React.FC = () => {
  const {
    route,
    navigate,
    enteredCity,
    user,
    openAuthModal,
    updateDisplayName,
    signOut,
    unreadNotificationCount,
    openCreateWizard,
    createWizardOpen,
    districts,
    buildings,
    isCityError,
    retryLoadCity,
    activeDistrictId,
    flyToDistrict,
    flyToConstructionQuarter,
    flyToOverview,
    discoverOpen,
    setDiscoverOpen,
    listViewOpen,
    setListViewOpen,
    webglFallbackReason,
    risingBuilding,
    selectedMemoryId,
    setTreeListModalOpen,
    recapSeasonActive,
    festivalLightsActive,
    timeTravelLayerOn,
    themePreference,
    setThemePreference,
    lightSwitchMode,
    toggleLightSwitchMode,
    setAllElementLights,
    starterPlot,
    customPlots,
    worldElements,
    setPlotsModalOpen,
    customizerOpen,
    setCustomizerOpen,
    customizeMode,
    setCustomizeMode,
    flyToPlot,
  } = useCity();

  const { active: walkActive } = useWalkMode();

  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [districtsExpanded, setDistrictsExpanded] = useState(true);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  const accountTriggerRef = useRef<HTMLDivElement | null>(null);
  const accountPopoverRef = useRef<HTMLDivElement | null>(null);
  const closeAccountMenu = useCallback(() => {
    setAccountMenuOpen(false);
    setEditingName(false);
    setNameError(null);
  }, []);
  const accountCoords = usePopoverAnchor(
    accountMenuOpen,
    accountTriggerRef,
    accountPopoverRef,
    closeAccountMenu,
    { preferredWidth: 240, align: 'right', gap: 8 }
  );

  const moreTriggerRef = useRef<HTMLDivElement | null>(null);
  const morePopoverRef = useRef<HTMLDivElement | null>(null);
  const closeMoreMenu = useCallback(() => setMoreMenuOpen(false), []);
  const moreCoords = usePopoverAnchor(moreMenuOpen, moreTriggerRef, morePopoverRef, closeMoreMenu, {
    preferredWidth: 210,
    align: 'right',
    gap: 8,
  });

  if (!enteredCity || createWizardOpen || route === '/admin' || route === '/recap') {
    return null;
  }

  const showCityChrome = route === '/' && !listViewOpen && !walkActive;

  const themeSwitcher = (
    <div
      role="group"
      aria-label="Day and Night theme mode"
      className="diary-card inline-flex h-10 shrink-0 items-center gap-0.5 rounded-full p-0.5"
    >
      <button
        type="button"
        onClick={() => setThemePreference('light')}
        aria-pressed={themePreference === 'light'}
        aria-label="Switch to Day mode"
        title="Day Mode"
        className={`inline-flex h-8.5 w-8.5 items-center justify-center rounded-full font-ui-label text-xs transition ${
          themePreference === 'light'
            ? 'bg-gold/22 text-gold'
            : 'text-cream/80 hover:text-cream'
        }`}
      >
        <Sun className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => setThemePreference('dark')}
        aria-pressed={themePreference === 'dark'}
        aria-label="Switch to Night mode"
        title="Night Mode"
        className={`inline-flex h-8.5 w-8.5 items-center justify-center rounded-full font-ui-label text-xs transition ${
          themePreference === 'dark'
            ? 'bg-gold/22 text-gold'
            : 'text-cream/80 hover:text-cream'
        }`}
      >
        <Moon className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => setThemePreference('auto')}
        aria-pressed={themePreference === 'auto'}
        aria-label="Auto day/night from local time"
        title="Auto (local time)"
        className={`inline-flex h-8.5 w-8.5 items-center justify-center rounded-full font-ui-label text-xs transition ${
          themePreference === 'auto'
            ? 'bg-gold/22 text-gold'
            : 'text-cream/80 hover:text-cream'
        }`}
      >
        <Clock className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  const actionButtons = (
    <>
      {route === '/' && !listViewOpen && (
        <button
          type="button"
          onClick={() => setDiscoverOpen(!discoverOpen)}
          aria-label="Discover"
          title="Discover stories"
          className={`diary-card inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-ui-label text-xs transition md:w-10 md:px-0 2xl:w-auto 2xl:px-3 px-3 ${
            discoverOpen ? 'border-gold/60 text-gold' : 'text-cream/85 hover:border-gold/45'
          }`}
        >
          <Compass className="h-3.5 w-3.5 shrink-0 text-gold" />
          <span className="md:hidden 2xl:inline">Discover</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => navigate(route === '/archive' ? '/' : '/archive')}
        aria-label="Archive"
        title="Memory Archive"
        className={`diary-card inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-ui-label text-xs transition md:w-10 md:px-0 2xl:w-auto 2xl:px-3 px-3 ${
          route === '/archive'
            ? 'border-gold/60 text-gold'
            : 'text-cream/85 hover:border-gold/45'
        }`}
      >
        <BookOpen className="h-3.5 w-3.5 shrink-0 text-gold" />
        <span className="md:hidden 2xl:inline">Archive</span>
      </button>

      <button
        type="button"
        onClick={openCreateWizard}
        className="diary-panel inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-gold/60 bg-gold/18 px-3 font-ui-label text-xs font-medium text-cream shadow-[0_0_24px_rgba(214,181,116,0.18)] transition hover:border-gold hover:bg-gold/28 xl:px-3.5"
      >
        <Plus className="h-3.5 w-3.5 shrink-0 text-gold" />
        <span>Create Memory</span>
      </button>

      <button
        type="button"
        onClick={() => navigate(route === '/my-memories' ? '/' : '/my-memories')}
        aria-label="My Memories"
        title="My Memories"
        className={`diary-card relative inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-ui-label text-xs transition md:w-10 md:px-0 xl:w-auto xl:px-3 px-3 ${
          route === '/my-memories'
            ? 'border-gold/60 text-gold'
            : 'text-cream/85 hover:border-gold/45'
        }`}
      >
        <User className="h-3.5 w-3.5 shrink-0 text-gold xl:hidden md:inline hidden" />
        <span className="md:hidden xl:inline">My Memories</span>
        {unreadNotificationCount > 0 && (
          <span
            aria-label={`${unreadNotificationCount} unread notifications`}
            className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-gold xl:static"
          />
        )}
      </button>

      {route === '/' && !listViewOpen && (
        <button
          type="button"
          onClick={() => setPlotsModalOpen(true)}
          aria-label="Plots & Bridges"
          title="Create new mindmap plots and connect them with arched bridges"
          className="diary-card inline-flex h-10 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 sm:px-3 font-ui-label text-[11px] sm:text-xs text-cream/85 transition hover:border-gold/45 hover:text-gold md:w-10 md:px-0 2xl:w-auto 2xl:px-3"
        >
          <Waypoints className="h-3.5 w-3.5 shrink-0 text-gold" />
          <span className="md:hidden 2xl:inline">Plots &amp; Bridges</span>
        </button>
      )}

      {route === '/' && !listViewOpen && (
        <button
          type="button"
          onClick={() => setCustomizerOpen(!customizerOpen)}
          aria-pressed={customizerOpen}
          aria-label="Customize"
          title="Open Elements Menu Bar — drag elements onto the map or freely move any material"
          className={`diary-card inline-flex h-10 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 sm:px-3 font-ui-label text-[11px] sm:text-xs transition md:w-10 md:px-0 2xl:w-auto 2xl:px-3 ${
            customizerOpen || customizeMode
              ? 'border-gold/65 bg-gold/18 text-gold'
              : 'text-cream/85 hover:border-gold/45 hover:text-gold'
          }`}
        >
          <Sliders className="h-3.5 w-3.5 shrink-0 text-gold" />
          <span className="md:hidden 2xl:inline">{customizeMode ? 'Customizing' : 'Customize'}</span>
        </button>
      )}

      {route === '/' && !listViewOpen && <LayersControl compact />}

      {route === '/' && !webglFallbackReason && (
        <button
          type="button"
          onClick={() => setListViewOpen(!listViewOpen)}
          aria-pressed={listViewOpen}
          aria-label="Toggle accessible List View"
          title="Accessible list directory"
          className={`diary-card inline-flex h-10 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 sm:px-3 font-ui-label text-[11px] sm:text-xs transition md:w-10 md:px-0 2xl:w-auto 2xl:px-3 ${
            listViewOpen ? 'border-gold/60 text-gold' : 'text-cream/85 hover:border-gold/45'
          }`}
        >
          <List className="h-3.5 w-3.5 shrink-0 text-gold" />
          <span className="md:hidden 2xl:inline">List View</span>
        </button>
      )}

      {/* Overflow "More" menu (About, Recap, Admin) */}
      <div ref={moreTriggerRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setMoreMenuOpen((v) => !v)}
          aria-expanded={moreMenuOpen}
          aria-label="More pages"
          title="About, Recap & Stewardship"
          className={`diary-card inline-flex h-10 w-10 items-center justify-center rounded-full font-ui-label text-xs transition ${
            moreMenuOpen || route === '/about' ? 'border-gold/60 text-gold' : 'text-cream/85 hover:border-gold/45'
          }`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>

        {moreMenuOpen &&
          moreCoords &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={morePopoverRef}
              role="menu"
              aria-label="More pages"
              style={{
                top: moreCoords.top,
                right: moreCoords.right,
                ...(moreCoords.left !== undefined ? { left: moreCoords.left } : {}),
                maxHeight: moreCoords.maxHeight,
              }}
              className="diary-panel paper-grain fixed z-50 w-auto overflow-y-auto rounded-xl p-1.5 shadow-2xl sm:w-52"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeMoreMenu();
                  navigate(route === '/about' ? '/' : '/about');
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 font-ui-label text-xs transition hover:bg-midnight/50 ${
                  route === '/about' ? 'text-gold' : 'text-cream/90'
                }`}
              >
                <Info className="h-3.5 w-3.5 text-gold" />
                <span>About</span>
              </button>

              {recapSeasonActive && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeMoreMenu();
                    navigate('/recap');
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 font-ui-label text-xs transition hover:bg-midnight/50 ${
                    festivalLightsActive ? 'text-gold' : 'text-cream/90'
                  }`}
                >
                  <CalendarHeart className="h-3.5 w-3.5 text-gold" />
                  <span>Dec 31 Recap</span>
                </button>
              )}

              {user?.isAdmin && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeMoreMenu();
                    navigate('/admin');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 font-ui-label text-xs text-lavender transition hover:bg-midnight/50"
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span>Admin Studio</span>
                </button>
              )}
            </div>,
            document.body
          )}
      </div>

      {/* Account Menu */}
      {user ? (
        <div ref={accountTriggerRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setAccountMenuOpen((v) => !v)}
            aria-expanded={accountMenuOpen}
            aria-label={user.username}
            title={user.username}
            className="diary-card inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 font-ui-label text-xs text-cream/90 transition hover:border-gold/45"
          >
            <User className="h-3.5 w-3.5 shrink-0 text-gold" />
            <span className="max-w-[84px] truncate">{user.username}</span>
          </button>

          {accountMenuOpen &&
            accountCoords &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                ref={accountPopoverRef}
                role="dialog"
                aria-label="Account menu"
                style={{
                  top: accountCoords.top,
                  right: accountCoords.right,
                  ...(accountCoords.left !== undefined ? { left: accountCoords.left } : {}),
                  maxHeight: accountCoords.maxHeight,
                }}
                className="diary-panel fixed z-50 w-auto overflow-y-auto rounded-xl p-2.5 shadow-2xl sm:w-60"
              >
                <div className="border-b border-gold/15 px-2 pb-2">
                  <p className="truncate font-ui-label text-xs font-medium text-cream">
                    {user.username}
                  </p>
                  <p className="truncate text-[11px] text-muted-blue">{user.email}</p>
                </div>

                {editingName ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const clean = nameDraft.trim();
                      if (!clean) {
                        setNameError('Please enter a nickname.');
                        return;
                      }
                      setSavingName(true);
                      setNameError(null);
                      try {
                        await updateDisplayName(clean);
                        setEditingName(false);
                      } catch (err) {
                        setNameError(
                          err instanceof Error ? err.message : 'Could not save nickname.'
                        );
                      } finally {
                        setSavingName(false);
                      }
                    }}
                    className="mt-2 space-y-1.5 px-1"
                  >
                    <label htmlFor="hud-nickname-input" className="sr-only">
                      Nickname
                    </label>
                    <input
                      id="hud-nickname-input"
                      type="text"
                      autoFocus
                      maxLength={48}
                      value={nameDraft}
                      onChange={(e) => {
                        setNameDraft(e.target.value);
                        setNameError(null);
                      }}
                      placeholder="Enter nickname"
                      className="w-full rounded-lg border border-gold/30 bg-midnight/80 px-2.5 py-1.5 text-xs text-cream"
                    />
                    {nameError && (
                      <p role="alert" className="text-[11px] text-gold">
                        {nameError}
                      </p>
                    )}
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={savingName}
                        onClick={() => {
                          setEditingName(false);
                          setNameError(null);
                        }}
                        className="px-2 py-1 text-[11px] text-muted-blue hover:text-cream"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingName}
                        className="rounded-md bg-gold/20 px-2.5 py-1 text-[11px] text-gold disabled:opacity-50"
                      >
                        {savingName ? 'Saving…' : 'Save'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(user.username);
                      setNameError(null);
                      setEditingName(true);
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 font-ui-label text-xs text-cream/85 transition hover:bg-midnight/50"
                  >
                    <User className="h-3.5 w-3.5 text-gold" />
                    <span>Edit display name</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    closeAccountMenu();
                    await signOut();
                  }}
                  className="mt-0.5 flex w-full items-center gap-2 rounded-lg px-2 py-2 font-ui-label text-xs text-muted-blue transition hover:bg-midnight/50 hover:text-cream"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              </div>,
              document.body
            )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => openAuthModal()}
          aria-label="Sign in"
          title="Sign in"
          className="diary-card inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 font-ui-label text-xs text-muted-blue transition hover:border-gold/45 hover:text-cream md:w-10 md:px-0 xl:w-auto xl:px-3"
        >
          <User className="h-3.5 w-3.5 shrink-0" />
          <span className="md:hidden xl:inline">Sign in</span>
        </button>
      )}
    </>
  );

  return (
    <>
      {/* Sleek Single-Row Top Bar (never wraps into stacked rows or clips popovers; single DOM instance for Theme + Music) */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-32 flex flex-col gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-4 sm:pt-3.5">
        <div className="flex flex-wrap items-center justify-between gap-y-1.5 gap-x-2 lg:flex-nowrap">
          {/* Brand */}
          <button
            type="button"
            onClick={() => {
              navigate('/');
              flyToOverview();
            }}
            className="diary-card pointer-events-auto order-1 inline-flex h-10 max-w-[46vw] shrink-0 items-center whitespace-nowrap rounded-full px-3 text-left transition hover:border-gold/45 sm:max-w-none xl:px-4"
          >
            <span className="truncate font-serif-editorial text-sm tracking-wide text-cream sm:text-base">
              The City I Remember
            </span>
          </button>

          {/* Theme + Music (pinned top-right on mobile/tablet; far right on desktop; single instance) */}
          <div className="pointer-events-auto order-2 flex shrink-0 items-center gap-1 xl:gap-1.5 lg:order-3">
            {themeSwitcher}
            <MusicPlayerControl compact />
          </div>

          {/* Primary Actions Strip (single horizontal row on desktop; scrollable strip on mobile/tablet with portaled popovers) */}
          <div className="pointer-events-auto order-3 flex w-full flex-nowrap items-center gap-1 overflow-x-auto pb-0.5 [mask-image:linear-gradient(to_right,black_92%,transparent_100%)] lg:order-2 lg:ml-auto lg:w-auto lg:overflow-visible lg:pb-0 lg:[mask-image:none] xl:gap-1.5 [&::-webkit-scrollbar]:hidden">
            {actionButtons}
          </div>
        </div>

        {/* Sub-row: centered Search Bar + right Weather Pill (only on live 3D city view) */}
        {showCityChrome && (
          <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-[290px_minmax(0,1fr)_auto] xl:grid-cols-[1fr_minmax(0,440px)_1fr]">
            <div className="hidden lg:block" aria-hidden="true" />
            <CitySearchBar />
            <div className="hidden justify-end xl:flex">
              <WeatherAtmospherePill align="right" />
            </div>
          </div>
        )}
      </header>

      {/* Error Recovery Overlay */}
      {isCityError && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-midnight/75 p-4 backdrop-blur-sm">
          <div className="diary-panel max-w-sm rounded-2xl p-6 text-center">
            <p className="font-serif-editorial text-2xl text-cream">
              The city is quiet right now. Try again?
            </p>
            <button
              type="button"
              onClick={retryLoadCity}
              className="mt-4 inline-flex items-center gap-2 rounded-full border border-gold/55 bg-gold/15 px-5 py-2 font-ui-label text-xs text-cream hover:bg-gold/25"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Try again
            </button>
          </div>
        </div>
      )}

      {/* Floating District / Mindmap Navigation Map (collapsible on all viewports) */}
      {showCityChrome && (
        <aside
          aria-label={user ? 'Mindmap plots navigation' : 'Districts quick navigation'}
          className={`diary-card diary-scroll fixed bottom-5 left-4 z-20 hidden max-h-[calc(100dvh-148px)] overflow-y-auto rounded-2xl transition-all md:block ${
            districtsExpanded ? 'w-56 p-3' : 'w-auto px-3 py-2'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setDistrictsExpanded((v) => !v)}
              aria-expanded={districtsExpanded}
              className="inline-flex items-center gap-1.5 font-ui-label text-[10px] tracking-[0.15em] uppercase text-gold hover:opacity-85"
            >
              <MapPin className="h-3 w-3" />
              <span>{user ? 'Your Mindmap' : 'Districts'}</span>
              {districtsExpanded ? (
                <ChevronDown className="h-3 w-3 opacity-80" />
              ) : (
                <ChevronUp className="h-3 w-3 opacity-80" />
              )}
            </button>
            {districtsExpanded && (
              <button
                type="button"
                onClick={flyToOverview}
                className="font-ui-label text-[10px] text-muted-blue hover:text-cream"
              >
                {user ? starterPlot.name : 'Overview'}
              </button>
            )}
          </div>

          {districtsExpanded && (
            <>
              <div className="mt-2.5 space-y-1">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => flyToPlot(starterPlot.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg bg-gold/10 px-2 py-1.5 text-left text-xs text-cream transition hover:bg-gold/18"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: starterPlot.accentColor }}
                        />
                        <span className="truncate">{starterPlot.name}</span>
                      </span>
                      <span className="font-ui-label text-[10px] text-gold/85">Start</span>
                    </button>
                    {customPlots.map((cp) => (
                      <button
                        key={cp.id}
                        type="button"
                        onClick={() => flyToPlot(cp.id)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-cream/90 transition hover:bg-midnight/40 hover:text-gold"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: cp.accentColor }}
                          />
                          <span className="truncate">{cp.name}</span>
                        </span>
                        <span className="font-ui-label text-[10px] text-gold/80">Plot</span>
                      </button>
                    ))}
                    <p className="px-2 pt-1 text-[10px] text-muted-blue">
                      {buildings.length} {buildings.length === 1 ? 'memory' : 'memories'} ·{' '}
                      {worldElements.length} element{worldElements.length === 1 ? '' : 's'}
                    </p>
                  </>
                ) : (
                  <>
                    {districts.map((d) => {
                      const isActive = activeDistrictId === d.id;
                      const count = buildings.filter((b) => b.districtId === d.id).length;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => flyToDistrict(d.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                            isActive
                              ? 'bg-gold/15 text-cream'
                              : 'text-muted-blue hover:bg-midnight/40 hover:text-cream'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: d.visualTheme.accentColor }}
                            />
                            <span className="truncate">{d.name}</span>
                          </span>
                          {d.id !== 'grove' && (
                            <span className="font-ui-label text-[10px] text-muted-blue/75">{count}</span>
                          )}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={flyToConstructionQuarter}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-muted-blue transition hover:bg-midnight/40 hover:text-cream"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-lavender" />
                        <span className="truncate">Construction Quarter</span>
                      </span>
                      <span className="font-ui-label text-[10px] text-muted-blue/75">
                        {buildings.filter((b) => b.kind === 'unfinished').length}
                      </span>
                    </button>
                    {customPlots.map((cp) => (
                      <button
                        key={cp.id}
                        type="button"
                        onClick={() => flyToPlot(cp.id)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-cream/90 transition hover:bg-midnight/40 hover:text-gold"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: cp.accentColor }}
                          />
                          <span className="truncate">{cp.name}</span>
                        </span>
                        <span className="font-ui-label text-[10px] text-gold/80">Plot</span>
                      </button>
                    ))}
                  </>
                )}
              </div>

              <div className="mt-2.5 border-t border-gold/15 pt-2 space-y-1.5">
                <button
                  type="button"
                  onClick={() => setCustomizerOpen(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-gold/40 bg-gold/15 py-1.5 font-ui-label text-[11px] text-cream transition hover:border-gold hover:bg-gold/25"
                >
                  <Sliders className="h-3.5 w-3.5 text-gold" />
                  <span>Elements Bar &amp; Drag</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCustomizeMode(!customizeMode)}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 font-ui-label text-[11px] transition ${
                    customizeMode
                      ? 'border-gold bg-gold/25 text-gold'
                      : 'border-muted-blue/25 text-cream/85 hover:border-gold/45 hover:text-gold'
                  }`}
                >
                  <Hand className="h-3.5 w-3.5 text-gold" />
                  <span>{customizeMode ? 'Drag Mode: ON' : 'Drag Mode: OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlotsModalOpen(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-gold/30 bg-gold/10 py-1.5 font-ui-label text-[11px] text-cream transition hover:border-gold hover:bg-gold/20"
                >
                  <Waypoints className="h-3.5 w-3.5 text-gold" />
                  <span>Add Plot / Bridge</span>
                </button>
                {user ? (
                  <button
                    type="button"
                    onClick={() => setCustomizerOpen(true)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-muted-blue/20 py-1.5 font-ui-label text-[11px] text-muted-blue hover:border-gold/45 hover:text-gold"
                  >
                    <Eraser className="h-3.5 w-3.5 text-gold" />
                    <span>Clear Whole Plot</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTreeListModalOpen(true)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-muted-blue/20 py-1.5 font-ui-label text-[11px] text-cream/85 hover:border-gold/45 hover:text-gold"
                  >
                    <Trees className="h-3.5 w-3.5 text-gold" />
                    <span>Memory Tree list view</span>
                  </button>
                )}
              </div>
            </>
          )}
        </aside>
      )}

      {/* Phase 5A Refined Time Travel Bar */}
      <TimeTravelBar />

      {/* Accessible 3D Camera Exploration Controls (hidden during Walk Mode & mobile modals) */}
      {showCityChrome && !risingBuilding && !selectedMemoryId && (
        <div
          role="toolbar"
          aria-label="3D camera exploration controls"
          className={`diary-card pointer-events-auto fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-3 z-20 max-w-[calc(100vw-1.5rem)] flex-wrap items-center justify-end gap-0.5 rounded-2xl px-1.5 py-0.5 shadow-xl sm:rounded-full md:bottom-4 lg:bottom-12 md:right-4 ${
            timeTravelLayerOn || activeDistrictId ? 'hidden md:flex' : 'flex'
          }`}
        >
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('city-camera-adjust', {
                  detail: { type: 'reset', nonce: Date.now() },
                })
              )
            }
            title="Reset north & isometric overview (R)"
            aria-label="Compass — click to reset view north"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-cream/85 transition hover:bg-gold/15 md:h-9 md:w-9"
          >
            <CompassNeedle />
          </button>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('city-camera-adjust', {
                  detail: { type: 'rotate', deltaAzimuth: Math.PI / 6, nonce: Date.now() },
                })
              )
            }
            title="Rotate left (Q)"
            aria-label="Rotate city view left"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-cream/85 transition hover:bg-gold/15 hover:text-gold md:h-9 md:w-9"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('city-camera-adjust', {
                  detail: { type: 'rotate', deltaAzimuth: -Math.PI / 6, nonce: Date.now() },
                })
              )
            }
            title="Rotate right (E)"
            aria-label="Rotate city view right"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-cream/85 transition hover:bg-gold/15 hover:text-gold md:h-9 md:w-9"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('city-camera-adjust', {
                  detail: { type: 'tilt', nonce: Date.now() },
                })
              )
            }
            title="Toggle street-level / aerial angle"
            aria-label="Toggle camera angle"
            className="inline-flex h-10 items-center gap-1 rounded-full px-2 font-ui-label text-[11px] text-cream/85 transition hover:bg-gold/15 hover:text-gold md:h-9"
          >
            <Compass className="h-3.5 w-3.5 text-gold" />
            <span className="hidden lg:inline">Angle</span>
          </button>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('city-camera-adjust', {
                  detail: { type: 'zoom', factor: 1.25, nonce: Date.now() },
                })
              )
            }
            title="Zoom in (+)"
            aria-label="Zoom in"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-cream/85 transition hover:bg-gold/15 hover:text-gold md:h-9 md:w-9"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('city-camera-adjust', {
                  detail: { type: 'zoom', factor: 0.8, nonce: Date.now() },
                })
              )
            }
            title="Zoom out (-)"
            aria-label="Zoom out"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-cream/85 transition hover:bg-gold/15 hover:text-gold md:h-9 md:w-9"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleLightSwitchMode}
            aria-pressed={lightSwitchMode}
            title="Click houses, stores, stations, or lanterns on the map to switch lights On/Off"
            aria-label={lightSwitchMode ? 'Exit light switch mode' : 'Enter light switch mode'}
            className={`inline-flex h-10 items-center gap-1 rounded-full px-2.5 font-ui-label text-[11px] transition md:h-9 ${
              lightSwitchMode
                ? 'bg-gold/25 text-gold shadow-[0_0_14px_rgba(214,181,116,0.24)]'
                : 'text-cream/85 hover:bg-gold/15 hover:text-gold'
            }`}
          >
            <Lightbulb className={`h-3.5 w-3.5 ${lightSwitchMode ? 'text-gold' : ''}`} />
            <span className="hidden sm:inline">{lightSwitchMode ? 'Switch' : 'Lights'}</span>
          </button>

          {lightSwitchMode && (
            <>
              <button
                type="button"
                onClick={() => setAllElementLights(true)}
                className="h-9 rounded-full px-2 font-ui-label text-[11px] text-gold hover:bg-gold/15"
                title="Turn all lights on"
              >
                All On
              </button>
              <button
                type="button"
                onClick={() => setAllElementLights(false)}
                className="h-9 rounded-full px-2 font-ui-label text-[11px] text-muted-blue hover:bg-gold/15 hover:text-cream"
                title="Turn all lights off"
              >
                All Off
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('city-camera-adjust', {
                  detail: { type: 'reset', nonce: Date.now() },
                })
              )
            }
            title="Reset isometric view (R)"
            className="h-9 rounded-full px-2 font-ui-label text-[11px] text-muted-blue transition hover:bg-gold/15 hover:text-cream"
          >
            Reset
          </button>
        </div>
      )}

      {/* Quiet bottom-right legal & stewardship footer links on Explore view */}
      {showCityChrome && !risingBuilding && !selectedMemoryId && !timeTravelLayerOn && !activeDistrictId && (
        <div className="pointer-events-auto fixed bottom-2 right-4 z-15 hidden lg:block">
          <div className="diary-card rounded-full px-3 py-0.5 opacity-85 transition hover:opacity-100">
            <SiteFooter compact />
          </div>
        </div>
      )}
    </>
  );
};

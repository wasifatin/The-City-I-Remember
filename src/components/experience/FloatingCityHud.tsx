import React, { useState } from 'react';
import {
  BookOpen,
  CalendarHeart,
  Compass,
  Eraser,
  Hand,
  Lightbulb,
  List,
  LogOut,
  Moon,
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
import { MusicPlayerControl } from '@/components/experience/MusicPlayerControl';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { CitySearchBar } from '@/components/explore/CitySearchBar';
import {
  LayersControl,
  TimeTravelBar,
  WeatherAtmospherePill,
} from '@/components/explore/LayersAndTimeTravel';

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
    risingBuilding,
    selectedMemoryId,
    setTreeListModalOpen,
    recapSeasonActive,
    festivalLightsActive,
    themeMode,
    toggleThemeMode,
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

  const isLight = themeMode === 'light';

  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  if (!enteredCity || createWizardOpen || route === '/admin' || route === '/recap') {
    return null;
  }

  return (
    <>
      {/* Quiet Top Floating Navigation + Search */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-25 flex flex-col gap-2.5 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left Wordmark + Artistic Weather Label */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                navigate('/');
                flyToOverview();
              }}
              className="diary-card pointer-events-auto rounded-full px-4 py-2 text-left transition hover:border-gold/45"
            >
              <span className="font-serif-editorial text-lg tracking-wide text-cream">
                The City I Remember
              </span>
            </button>

            <WeatherAtmospherePill />
          </div>

          {/* Right Quiet Nav Actions */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {route === '/' && (
              <button
                type="button"
                onClick={() => setDiscoverOpen(!discoverOpen)}
                className={`diary-card inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-2 font-ui-label text-xs transition ${
                  discoverOpen ? 'border-gold/60 text-gold' : 'text-cream/85 hover:border-gold/45'
                }`}
              >
                <Compass className="h-3.5 w-3.5 text-gold" />
                <span className="hidden md:inline">Discover</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate(route === '/archive' ? '/' : '/archive')}
              className={`diary-card inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-2 font-ui-label text-xs transition ${
                route === '/archive'
                  ? 'border-gold/60 text-gold'
                  : 'text-cream/85 hover:border-gold/45'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 text-gold" />
              <span className="hidden sm:inline">Archive</span>
            </button>

            <button
              type="button"
              onClick={openCreateWizard}
              className="diary-panel inline-flex min-h-11 items-center gap-1.5 rounded-full border border-gold/60 bg-gold/18 px-4 py-2 font-ui-label text-xs font-medium text-cream shadow-[0_0_24px_rgba(214,181,116,0.18)] transition hover:border-gold hover:bg-gold/28"
            >
              <Plus className="h-3.5 w-3.5 text-gold" />
              <span>Create Memory</span>
            </button>

            <button
              type="button"
              onClick={() => navigate(route === '/my-memories' ? '/' : '/my-memories')}
              className={`diary-card relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-ui-label text-xs transition ${
                route === '/my-memories'
                  ? 'border-gold/60 text-gold'
                  : 'text-cream/85 hover:border-gold/45'
              }`}
            >
              <span>My Memories</span>
              {unreadNotificationCount > 0 && (
                <span
                  aria-label={`${unreadNotificationCount} unread notifications`}
                  className="h-2 w-2 rounded-full bg-gold"
                />
              )}
            </button>

            {route === '/' && (
              <button
                type="button"
                onClick={() => setPlotsModalOpen(true)}
                title="Create new mindmap plots and connect them with arched bridges"
                className="diary-card inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-2 font-ui-label text-xs text-cream/85 transition hover:border-gold/45 hover:text-gold"
              >
                <Waypoints className="h-3.5 w-3.5 text-gold" />
                <span className="hidden lg:inline">Plots &amp; Bridges</span>
              </button>
            )}

            {route === '/' && user && (
              <button
                type="button"
                onClick={() => setCustomizerOpen(!customizerOpen)}
                aria-pressed={customizerOpen}
                title="Add trees, lanterns, animals & landmarks, drag items anywhere, or clear plot"
                className={`diary-card inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-2 font-ui-label text-xs transition ${
                  customizerOpen || customizeMode
                    ? 'border-gold/65 bg-gold/18 text-gold'
                    : 'text-cream/85 hover:border-gold/45 hover:text-gold'
                }`}
              >
                <Sliders className="h-3.5 w-3.5 text-gold" />
                <span className="hidden lg:inline">
                  {customizeMode ? 'Customizing' : 'Customize'}
                </span>
              </button>
            )}

            {route === '/' && <LayersControl />}

            <button
              type="button"
              onClick={() => navigate(route === '/about' ? '/' : '/about')}
              className={`diary-card inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-2 font-ui-label text-xs transition ${
                route === '/about'
                  ? 'border-gold/60 text-gold'
                  : 'text-cream/85 hover:border-gold/45'
              }`}
            >
              <span>About</span>
            </button>

            {recapSeasonActive && (
              <button
                type="button"
                onClick={() => navigate('/recap')}
                className={`diary-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-ui-label text-xs transition ${
                  festivalLightsActive
                    ? 'border-gold bg-gold/20 text-gold'
                    : 'text-cream/85 hover:border-gold/45'
                }`}
                title="Annual City Transformation"
              >
                <CalendarHeart className="h-3.5 w-3.5 text-gold" />
                <span className="hidden lg:inline">Dec 31 Recap</span>
              </button>
            )}

            {user?.isAdmin && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="diary-card inline-flex items-center gap-1.5 rounded-full px-3 py-2 font-ui-label text-xs text-lavender hover:border-lavender/50"
                title="Caretaker Moderation Studio"
              >
                <Shield className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Admin</span>
              </button>
            )}

            {/* Account Menu */}
            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((v) => !v)}
                  aria-expanded={accountMenuOpen}
                  className="diary-card inline-flex items-center gap-1.5 rounded-full px-3 py-2 font-ui-label text-xs text-cream/90 transition hover:border-gold/45"
                >
                  <User className="h-3.5 w-3.5 text-gold" />
                  <span className="hidden xl:inline max-w-[96px] truncate">{user.username}</span>
                </button>

                {accountMenuOpen && (
                  <div className="diary-panel absolute right-0 top-11 z-35 w-56 rounded-xl p-2.5 shadow-2xl">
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
                        setAccountMenuOpen(false);
                        await signOut();
                      }}
                      className="mt-0.5 flex w-full items-center gap-2 rounded-lg px-2 py-2 font-ui-label text-xs text-muted-blue transition hover:bg-midnight/50 hover:text-cream"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="diary-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-ui-label text-xs text-muted-blue transition hover:border-gold/45 hover:text-cream"
              >
                <User className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign in</span>
              </button>
            )}

            {route === '/' && (
              <button
                type="button"
                onClick={() => setListViewOpen(!listViewOpen)}
                aria-pressed={listViewOpen}
                aria-label="Toggle accessible List View"
                title="Accessible list directory"
                className={`diary-card inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-2 font-ui-label text-xs transition ${
                  listViewOpen ? 'border-gold/60 text-gold' : 'text-cream/85 hover:border-gold/45'
                }`}
              >
                <List className="h-3.5 w-3.5 text-gold" />
                <span className="hidden md:inline">List View</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleThemeMode}
              aria-pressed={isLight}
              aria-label={isLight ? 'Switch to Dark night mode' : 'Switch to Light daylight mode'}
              title={isLight ? 'Switch to Dark night mode' : 'Switch to Light daylight mode'}
              className="diary-card inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-2 font-ui-label text-xs text-cream/90 transition hover:border-gold/45 hover:text-cream"
            >
              {isLight ? (
                <Sun className="h-3.5 w-3.5 text-gold" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-gold" />
              )}
              <span className="hidden lg:inline">{isLight ? 'Light' : 'Night'}</span>
            </button>

            <MusicPlayerControl compact />
          </div>
        </div>

        {/* Center Slim Floating Search Bar (Explore view only) */}
        <CitySearchBar />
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

      {/* Floating District / Mindmap Navigation Map (Explore view only) */}
      {route === '/' && (
        <aside
          aria-label={user ? 'Mindmap plots navigation' : 'Districts quick navigation'}
          className="diary-card fixed bottom-5 left-4 z-20 hidden w-60 rounded-2xl p-3.5 md:block"
        >
          <div className="flex items-center justify-between">
            <span className="font-ui-label text-[10px] tracking-[0.16em] uppercase text-gold">
              {user ? 'Your Mindmap' : 'City Districts'}
            </span>
            <button
              type="button"
              onClick={flyToOverview}
              className="font-ui-label text-[10px] text-muted-blue hover:text-cream"
            >
              {user ? starterPlot.name : 'Memory Plaza'}
            </button>
          </div>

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
            {user && (
              <>
                <button
                  type="button"
                  onClick={() => setCustomizerOpen(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-gold/40 bg-gold/15 py-1.5 font-ui-label text-[11px] text-cream transition hover:border-gold hover:bg-gold/25"
                >
                  <Sliders className="h-3.5 w-3.5 text-gold" />
                  <span>Add &amp; Drag Elements</span>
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
              </>
            )}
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
        </aside>
      )}

      {/* Phase 5A Refined Time Travel Bar */}
      <TimeTravelBar />

      {/* Accessible 3D Camera Exploration Controls (desktop & touch) */}
      {route === '/' && !listViewOpen && !risingBuilding && !selectedMemoryId && (
        <div
          role="toolbar"
          aria-label="3D camera exploration controls"
          className="diary-card pointer-events-auto fixed bottom-16 right-4 z-20 flex items-center gap-1 rounded-full px-2.5 py-1 shadow-xl"
        >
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
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-cream/85 transition hover:bg-gold/15 hover:text-gold"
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
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-cream/85 transition hover:bg-gold/15 hover:text-gold"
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
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 font-ui-label text-[11px] text-cream/85 transition hover:bg-gold/15 hover:text-gold"
          >
            <Compass className="h-3.5 w-3.5 text-gold" />
            <span className="hidden sm:inline">Angle</span>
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
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-cream/85 transition hover:bg-gold/15 hover:text-gold"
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
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-cream/85 transition hover:bg-gold/15 hover:text-gold"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleLightSwitchMode}
            aria-pressed={lightSwitchMode}
            title="Click houses, stores, stations, or lanterns on the map to switch lights On/Off"
            aria-label={lightSwitchMode ? 'Exit light switch mode' : 'Enter light switch mode'}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-ui-label text-[11px] transition ${
              lightSwitchMode
                ? 'bg-gold/25 text-gold shadow-[0_0_14px_rgba(214,181,116,0.24)]'
                : 'text-cream/85 hover:bg-gold/15 hover:text-gold'
            }`}
          >
            <Lightbulb className={`h-3.5 w-3.5 ${lightSwitchMode ? 'text-gold' : ''}`} />
            <span className="hidden sm:inline">{lightSwitchMode ? 'Lights: Switch' : 'Lights'}</span>
          </button>

          {lightSwitchMode && (
            <>
              <button
                type="button"
                onClick={() => setAllElementLights(true)}
                className="min-h-11 rounded-full px-2 font-ui-label text-[11px] text-gold hover:bg-gold/15"
                title="Turn all lights on"
              >
                All On
              </button>
              <button
                type="button"
                onClick={() => setAllElementLights(false)}
                className="min-h-11 rounded-full px-2 font-ui-label text-[11px] text-muted-blue hover:bg-gold/15 hover:text-cream"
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
            className="min-h-11 rounded-full px-2.5 font-ui-label text-[11px] text-muted-blue transition hover:bg-gold/15 hover:text-cream"
          >
            Reset
          </button>
        </div>
      )}

      {/* Quiet bottom-right legal & stewardship footer links on Explore view */}
      {route === '/' && !listViewOpen && !risingBuilding && !selectedMemoryId && (
        <div className="pointer-events-auto fixed bottom-3 right-4 z-15 hidden lg:block">
          <div className="diary-card rounded-full px-3.5 py-1 opacity-85 transition hover:opacity-100">
            <SiteFooter compact />
          </div>
        </div>
      )}
    </>
  );
};

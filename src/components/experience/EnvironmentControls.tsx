import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Box,
  Compass,
  Footprints,
  Lightbulb,
  MapPin,
  Settings2,
  Sparkles,
  X,
} from 'lucide-react';
import { useCity } from '@/context/CityContext';
import { qualityTier, useQualityTier } from '@/lib/qualityTier';
import { walkMode, useWalkMode } from '@/lib/walkMode';
import { futureFx, useFutureFx } from '@/lib/futureFx';

type ActivePanel = 'view' | null;

/**
 * Compact right-edge floating controls for 3D view options and Harbor Overview location indicator.
 * HDR lighting is locked to Harbor Overview so the scene maintains a cohesive coastal atmosphere.
 */
export const EnvironmentControls: React.FC = () => {
  const {
    route,
    enteredCity,
    createWizardOpen,
    listViewOpen,
    selectedMemoryId,
    activeDistrictId,
    districts,
    lightSwitchMode,
    toggleLightSwitchMode,
    setAllElementLights,
    flyToOverview,
    cameraFlyRequest,
    user,
  } = useCity();

  const { tier } = useQualityTier();
  const { active: walking } = useWalkMode();
  const { neon } = useFutureFx();
  const [openPanel, setOpenPanel] = useState<ActivePanel>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Close popover on outside click / Escape
  useEffect(() => {
    if (!openPanel) return undefined;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpenPanel(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPanel(null);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openPanel]);

  if (route !== '/' || !enteredCity || createWizardOpen || listViewOpen || selectedMemoryId || walking) {
    return null;
  }

  const activeDistrict = activeDistrictId
    ? districts.find((d) => d.id === activeDistrictId) ?? null
    : null;
  const locationLabel = activeDistrict?.name ?? (user ? 'Your Map' : 'Harbor Overview');

  void cameraFlyRequest;

  return (
    <div
      ref={rootRef}
      aria-label="Harbor Overview and 3D view controls"
      className="pointer-events-none fixed right-3 top-1/2 z-25 flex -translate-y-1/2 flex-col items-end gap-2 sm:right-4"
    >
      {/* Current location badge (desktop & tablet) */}
      <button
        type="button"
        onClick={flyToOverview}
        title="Return to full Harbor Overview"
        className={`diary-card pointer-events-auto hidden items-center gap-1.5 rounded-full px-3 py-1.5 font-ui-label text-[11px] text-cream/90 transition hover:border-gold/45 md:inline-flex ${
          openPanel ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <MapPin className="h-3 w-3 text-gold" />
        <span className="max-w-[128px] truncate">{locationLabel}</span>
      </button>

      {/* Compact icon pill button */}
      <div className="pointer-events-auto flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => setOpenPanel((p) => (p === 'view' ? null : 'view'))}
          aria-expanded={openPanel === 'view'}
          aria-label="3D view and map settings"
          title="3D View Settings"
          className={`diary-card flex h-11 w-11 items-center justify-center rounded-full transition ${
            openPanel === 'view' ? 'border-gold/65 text-gold' : 'text-cream/85 hover:border-gold/45 hover:text-gold'
          }`}
        >
          <Settings2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* 3D View Settings Popover (portaled so it never clips or traps behind sidebars) */}
      {openPanel === 'view' &&
        typeof document !== 'undefined' &&
        createPortal(
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="3D view settings"
          className="diary-panel diary-scroll pointer-events-auto fixed inset-x-3 bottom-4 z-50 max-h-[calc(100vh-140px)] overflow-y-auto rounded-2xl p-4 shadow-2xl sm:inset-x-auto sm:bottom-auto sm:right-18 sm:top-1/2 sm:w-64 sm:-translate-y-1/2"
        >
          <div className="flex items-center justify-between border-b border-gold/15 pb-2.5">
            <span className="font-ui-label text-xs font-medium text-cream">3D View &amp; Quality</span>
            <button
              type="button"
              onClick={() => setOpenPanel(null)}
              aria-label="Close view settings"
              className="rounded-full p-1 text-muted-blue hover:text-cream"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() => qualityTier.toggle()}
              className="flex w-full items-center justify-between rounded-xl border border-gold/15 px-3 py-2 text-xs text-cream transition hover:border-gold/45"
            >
              <span className="flex items-center gap-2">
                <Box className="h-3.5 w-3.5 text-gold" />
                Graphics Tier
              </span>
              <span className="font-ui-label text-[11px] capitalize text-gold">{tier}</span>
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
              className="flex w-full items-center justify-between rounded-xl border border-gold/15 px-3 py-2 text-xs text-cream transition hover:border-gold/45"
            >
              <span className="flex items-center gap-2">
                <Compass className="h-3.5 w-3.5 text-gold" />
                Vista / Aerial Angle
              </span>
              <span className="font-ui-label text-[11px] text-muted-blue">Cycle</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpenPanel(null);
                walkMode.toggle();
              }}
              className="flex w-full items-center justify-between rounded-xl border border-gold/15 px-3 py-2 text-xs text-cream transition hover:border-gold/45"
            >
              <span className="flex items-center gap-2">
                <Footprints className="h-3.5 w-3.5 text-gold" />
                Third-Person Walk
              </span>
              <span className="font-ui-label text-[11px] text-gold">{walking ? 'Exit' : 'Enter'}</span>
            </button>

            <button
              type="button"
              onClick={() => futureFx.setNeon(!neon)}
              className="flex w-full items-center justify-between rounded-xl border border-gold/15 px-3 py-2 text-xs text-cream transition hover:border-gold/45"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-gold" />
                Neon Highlights
              </span>
              <span className="font-ui-label text-[11px] text-gold">{neon ? 'On' : 'Off'}</span>
            </button>

            <div className="rounded-xl border border-gold/15 px-3 py-2">
              <div className="flex items-center justify-between text-xs text-cream">
                <span className="flex items-center gap-2">
                  <Lightbulb className="h-3.5 w-3.5 text-gold" />
                  Street &amp; Window Lights
                </span>
                <button
                  type="button"
                  onClick={toggleLightSwitchMode}
                  className="font-ui-label text-[11px] text-gold hover:underline"
                >
                  {lightSwitchMode ? 'Done' : 'Switch'}
                </button>
              </div>
              <div className="mt-2 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setAllElementLights(true)}
                  className="flex-1 rounded-lg border border-gold/25 py-1 font-ui-label text-[10px] text-gold hover:bg-gold/15"
                >
                  All On
                </button>
                <button
                  type="button"
                  onClick={() => setAllElementLights(false)}
                  className="flex-1 rounded-lg border border-muted-blue/25 py-1 font-ui-label text-[10px] text-muted-blue hover:text-cream"
                >
                  All Off
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

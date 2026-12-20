import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Camera, Footprints, MessageCircle, Pause, Play, Sparkles, Star } from 'lucide-react';
import { walkMode, useWalkMode } from '@/lib/walkMode';
import { qualityTier, useQualityTier } from '@/lib/qualityTier';
import { useCity } from '@/context/CityContext';
import { futureFx, pickMemoryOfTheDay, publicMemoryBuildings, useFutureFx } from '@/lib/futureFx';

const TOUR_INTERVAL_MS = 9000;

const btn =
  'fx-pill pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2';

/**
 * Left-edge floating tools: Neon FX, Memory of the Day, guided City Tour and Photo Mode.
 * Only shown on the Explore view (the 3D city).
 */
export const FuturisticControls: React.FC = () => {
  const { route, user, buildings, selectBuildingByMemoryId, createWizardOpen, listViewOpen } = useCity();
  const { neon, tour, guide, lastPet } = useFutureFx();
  const { active: walking } = useWalkMode();
  const { tier, notice: qualityNotice } = useQualityTier();
  const realistic = tier === 'realistic';
  const [flash, setFlash] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const tourIndexRef = useRef(0);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    if (lastPet) showToast(lastPet.text);
  }, [lastPet, showToast]);

  useEffect(() => {
    if (qualityNotice) showToast(qualityNotice.text);
  }, [qualityNotice, showToast]);

  /* Guided City Tour: visits public memories one by one. */
  useEffect(() => {
    if (!tour) return undefined;
    if (route !== '/' || createWizardOpen || listViewOpen) {
      futureFx.setTour(false);
      return undefined;
    }
    const stops = publicMemoryBuildings(buildings);
    if (stops.length === 0) {
      futureFx.setTour(false);
      return undefined;
    }
    const visit = () => {
      const stop = stops[tourIndexRef.current % stops.length];
      tourIndexRef.current += 1;
      selectBuildingByMemoryId(stop.memoryId, { syncUrl: false });
    };
    visit();
    const timer = window.setInterval(visit, TOUR_INTERVAL_MS);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') futureFx.setTour(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [tour, route, createWizardOpen, listViewOpen, buildings, selectBuildingByMemoryId]);

  const memoryOfTheDay = useCallback(() => {
    const pick = pickMemoryOfTheDay(buildings);
    if (!pick) {
      showToast(
        user
          ? 'Your city is still blank — build your first memory to illuminate it.'
          : 'No public memories yet.'
      );
      return;
    }
    futureFx.setTour(false);
    selectBuildingByMemoryId(pick.memoryId);
    showToast('Memory of the Day');
  }, [buildings, selectBuildingByMemoryId, showToast]);

  const takePhoto = useCallback(() => {
    const source = document.querySelector<HTMLCanvasElement>('canvas');
    if (!source) {
      showToast('The city is still loading.');
      return;
    }
    try {
      const out = document.createElement('canvas');
      out.width = source.width;
      out.height = source.height;
      const ctx = out.getContext('2d');
      if (!ctx) throw new Error('no 2d context');
      ctx.drawImage(source, 0, 0);
      const pad = Math.round(out.height * 0.035);
      const grad = ctx.createLinearGradient(0, out.height - pad * 4, 0, out.height);
      grad.addColorStop(0, 'rgba(8,12,18,0)');
      grad.addColorStop(1, 'rgba(8,12,18,0.72)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, out.height - pad * 4, out.width, pad * 4);
      ctx.fillStyle = '#F1E7D0';
      ctx.font = `600 ${Math.round(pad * 1.1)}px "Cormorant Garamond", Georgia, serif`;
      ctx.textBaseline = 'bottom';
      ctx.fillText('The City I Remember', pad, out.height - pad * 0.9);
      ctx.fillStyle = '#D6B574';
      ctx.font = `${Math.round(pad * 0.55)}px "DM Sans", system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(new Date().toLocaleDateString(undefined, { dateStyle: 'long' }), out.width - pad, out.height - pad * 0.95);
      out.toBlob((blob) => {
        if (!blob) {
          showToast('Could not save the photo.');
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `the-city-i-remember-${new Date().toISOString().slice(0, 10)}.png`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 2000);
        showToast('Photo saved.');
      }, 'image/png');
      setFlash(true);
      window.setTimeout(() => setFlash(false), 220);
    } catch {
      showToast('Could not save the photo.');
    }
  }, [showToast]);

  if (route !== '/' || listViewOpen) return null;

  return (
    <>
      <div
        role="toolbar"
        aria-label="City tools"
        className="pointer-events-none fixed left-3 top-1/2 z-[28] flex -translate-y-1/2 flex-col gap-1.5 md:left-40 md:top-[8.2rem] md:translate-y-0 md:flex-row md:gap-2"
      >
        <button
          type="button"
          className={btn}
          aria-pressed={neon}
          aria-label={neon ? 'Turn neon effects off' : 'Turn neon effects on'}
          title={neon ? 'Neon effects: on' : 'Neon effects: off'}
          data-active={neon}
          onClick={() => futureFx.setNeon(!neon)}
        >
          <Sparkles size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={btn}
          aria-pressed={realistic}
          aria-label={realistic ? 'Switch to standard graphics' : 'Switch to realistic graphics'}
          title={realistic ? 'Realistic mode: on' : 'Realistic mode: off'}
          data-active={realistic}
          onClick={() => qualityTier.toggle()}
        >
          <Box size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={btn}
          aria-label="Open the Memory of the Day"
          title="Memory of the Day"
          onClick={memoryOfTheDay}
        >
          <Star size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={btn}
          aria-pressed={walking}
          aria-label={walking ? 'Leave walk mode' : 'Walk the city in third person'}
          title={walking ? 'Leave walk mode (Esc)' : 'Walk mode (third person)'}
          data-active={walking}
          onClick={() => {
            futureFx.setTour(false);
            walkMode.toggle();
          }}
        >
          <Footprints size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={btn}
          aria-pressed={tour}
          aria-label={tour ? 'Stop the city tour' : 'Start the guided city tour'}
          title={tour ? 'Stop tour (Esc)' : 'Guided city tour'}
          data-active={tour}
          onClick={() => futureFx.setTour(!tour)}
        >
          {tour ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
        </button>
        <button
          type="button"
          className={btn}
          aria-pressed={guide}
          aria-label={guide ? 'Close the guide' : 'Ask Aria, the city guide'}
          title="Ask Aria"
          data-active={guide}
          onClick={() => futureFx.setGuide(!guide)}
        >
          <MessageCircle size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={btn}
          aria-label="Save a photo of the city"
          title="Photo mode"
          onClick={takePhoto}
        >
          <Camera size={18} aria-hidden="true" />
        </button>
      </div>
      <div aria-live="polite" className="pointer-events-none fixed left-20 top-1/2 z-20 -translate-y-1/2">
        {toast && <span className="fx-pill whitespace-nowrap rounded-full px-3 py-1.5 font-ui-label text-xs">{toast}</span>}
      </div>
      {flash && <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 bg-white/70" />}
    </>
  );
};

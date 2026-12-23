import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarClock, CloudSun, Layers, Pause, Play, Sparkles, X } from 'lucide-react';
import { useCity } from '@/context/CityContext';
import { usePopoverAnchor } from '@/hooks/usePopoverAnchor';
import { useWalkMode } from '@/lib/walkMode';
import {
  setGlobalReduceMotion,
  useReducedMotionPreference,
} from '@/hooks/useReducedMotionPreference';

interface LayersControlProps {
  compact?: boolean;
}

export const LayersControl: React.FC<LayersControlProps> = ({ compact = false }) => {
  const {
    constellationLayerOn,
    setConstellationLayerOn,
    wholeConstellationOn,
    setWholeConstellationOn,
    timeTravelLayerOn,
    setTimeTravelLayerOn,
    weatherLayerOn,
    setWeatherLayerOn,
    calmMode,
    setCalmMode,
  } = useCity();

  const reducedMotion = useReducedMotionPreference();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const close = useCallback(() => setOpen(false), []);
  const coords = usePopoverAnchor(open, triggerRef, popoverRef, close, {
    preferredWidth: 272,
    align: 'right',
    gap: 8,
  });

  return (
    <div ref={triggerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Layers"
        title="City Layers"
        className={`diary-card inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-ui-label text-xs transition ${
          compact ? 'w-10 px-0 2xl:w-auto 2xl:px-3' : 'px-3.5 py-2'
        } ${
          open || timeTravelLayerOn || wholeConstellationOn
            ? 'border-gold/60 text-gold'
            : 'text-cream/85 hover:border-gold/45'
        }`}
      >
        <Layers className="h-3.5 w-3.5 shrink-0 text-gold" />
        <span className={compact ? 'hidden 2xl:inline' : 'hidden sm:inline'}>Layers</span>
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="City layers"
            style={{
              top: coords.top,
              right: coords.right,
              ...(coords.left !== undefined ? { left: coords.left } : {}),
              maxHeight: coords.maxHeight,
            }}
            className="diary-panel paper-grain diary-scroll fixed z-50 w-auto overflow-y-auto rounded-2xl p-4 shadow-2xl space-y-3 sm:w-68"
          >
            <div className="flex items-center justify-between border-b border-gold/15 pb-2">
              <span className="font-ui-label text-xs text-gold">City Layers</span>
              <button
                type="button"
                onClick={close}
                aria-label="Close layers menu"
                className="text-muted-blue hover:text-cream"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-cream">
              <span className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-gold" />
                Story Constellation
              </span>
              <input
                type="checkbox"
                checked={constellationLayerOn}
                onChange={(e) => setConstellationLayerOn(e.target.checked)}
                className="accent-gold"
              />
            </label>

            {constellationLayerOn && (
              <label className="flex cursor-pointer items-center justify-between gap-2 pl-5 text-[11px] text-muted-blue">
                <span>Show the whole constellation</span>
                <input
                  type="checkbox"
                  checked={wholeConstellationOn}
                  onChange={(e) => setWholeConstellationOn(e.target.checked)}
                  className="accent-gold"
                />
              </label>
            )}

            <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-cream">
              <span className="flex items-center gap-2">
                <CalendarClock className="h-3.5 w-3.5 text-gold" />
                Time Travel Mode
              </span>
              <input
                type="checkbox"
                checked={timeTravelLayerOn}
                onChange={(e) => setTimeTravelLayerOn(e.target.checked)}
                className="accent-gold"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-cream">
              <span className="flex items-center gap-2">
                <CloudSun className="h-3.5 w-3.5 text-gold" />
                Memory Weather
              </span>
              <input
                type="checkbox"
                checked={weatherLayerOn}
                onChange={(e) => setWeatherLayerOn(e.target.checked)}
                className="accent-gold"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-2 border-t border-gold/15 pt-2.5 text-xs text-muted-blue">
              <span>Calm mode (reduced effects)</span>
              <input
                type="checkbox"
                checked={calmMode}
                onChange={(e) => setCalmMode(e.target.checked)}
                className="accent-gold"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-muted-blue">
              <span>Reduce motion</span>
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => setGlobalReduceMotion(e.target.checked)}
                className="accent-gold"
              />
            </label>
          </div>,
          document.body
        )}
    </div>
  );
};

interface WeatherAtmospherePillProps {
  align?: 'left' | 'right';
}

export const WeatherAtmospherePill: React.FC<WeatherAtmospherePillProps> = ({
  align = 'right',
}) => {
  const { route, enteredCity, createWizardOpen, listViewOpen, weatherLayerOn, computedWeather } = useCity();
  const [expanded, setExpanded] = useState(false);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const close = useCallback(() => setExpanded(false), []);
  const coords = usePopoverAnchor(expanded, triggerRef, popoverRef, close, {
    preferredWidth: 288,
    align,
    gap: 8,
  });

  if (route !== '/' || !enteredCity || createWizardOpen || listViewOpen || !weatherLayerOn) {
    return null;
  }

  return (
    <div ref={triggerRef} className="pointer-events-auto relative">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="diary-card inline-flex h-10 max-w-[300px] items-center gap-2 rounded-full px-3.5 text-xs text-cream/90 transition hover:border-gold/45"
      >
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: computedWeather.preset.accentSwatch }}
        />
        <span className="truncate font-serif-editorial text-sm italic">
          {computedWeather.preset.poeticLine}
        </span>
      </button>

      {expanded &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Today's atmosphere"
            style={{
              top: coords.top,
              right: coords.right,
              ...(coords.left !== undefined ? { left: coords.left } : {}),
              maxHeight: coords.maxHeight,
            }}
            className="diary-panel paper-grain diary-scroll fixed z-50 w-auto overflow-y-auto rounded-2xl p-4 shadow-2xl space-y-3 sm:w-72"
          >
            <div className="flex items-center justify-between">
              <span className="font-ui-label text-xs text-gold">Today&apos;s atmosphere</span>
              <button
                type="button"
                onClick={close}
                className="text-muted-blue hover:text-cream"
                aria-label="Close atmosphere details"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-2">
              {computedWeather.topProportions.map((item) => (
                <div key={item.category} className="space-y-1">
                  <div className="flex justify-between text-[11px] text-cream/85">
                    <span>{item.label}</span>
                    <span className="text-muted-blue">{item.share}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-midnight">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${item.share}%`, backgroundColor: item.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="border-t border-gold/15 pt-2.5 text-[11px] leading-relaxed text-muted-blue">
              An artistic reflection of the stories shared here. Not a measurement of anyone.
            </p>
          </div>,
          document.body
        )}
    </div>
  );
};

export const TimeTravelBar: React.FC = () => {
  const {
    route,
    enteredCity,
    createWizardOpen,
    listViewOpen,
    timeTravelLayerOn,
    setTimeTravelLayerOn,
    dataYearBounds,
    timeTravelRange,
    setTimeTravelRange,
    timeTravelPlaying,
    setTimeTravelPlaying,
    buildings,
    matchedMemoryIds,
  } = useCity();
  const { active: walkActive } = useWalkMode();

  const [minBound, maxBound] = dataYearBounds;
  const rangeRef = useRef(timeTravelRange);
  rangeRef.current = timeTravelRange;

  // Time-lapse play loop using latest range ref so interval runs smoothly without constant teardown
  useEffect(() => {
    if (!timeTravelPlaying || !timeTravelLayerOn || maxBound <= minBound) return undefined;
    const timer = window.setInterval(() => {
      const [start, end] = rangeRef.current;
      const nextEnd = end >= maxBound ? start : end + 1;
      setTimeTravelRange([start, Math.min(maxBound, Math.max(start, nextEnd))]);
    }, 650);
    return () => window.clearInterval(timer);
  }, [timeTravelPlaying, timeTravelLayerOn, minBound, maxBound, setTimeTravelRange]);

  if (
    route !== '/' ||
    !enteredCity ||
    createWizardOpen ||
    listViewOpen ||
    walkActive ||
    !timeTravelLayerOn
  ) {
    return null;
  }

  const visibleCount = buildings.filter((b) => {
    if (b.eventYear < timeTravelRange[0] || b.eventYear > timeTravelRange[1]) return false;
    if (matchedMemoryIds && !matchedMemoryIds.has(b.memoryId)) return false;
    return true;
  }).length;

  const decades: number[] = [];
  for (let y = Math.ceil(minBound / 10) * 10; y <= maxBound; y += 10) {
    if (y > minBound && y < maxBound) {
      decades.push(y);
    }
  }

  const hasSpan = maxBound > minBound;

  return (
    <div className="pointer-events-auto fixed bottom-4 left-1/2 z-25 w-[min(94vw,512px)] -translate-x-1/2 md:bottom-[6.25rem]">
      <div className="diary-panel paper-grain rounded-2xl px-4 py-3 shadow-2xl sm:px-5 sm:py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="whitespace-nowrap font-serif-editorial text-xl text-cream sm:text-2xl">
              {timeTravelRange[0]} <span className="text-gold">–</span> {timeTravelRange[1]}
            </span>
            <span
              aria-live="polite"
              className="whitespace-nowrap rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 font-ui-label text-[11px] text-gold"
            >
              {visibleCount} {visibleCount === 1 ? 'memory' : 'memories'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={!hasSpan}
              onClick={() => setTimeTravelPlaying(!timeTravelPlaying)}
              aria-label={timeTravelPlaying ? 'Pause time-lapse' : 'Play time-lapse'}
              className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/15 px-3 py-1 font-ui-label text-xs text-cream hover:bg-gold/25 disabled:opacity-45"
            >
              {timeTravelPlaying ? (
                <>
                  <Pause className="h-3 w-3 text-gold" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 text-gold" />
                  <span>Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setTimeTravelPlaying(false);
                setTimeTravelLayerOn(false);
              }}
              aria-label="Hide Time Travel bar"
              className="rounded-full p-1 text-muted-blue hover:text-cream"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Custom Refined Thin Gold Timeline */}
        <div className="mt-2.5 space-y-1.5">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="range"
              min={minBound}
              max={hasSpan ? timeTravelRange[1] : maxBound + 1}
              disabled={!hasSpan}
              value={timeTravelRange[0]}
              onChange={(e) => {
                setTimeTravelPlaying(false);
                setTimeTravelRange([Number(e.target.value), timeTravelRange[1]]);
              }}
              aria-label="Time travel start year"
              className="city-slider"
            />
            <input
              type="range"
              min={hasSpan ? timeTravelRange[0] : minBound}
              max={hasSpan ? maxBound : maxBound + 1}
              disabled={!hasSpan}
              value={timeTravelRange[1]}
              onChange={(e) => {
                setTimeTravelPlaying(false);
                setTimeTravelRange([timeTravelRange[0], Number(e.target.value)]);
              }}
              aria-label="Time travel end year"
              className="city-slider"
            />
          </div>

          <div className="flex items-center justify-between font-ui-label text-[10px] text-muted-blue">
            <span>{minBound}</span>
            {decades.map((d) => (
              <span key={d}>{d}</span>
            ))}
            {maxBound !== minBound && <span>{maxBound}</span>}
          </div>
        </div>
      </div>
    </div>
  );
};

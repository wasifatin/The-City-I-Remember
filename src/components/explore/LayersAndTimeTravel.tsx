import React, { useEffect, useState } from 'react';
import { CalendarClock, CloudSun, Layers, Pause, Play, Sparkles, X } from 'lucide-react';
import { useCity } from '@/context/CityContext';
import {
  setGlobalReduceMotion,
  useReducedMotionPreference,
} from '@/hooks/useReducedMotionPreference';

export const LayersControl: React.FC = () => {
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

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`diary-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-ui-label text-xs transition ${
          open || timeTravelLayerOn || wholeConstellationOn
            ? 'border-gold/60 text-gold'
            : 'text-cream/85 hover:border-gold/45'
        }`}
      >
        <Layers className="h-3.5 w-3.5 text-gold" />
        <span className="hidden sm:inline">Layers</span>
      </button>

      {open && (
        <div className="diary-panel paper-grain absolute right-0 top-11 z-30 w-68 rounded-2xl p-4 shadow-2xl space-y-3">
          <div className="flex items-center justify-between border-b border-gold/15 pb-2">
            <span className="font-ui-label text-xs text-gold">City Layers</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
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
        </div>
      )}
    </div>
  );
};

export const WeatherAtmospherePill: React.FC = () => {
  const { route, enteredCity, createWizardOpen, weatherLayerOn, computedWeather } = useCity();
  const [expanded, setExpanded] = useState(false);

  if (route !== '/' || !enteredCity || createWizardOpen || !weatherLayerOn) return null;

  return (
    <div className="pointer-events-auto relative">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="diary-card inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs text-cream/90 transition hover:border-gold/45"
      >
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: computedWeather.preset.accentSwatch }}
        />
        <span className="font-serif-editorial text-sm italic">
          {computedWeather.preset.poeticLine}
        </span>
      </button>

      {expanded && (
        <div className="diary-panel paper-grain absolute left-0 top-10 z-30 w-72 rounded-2xl p-4 shadow-2xl space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-ui-label text-xs text-gold">Today&apos;s atmosphere</span>
            <button
              type="button"
              onClick={() => setExpanded(false)}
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
        </div>
      )}
    </div>
  );
};

export const TimeTravelBar: React.FC = () => {
  const {
    route,
    enteredCity,
    createWizardOpen,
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

  const [minBound, maxBound] = dataYearBounds;

  // Time-lapse play loop
  useEffect(() => {
    if (!timeTravelPlaying || !timeTravelLayerOn) return undefined;
    const timer = window.setInterval(() => {
      setTimeTravelRange([
        timeTravelRange[0],
        timeTravelRange[1] >= maxBound ? minBound : timeTravelRange[1] + 1,
      ]);
    }, 650);
    return () => window.clearInterval(timer);
  }, [timeTravelPlaying, timeTravelLayerOn, timeTravelRange, minBound, maxBound, setTimeTravelRange]);

  if (route !== '/' || !enteredCity || createWizardOpen || !timeTravelLayerOn) return null;

  const visibleCount = buildings.filter((b) => {
    if (b.eventYear < timeTravelRange[0] || b.eventYear > timeTravelRange[1]) return false;
    if (matchedMemoryIds && !matchedMemoryIds.has(b.memoryId)) return false;
    return true;
  }).length;

  const decades: number[] = [];
  for (let y = Math.ceil(minBound / 10) * 10; y <= maxBound; y += 10) {
    decades.push(y);
  }

  return (
    <div className="pointer-events-auto fixed bottom-4 left-1/2 z-25 w-[min(94vw,580px)] -translate-x-1/2">
      <div className="diary-panel paper-grain rounded-2xl px-5 py-3.5 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-3">
            <span className="font-serif-editorial text-2xl text-cream">
              {timeTravelRange[0]} <span className="text-gold">–</span> {timeTravelRange[1]}
            </span>
            <span
              aria-live="polite"
              className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 font-ui-label text-[11px] text-gold"
            >
              Exploring {timeTravelRange[0]} to {timeTravelRange[1]}: {visibleCount}{' '}
              {visibleCount === 1 ? 'memory' : 'memories'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTimeTravelPlaying(!timeTravelPlaying)}
              aria-label={timeTravelPlaying ? 'Pause time-lapse' : 'Play time-lapse'}
              className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/15 px-3 py-1 font-ui-label text-xs text-cream hover:bg-gold/25"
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
        <div className="mt-3 space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="range"
              min={minBound}
              max={timeTravelRange[1]}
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
              min={timeTravelRange[0]}
              max={maxBound}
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
            <span>{maxBound}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

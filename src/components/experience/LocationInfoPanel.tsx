import React from 'react';
import { Compass, Footprints, MapPin, SunMoon, X } from 'lucide-react';
import { useCity } from '@/context/CityContext';
import {
  environmentStore,
  getEnvironmentPreset,
  resolveEnvironmentPresetId,
  useEnvironmentStore,
} from '@/config/environmentPresets';
import { walkMode, useWalkMode } from '@/lib/walkMode';
import { useFutureFx } from '@/lib/futureFx';

/**
 * Compact floating location card (desktop) / bottom sheet (mobile) shown when
 * a district is focused and no memory story card is open.
 */
export const LocationInfoPanel: React.FC = () => {
  const {
    route,
    user,
    enteredCity,
    createWizardOpen,
    listViewOpen,
    risingBuilding,
    selectedMemoryId,
    activeDistrictId,
    districts,
    buildings,
    themeMode,
    timeTravelLayerOn,
    flyToOverview,
  } = useCity();
  const envState = useEnvironmentStore();
  const { active: walking } = useWalkMode();
  const { guide } = useFutureFx();

  if (
    route !== '/' ||
    user ||
    !enteredCity ||
    createWizardOpen ||
    listViewOpen ||
    risingBuilding ||
    selectedMemoryId ||
    timeTravelLayerOn ||
    walking ||
    guide ||
    !activeDistrictId
  ) {
    return null;
  }

  const district = districts.find((d) => d.id === activeDistrictId);
  if (!district) return null;

  const memoryCount = buildings.filter((b) => b.districtId === district.id).length;
  const presetId = resolveEnvironmentPresetId(envState.selection, activeDistrictId, themeMode);
  const preset = getEnvironmentPreset(presetId);

  return (
    <aside
      aria-label={`${district.name} location details`}
      className="diary-panel pointer-events-auto fixed inset-x-3 bottom-3 z-22 mx-auto w-auto max-w-sm rounded-2xl p-3.5 shadow-2xl sm:left-1/2 sm:right-auto sm:w-[min(92vw,380px)] sm:-translate-x-1/2 md:bottom-[5.25rem] xl:bottom-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-gold/30 bg-gold/10 px-2 py-0.5 font-ui-label text-[10px] uppercase tracking-wider text-gold">
              <MapPin className="h-2.5 w-2.5" />
              {preset.category}
            </span>
            <span className="inline-flex items-center gap-1 font-ui-label text-[10px] text-muted-blue">
              <SunMoon className="h-2.5 w-2.5 text-gold/80" />
              {preset.name}
            </span>
          </div>
          <h2 className="mt-1 font-serif-editorial text-xl leading-tight text-cream">
            {district.name}
          </h2>
        </div>

        <button
          type="button"
          onClick={flyToOverview}
          aria-label="Close location panel and return to city overview"
          className="rounded-full p-1 text-muted-blue transition hover:bg-midnight/40 hover:text-cream"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-blue">
        {district.description}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gold/15 pt-2.5">
        <span className="font-ui-label text-[11px] text-muted-blue">
          {memoryCount} {memoryCount === 1 ? 'memory' : 'memories'} · {district.visualTheme.ambientMood}
        </span>

        <div className="flex items-center gap-1.5">
          {envState.selection !== 'auto' && (
            <button
              type="button"
              onClick={() => environmentStore.setSelection('auto')}
              className="rounded-full border border-muted-blue/25 px-2.5 py-1 font-ui-label text-[10px] text-muted-blue hover:border-gold/45 hover:text-cream"
            >
              Auto HDRI
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('city-camera-adjust', {
                  detail: { type: 'tilt', nonce: Date.now() },
                })
              )
            }
            className="inline-flex items-center gap-1 rounded-full border border-gold/30 px-2.5 py-1 font-ui-label text-[11px] text-cream hover:border-gold hover:bg-gold/15"
          >
            <Compass className="h-3 w-3 text-gold" />
            <span>Vista</span>
          </button>
          <button
            type="button"
            onClick={() => walkMode.toggle()}
            className="inline-flex items-center gap-1 rounded-full border border-gold/55 bg-gold/18 px-3 py-1 font-ui-label text-[11px] font-medium text-cream hover:bg-gold/28"
          >
            <Footprints className="h-3 w-3 text-gold" />
            <span>Explore</span>
          </button>
        </div>
      </div>
    </aside>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { Filter, Plus, Search, X } from 'lucide-react';
import { BUILDING_OPTIONS, CATEGORY_META, EMOTION_CHIPS } from '@/config/memoryCatalog';
import { useCity } from '@/context/CityContext';
import { useSearchMemoriesQuery } from '@/lib/api/hooks';
import type { BuildingType, DistrictId, MemoryCategory } from '@/lib/api/types';

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const terms = query
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 1);
  if (terms.length === 0) return <>{text}</>;

  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, idx) =>
        regex.test(part) ? (
          <mark
            key={idx}
            className="rounded bg-gold/25 px-0.5 text-cream"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

export const CitySearchBar: React.FC = () => {
  const {
    route,
    enteredCity,
    createWizardOpen,
    districts,
    searchFilters,
    updateSearchFilters,
    resetSearchFilters,
    hasActiveSearchOrFilter,
    selectBuildingByMemoryId,
    openCreateWizard,
  } = useCity();

  const [expanded, setExpanded] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [rawInput, setRawInput] = useState(searchFilters.query);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setRawInput(searchFilters.query);
  }, [searchFilters.query]);

  // 250ms debounced full-text query sync
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (rawInput !== searchFilters.query) {
        updateSearchFilters({ query: rawInput });
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [rawInput, searchFilters.query, updateSearchFilters]);

  // "/" keyboard shortcut on desktop opens and focuses the search bar
  useEffect(() => {
    if (route !== '/' || !enteredCity || createWizardOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        setExpanded(true);
        window.setTimeout(() => inputRef.current?.focus(), 40);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [route, enteredCity, createWizardOpen]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setFiltersOpen(false);
        if (!rawInput.trim() && !hasActiveSearchOrFilter) {
          setExpanded(false);
        }
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [rawInput, hasActiveSearchOrFilter]);

  const searchQuery = useSearchMemoriesQuery(
    searchFilters,
    0,
    route === '/' && enteredCity && (expanded || hasActiveSearchOrFilter)
  );

  if (route !== '/' || !enteredCity || createWizardOpen) return null;

  const items = searchQuery.data?.items ?? [];
  const totalCount = searchQuery.data?.total ?? 0;

  return (
    <div
      ref={wrapperRef}
      className="pointer-events-auto relative mx-auto w-full max-w-md"
    >
      <div className="diary-panel flex items-center gap-2 rounded-full px-3.5 py-1.5 shadow-xl">
        <Search className="h-3.5 w-3.5 shrink-0 text-gold" />
        <input
          ref={inputRef}
          type="search"
          value={rawInput}
          onFocus={() => setExpanded(true)}
          onChange={(e) => {
            setRawInput(e.target.value);
            setExpanded(true);
          }}
          placeholder="Search the city for a feeling, a place, a year..."
          aria-label="Search memories in the city"
          className="w-full bg-transparent py-1 text-xs text-cream placeholder:text-muted-blue/70 focus:outline-none"
        />

        {(rawInput || hasActiveSearchOrFilter) && (
          <button
            type="button"
            onClick={() => {
              setRawInput('');
              resetSearchFilters();
            }}
            aria-label="Reset search and filters"
            className="rounded-full px-2 py-0.5 font-ui-label text-[11px] text-gold hover:bg-gold/15"
          >
            Reset
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setExpanded(true);
            setFiltersOpen((v) => !v);
          }}
          aria-expanded={filtersOpen}
          aria-label="Toggle city filters"
          className={`rounded-full p-1.5 transition ${
            filtersOpen || hasActiveSearchOrFilter
              ? 'bg-gold/20 text-gold'
              : 'text-muted-blue hover:text-cream'
          }`}
        >
          <Filter className="h-3.5 w-3.5" />
        </button>

        {expanded && (
          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              setFiltersOpen(false);
            }}
            aria-label="Collapse search overlay"
            className="rounded-full p-1 text-muted-blue hover:text-cream"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Live count indicator */}
      {hasActiveSearchOrFilter && (
        <div
          aria-live="polite"
          className="mt-1.5 flex items-center justify-center gap-2 font-ui-label text-[11px] text-gold/90"
        >
          <span>{totalCount} {totalCount === 1 ? 'memory' : 'memories'}</span>
        </div>
      )}

      {/* Expandable Filter Controls (Bottom Sheet on Mobile, Popover on Desktop) */}
      {filtersOpen && (
        <div className="diary-panel paper-grain fixed inset-x-3 bottom-4 z-30 max-h-[70vh] overflow-y-auto rounded-2xl p-4 shadow-2xl sm:absolute sm:inset-x-0 sm:bottom-auto sm:top-12">
          <div className="flex items-center justify-between border-b border-gold/15 pb-2.5">
            <span className="font-ui-label text-xs text-gold">Filter the skyline</span>
            <button
              type="button"
              onClick={resetSearchFilters}
              className="font-ui-label text-xs text-muted-blue hover:text-cream"
            >
              Reset all
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-ui-label text-[11px] text-muted-blue">Category</label>
              <select
                value={searchFilters.category}
                onChange={(e) =>
                  updateSearchFilters({ category: e.target.value as MemoryCategory | 'all' })
                }
                className="mt-1 w-full rounded-xl border border-muted-blue/25 bg-midnight/80 px-2.5 py-2 text-xs text-cream"
              >
                <option value="all">All categories</option>
                {CATEGORY_META.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-ui-label text-[11px] text-muted-blue">District</label>
              <select
                value={searchFilters.districtId}
                onChange={(e) =>
                  updateSearchFilters({ districtId: e.target.value as DistrictId | 'all' })
                }
                className="mt-1 w-full rounded-xl border border-muted-blue/25 bg-midnight/80 px-2.5 py-2 text-xs text-cream"
              >
                <option value="all">All districts</option>
                {districts
                  .filter((d) => d.id !== 'grove')
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block font-ui-label text-[11px] text-muted-blue">Feeling</label>
              <select
                value={searchFilters.emotionTag}
                onChange={(e) => updateSearchFilters({ emotionTag: e.target.value })}
                className="mt-1 w-full rounded-xl border border-muted-blue/25 bg-midnight/80 px-2.5 py-2 text-xs text-cream"
              >
                <option value="all">Any feeling</option>
                {EMOTION_CHIPS.map((em) => (
                  <option key={em} value={em}>
                    {em}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-ui-label text-[11px] text-muted-blue">Building</label>
              <select
                value={searchFilters.buildingType}
                onChange={(e) =>
                  updateSearchFilters({ buildingType: e.target.value as BuildingType | 'all' })
                }
                className="mt-1 w-full rounded-xl border border-muted-blue/25 bg-midnight/80 px-2.5 py-2 text-xs text-cream"
              >
                <option value="all">All buildings</option>
                {BUILDING_OPTIONS.map((b) => (
                  <option key={b.type} value={b.type}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Dual-Handle Year Range */}
          <div className="mt-3 space-y-1.5 border-t border-gold/15 pt-3">
            <div className="flex items-center justify-between font-ui-label text-[11px] text-muted-blue">
              <span>Year range</span>
              <span className="text-gold">
                {searchFilters.yearMin} – {searchFilters.yearMax}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="range"
                min={1950}
                max={searchFilters.yearMax}
                value={searchFilters.yearMin}
                onChange={(e) => updateSearchFilters({ yearMin: Number(e.target.value) })}
                aria-label="Minimum event year"
                className="city-slider"
              />
              <input
                type="range"
                min={searchFilters.yearMin}
                max={2026}
                value={searchFilters.yearMax}
                onChange={(e) => updateSearchFilters({ yearMax: Number(e.target.value) })}
                aria-label="Maximum event year"
                className="city-slider"
              />
            </div>
          </div>
        </div>
      )}

      {/* Search Results Dropdown */}
      {expanded && !filtersOpen && (rawInput.trim().length > 0 || hasActiveSearchOrFilter) && (
        <div className="diary-panel paper-grain diary-scroll absolute inset-x-0 top-12 z-25 max-h-80 overflow-y-auto rounded-2xl p-2 shadow-2xl">
          {searchQuery.isPending ? (
            <div className="space-y-2 p-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-deep/70" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-5 text-center">
              <p className="font-serif-editorial text-lg text-cream">
                No story here yet. Maybe yours is the first.
              </p>
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  openCreateWizard();
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-gold/55 bg-gold/18 px-4 py-1.5 font-ui-label text-xs text-cream hover:bg-gold/30"
              >
                <Plus className="h-3.5 w-3.5 text-gold" />
                Create Memory
              </button>
            </div>
          ) : (
            <div className="space-y-1">
              {items.slice(0, 8).map((item) => {
                const dist = districts.find((d) => d.id === item.districtId);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setExpanded(false);
                      selectBuildingByMemoryId(item.id);
                    }}
                    className="w-full rounded-xl p-3 text-left transition hover:bg-slate-deep/80"
                  >
                    <div className="flex items-center justify-between gap-2 font-ui-label text-[11px] text-gold/90">
                      <span>{dist?.name ?? item.districtId}</span>
                      <span>{item.eventYear}</span>
                    </div>
                    <p className="mt-0.5 font-serif-editorial text-lg text-cream leading-snug">
                      <HighlightMatch text={item.title} query={rawInput} />
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-blue">
                      <HighlightMatch text={item.excerpt} query={rawInput} />
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

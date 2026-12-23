import React, { useEffect, useState } from 'react';
import { Search, Plus, X, Compass } from 'lucide-react';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { QuickPlacePhotoButton } from '@/components/common/QuickPlacePhotoButton';
import { DISTRICT_BY_ID } from '@/config/cityDistricts';
import {
  ELEMENT_SECTION_META,
  getAllShowcaseElementMemories,
  type ElementSectionKind,
} from '@/data/elementMemories';
import { BUILDING_OPTIONS, CATEGORY_META, EMOTION_CHIPS } from '@/config/memoryCatalog';
import { useCity } from '@/context/CityContext';
import { useCollectionsQuery, useSearchMemoriesQuery } from '@/lib/api/hooks';
import type { BuildingType, DistrictId, MemoryCategory, SearchFilters, SearchResultItem } from '@/lib/api/types';

export const MemoryArchivePage: React.FC = () => {
  const {
    route,
    navigate,
    districts,
    searchFilters,
    updateSearchFilters,
    resetSearchFilters,
    selectBuildingByMemoryId,
    openCreateWizard,
    user,
  } = useCity();

  const [page, setPage] = useState(0);
  const [accumulated, setAccumulated] = useState<SearchResultItem[]>([]);
  const [rawQuery, setRawQuery] = useState(searchFilters.query);
  const [elementSectionFilter, setElementSectionFilter] = useState<ElementSectionKind | 'all'>('all');
  const showcaseElements = React.useMemo(() => getAllShowcaseElementMemories(), []);

  const collectionsQuery = useCollectionsQuery();
  const searchQuery = useSearchMemoriesQuery(
    searchFilters,
    page,
    route === '/archive',
    user?.id ?? null
  );

  // Debounce text input
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (rawQuery !== searchFilters.query) {
        setPage(0);
        setAccumulated([]);
        updateSearchFilters({ query: rawQuery });
      }
    }, 250);
    return () => window.clearTimeout(t);
  }, [rawQuery, searchFilters.query, updateSearchFilters]);

  // Reset pagination when filter criteria change
  useEffect(() => {
    setPage(0);
    setAccumulated([]);
  }, [
    searchFilters.category,
    searchFilters.districtId,
    searchFilters.yearMin,
    searchFilters.yearMax,
    searchFilters.emotionTag,
    searchFilters.buildingType,
    searchFilters.collectionId,
    searchFilters.sort,
    user?.id,
  ]);

  useEffect(() => {
    if (!searchQuery.data) return;
    setAccumulated((prev) => {
      if (page === 0) return searchQuery.data.items;
      const seen = new Set(prev.map((p) => p.id));
      return [...prev, ...searchQuery.data.items.filter((i) => !seen.has(i.id))];
    });
  }, [searchQuery.data, page]);

  if (route !== '/archive') return null;

  const total = searchQuery.data?.total ?? accumulated.length;
  const hasMore = accumulated.length < total;

  return (
    <section
      aria-label="Memory Archive"
      className="diary-scroll fixed inset-0 z-25 overflow-y-auto bg-midnight/95 px-4 pt-28 pb-20 backdrop-blur-md sm:px-8 md:pt-20"
    >
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Editorial Header */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-gold/20 pb-6">
          <div className="max-w-xl">
            <p className="font-ui-label text-[11px] tracking-[0.2em] uppercase text-gold">
              The Reading Room
            </p>
            <h1 className="mt-1.5 font-serif-editorial text-4xl font-normal text-cream sm:text-5xl">
              The Memory Archive
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-blue">
              A quiet space to read stories slowly, gather threads across decades, and step back
              into the lit city whenever a window calls to you.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 rounded-full border border-gold/45 bg-slate-deep/80 px-4 py-2 font-ui-label text-xs text-cream transition hover:border-gold"
          >
            <Compass className="h-3.5 w-3.5 text-gold" />
            <span>Return to 3D city</span>
          </button>
        </header>

        {/* Curated Collections Row */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-ui-label text-xs tracking-[0.16em] uppercase text-gold">
              Curated Collections
            </h2>
            {searchFilters.collectionId !== 'all' && (
              <button
                type="button"
                onClick={() => updateSearchFilters({ collectionId: 'all' })}
                className="font-ui-label text-xs text-muted-blue hover:text-cream"
              >
                Show all stories
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(collectionsQuery.data ?? []).map((col) => {
              const active = searchFilters.collectionId === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() =>
                    updateSearchFilters({
                      collectionId: active ? 'all' : col.id,
                    })
                  }
                  className={`diary-card rounded-2xl p-4 text-left transition ${
                    active ? 'border-gold bg-gold/15' : 'hover:border-gold/45'
                  }`}
                >
                  <p className="font-serif-editorial text-xl text-cream">{col.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-blue">
                    {col.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search, Filter & Sort Controls */}
        <div className="diary-card rounded-2xl p-4 space-y-3">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-blue" />
              <input
                type="search"
                value={rawQuery}
                onChange={(e) => setRawQuery(e.target.value)}
                placeholder="Search titles, feelings, places..."
                aria-label="Search archive memories"
                className="w-full rounded-xl border border-gold/25 bg-midnight/75 pl-9 pr-3 py-2 text-xs text-cream placeholder:text-muted-blue/65"
              />
            </div>

            <select
              value={searchFilters.districtId}
              onChange={(e) =>
                updateSearchFilters({ districtId: e.target.value as DistrictId | 'all' })
              }
              aria-label="Filter archive by district"
              className="rounded-xl border border-muted-blue/25 bg-midnight/75 px-3 py-2 text-xs text-cream"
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

            <select
              value={searchFilters.sort}
              onChange={(e) =>
                updateSearchFilters({ sort: e.target.value as SearchFilters['sort'] })
              }
              aria-label="Sort archive memories"
              className="rounded-xl border border-muted-blue/25 bg-midnight/75 px-3 py-2 text-xs text-cream"
            >
              <option value="newest">Sort: Newest added</option>
              <option value="oldest_event">Sort: Oldest by year</option>
              <option value="random">Sort: Random wandering</option>
            </select>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-4 pt-1">
            <select
              value={searchFilters.category}
              onChange={(e) =>
                updateSearchFilters({ category: e.target.value as MemoryCategory | 'all' })
              }
              aria-label="Filter archive by category"
              className="rounded-xl border border-muted-blue/20 bg-midnight/65 px-2.5 py-1.5 text-xs text-cream"
            >
              <option value="all">All categories</option>
              {CATEGORY_META.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              value={searchFilters.emotionTag}
              onChange={(e) => updateSearchFilters({ emotionTag: e.target.value })}
              aria-label="Filter archive by emotion"
              className="rounded-xl border border-muted-blue/20 bg-midnight/65 px-2.5 py-1.5 text-xs text-cream"
            >
              <option value="all">All feelings</option>
              {EMOTION_CHIPS.map((em) => (
                <option key={em} value={em}>
                  {em}
                </option>
              ))}
            </select>

            <select
              value={searchFilters.buildingType}
              onChange={(e) =>
                updateSearchFilters({ buildingType: e.target.value as BuildingType | 'all' })
              }
              aria-label="Filter archive by building type"
              className="rounded-xl border border-muted-blue/20 bg-midnight/65 px-2.5 py-1.5 text-xs text-cream"
            >
              <option value="all">All building types</option>
              {BUILDING_OPTIONS.map((b) => (
                <option key={b.type} value={b.type}>
                  {b.label}
                </option>
              ))}
            </select>

            <div className="flex items-center justify-between gap-2 px-1">
              <span aria-live="polite" className="font-ui-label text-xs text-gold">
                {total} {total === 1 ? 'memory' : 'memories'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setRawQuery('');
                  resetSearchFilters();
                }}
                className="inline-flex items-center gap-1 text-xs text-muted-blue hover:text-cream"
              >
                <X className="h-3 w-3" />
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* Diary Cards Masonry Grid (zero likes, counts, or popularity rankings) */}
        {searchQuery.isPending && page === 0 ? (
          <div className="grid gap-5 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-48 animate-pulse rounded-2xl bg-slate-deep/70" />
            ))}
          </div>
        ) : accumulated.length === 0 ? (
          <div className="diary-panel rounded-2xl p-10 text-center">
            <p className="font-serif-editorial text-2xl text-cream">
              {user
                ? 'Your personal Memory Archive is still blank. Create your first memory to preserve it here.'
                : 'No story here yet. Maybe yours is the first.'}
            </p>
            <button
              type="button"
              onClick={openCreateWizard}
              className="mt-4 inline-flex items-center gap-2 rounded-full border border-gold/55 bg-gold/20 px-5 py-2.5 font-ui-label text-xs text-cream hover:bg-gold/30"
            >
              <Plus className="h-3.5 w-3.5 text-gold" />
              {user ? 'Build Your First Memory' : 'Create Memory'}
            </button>
          </div>
        ) : (
          <div className="columns-1 gap-5 space-y-5 md:columns-2">
            {accumulated.map((item) => {
              const dist = DISTRICT_BY_ID[item.districtId];
              return (
                <article
                  key={item.id}
                  className="diary-panel paper-grain break-inside-avoid rounded-2xl p-6 transition hover:border-gold/45"
                >
                  <button
                    type="button"
                    onClick={() => selectBuildingByMemoryId(item.id)}
                    className="block w-full text-left"
                  >
                    <div className="flex items-center justify-between gap-2 font-ui-label text-[11px]">
                      <span className="uppercase tracking-wider text-gold">
                        {item.category}
                      </span>
                      <span className="text-muted-blue">{item.eventYear}</span>
                    </div>

                    <h2 className="mt-2 font-serif-editorial text-2xl font-normal text-cream leading-snug">
                      {item.title}
                    </h2>

                    {item.mediaUrl && (
                      <div className="relative mt-3 overflow-hidden rounded-xl border border-gold/20">
                        <img
                          src={item.mediaUrl}
                          alt={`Keepsake for ${item.title}`}
                          className="h-36 w-full object-cover"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0"
                          style={{ boxShadow: 'inset 0 0 28px rgba(16, 24, 32, 0.7)' }}
                        />
                      </div>
                    )}

                    <p className="mt-3 line-clamp-4 font-serif-editorial text-lg leading-relaxed text-cream/85">
                      {item.excerpt}
                    </p>
                  </button>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gold/15 pt-3">
                    <span className="font-ui-label text-[11px] text-muted-blue">
                      {dist?.name ?? item.districtId}
                    </span>
                    <QuickPlacePhotoButton memoryId={item.id} onUploaded={() => searchQuery.refetch()} />
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Load More Pagination */}
        {hasMore && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              disabled={searchQuery.isFetching}
              onClick={() => setPage((p) => p + 1)}
              className="diary-panel rounded-full border border-gold/45 px-7 py-2.5 font-ui-label text-xs text-cream transition hover:border-gold hover:bg-gold/15 disabled:opacity-50"
            >
              {searchQuery.isFetching ? 'Opening more pages…' : 'Load more'}
            </button>
          </div>
        )}

        {/* Per-Element Memory Sections in the Archive */}
        <section aria-label="Memory sections for every city element" className="space-y-4 border-t border-gold/25 pt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-serif-editorial text-3xl text-cream">
                Every City Element Has a Memory
              </h2>
              <p className="mt-1 text-xs text-muted-blue">
                Explore memories belonging to street lamplights, mosques, passing trains,
                fountains, corner tea stalls, trees, and boats—and attach your own photograph or note.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setElementSectionFilter('all')}
                className={`rounded-full border px-3 py-1 font-ui-label text-[11px] transition ${
                  elementSectionFilter === 'all'
                    ? 'border-gold bg-gold/20 text-cream'
                    : 'border-muted-blue/25 text-muted-blue hover:text-cream'
                }`}
              >
                All elements
              </button>
              {ELEMENT_SECTION_META.map((sec) => (
                <button
                  key={sec.kind}
                  type="button"
                  onClick={() => setElementSectionFilter(sec.kind)}
                  className={`rounded-full border px-3 py-1 font-ui-label text-[11px] transition ${
                    elementSectionFilter === sec.kind
                      ? 'border-gold bg-gold/20 text-cream'
                      : 'border-muted-blue/25 text-muted-blue hover:text-cream'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {showcaseElements
              .filter((el) => elementSectionFilter === 'all' || el.section === elementSectionFilter)
              .map((el) => {
                const dist = DISTRICT_BY_ID[el.districtId];
                const secLabel =
                  ELEMENT_SECTION_META.find((s) => s.kind === el.section)?.label ?? el.section;
                return (
                  <article
                    key={el.id}
                    className="diary-panel paper-grain rounded-2xl p-5 transition hover:border-gold/45"
                  >
                    <button
                      type="button"
                      onClick={() => selectBuildingByMemoryId(el.id)}
                      className="block w-full text-left"
                    >
                      <div className="flex items-center justify-between gap-2 font-ui-label text-[11px]">
                        <span className="uppercase tracking-wider text-gold">{secLabel}</span>
                        <span className="text-muted-blue">{el.eventYear}</span>
                      </div>
                      <h3 className="mt-1.5 font-serif-editorial text-2xl font-normal text-cream leading-snug">
                        {el.title}
                      </h3>
                      <p className="mt-2 line-clamp-3 font-serif-editorial text-base leading-relaxed text-cream/85">
                        {el.story}
                      </p>
                    </button>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gold/15 pt-2.5">
                      <span className="font-ui-label text-[11px] text-muted-blue">
                        {dist?.name ?? el.districtId} · 4+ stories &amp; photo album
                      </span>
                      <QuickPlacePhotoButton memoryId={el.id} />
                    </div>
                  </article>
                );
              })}
          </div>
        </section>

        <SiteFooter />
      </div>
    </section>
  );
};

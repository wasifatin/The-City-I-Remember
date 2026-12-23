import React, { useMemo, useState } from 'react';
import { BookOpen, Info, Plus, RotateCcw, Search, Sparkles } from 'lucide-react';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { QuickPlacePhotoButton } from '@/components/common/QuickPlacePhotoButton';
import { DISTRICT_BY_ID } from '@/config/cityDistricts';
import {
  ELEMENT_SECTION_META,
  getAllShowcaseElementMemories,
} from '@/data/elementMemories';
import { CATEGORY_META } from '@/config/memoryCatalog';
import { useCity } from '@/context/CityContext';
import type { DistrictId, MemoryCategory } from '@/lib/api/types';

export const AccessibleCityListView: React.FC = () => {
  const {
    enteredCity,
    listViewOpen,
    setListViewOpen,
    webglFallbackReason,
    districts,
    buildings,
    user,
    selectBuildingByMemoryId,
    openCreateWizard,
    navigate,
  } = useCity();

  const [query, setQuery] = useState('');
  const [districtFilter, setDistrictFilter] = useState<DistrictId | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<MemoryCategory | 'all'>('all');
  const showcaseElements = useMemo(() => getAllShowcaseElementMemories(), []);

  const filteredBuildings = useMemo(() => {
    const q = query.trim().toLowerCase();
    return buildings.filter((b) => {
      if (districtFilter !== 'all' && b.districtId !== districtFilter) return false;
      if (categoryFilter !== 'all' && b.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        String(b.eventYear).includes(q) ||
        b.buildingType.toLowerCase().includes(q) ||
        (b.emotionTags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [buildings, query, districtFilter, categoryFilter]);

  if (!listViewOpen || !enteredCity) return null;

  return (
    <section
      aria-labelledby="list-view-heading"
      className="diary-scroll fixed inset-0 z-20 overflow-y-auto bg-midnight/96 px-4 pt-28 pb-20 backdrop-blur-md md:pt-20"
    >
      <div className="mx-auto max-w-5xl space-y-6">
        {webglFallbackReason && (
          <div
            role="status"
            className="diary-card flex items-start gap-3 rounded-2xl border-gold/40 p-4 text-xs leading-relaxed text-cream/90"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
            <div>
              <p className="font-medium text-cream">Reading the city in accessible List View</p>
              <p className="mt-0.5 text-muted-blue">{webglFallbackReason}</p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gold/20 pb-5">
          <div>
            <p className="font-ui-label text-[11px] tracking-[0.18em] uppercase text-gold">
              Accessible City Directory
            </p>
            <h1 id="list-view-heading" className="font-serif-editorial text-3xl text-cream sm:text-4xl">
              Every Building Across All Districts
            </h1>
            <p className="mt-1 text-xs text-muted-blue">
              Browse, filter, read, and contribute memories completely with keyboard or screen reader.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCreateWizard}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-gold/60 bg-gold/20 px-4 py-2 font-ui-label text-xs font-medium text-cream transition hover:bg-gold/30"
            >
              <Plus className="h-3.5 w-3.5 text-gold" />
              <span>Create Memory</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/archive')}
              className="diary-card inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 py-2 font-ui-label text-xs text-cream/90 transition hover:border-gold/45"
            >
              <BookOpen className="h-3.5 w-3.5 text-gold" />
              <span>Full Archive</span>
            </button>
            {!webglFallbackReason && (
              <button
                type="button"
                onClick={() => setListViewOpen(false)}
                className="inline-flex min-h-11 items-center rounded-full border border-gold/40 px-4 py-2 font-ui-label text-xs text-cream transition hover:bg-gold/15"
              >
                Return to 3D City
              </button>
            )}
          </div>
        </div>

        {/* Accessible Search & Filters */}
        <div
          role="search"
          aria-label="Filter city memories"
          className="diary-card grid gap-3 rounded-2xl p-4 sm:grid-cols-4"
        >
          <div className="sm:col-span-2">
            <label htmlFor="list-search-input" className="mb-1 block font-ui-label text-[11px] text-muted-blue">
              Search title, year, or feeling
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-3.5 w-3.5 text-gold/80" />
              <input
                id="list-search-input"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g., chalkboard, 2004, nostalgia…"
                className="min-h-11 w-full rounded-xl border border-muted-blue/30 bg-midnight/80 pl-9 pr-3 text-sm text-cream placeholder:text-muted-blue/70"
              />
            </div>
          </div>

          <div>
            <label htmlFor="list-district-select" className="mb-1 block font-ui-label text-[11px] text-muted-blue">
              District
            </label>
            <select
              id="list-district-select"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value as DistrictId | 'all')}
              className="min-h-11 w-full rounded-xl border border-muted-blue/30 bg-midnight/80 px-3 text-xs text-cream"
            >
              <option value="all">All districts</option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="list-category-select" className="mb-1 block font-ui-label text-[11px] text-muted-blue">
              Category
            </label>
            <select
              id="list-category-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as MemoryCategory | 'all')}
              className="min-h-11 w-full rounded-xl border border-muted-blue/30 bg-midnight/80 px-3 text-xs text-cream"
            >
              <option value="all">All categories</option>
              {CATEGORY_META.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-blue">
          <p aria-live="polite">
            Showing <span className="font-medium text-cream">{filteredBuildings.length}</span>{' '}
            {filteredBuildings.length === 1 ? 'memory building' : 'memory buildings'}
          </p>
          {(query || districtFilter !== 'all' || categoryFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setDistrictFilter('all');
                setCategoryFilter('all');
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-muted-blue/30 px-3.5 py-1.5 font-ui-label text-xs text-cream/90 hover:border-gold/45"
            >
              <RotateCcw className="h-3 w-3 text-gold" />
              Reset filters
            </button>
          )}
        </div>

        {filteredBuildings.length === 0 ? (
          <div className="diary-panel rounded-2xl p-8 text-center">
            <p className="font-serif-editorial text-2xl text-cream">
              {user && buildings.length === 0
                ? 'Your personal city begins as a blank map. Build your first memory to place your first glowing building.'
                : 'No story matches this filter yet. Maybe yours is the first.'}
            </p>
            <button
              type="button"
              onClick={openCreateWizard}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-gold/60 bg-gold/20 px-5 py-2 font-ui-label text-xs text-cream hover:bg-gold/30"
            >
              <Sparkles className="h-3.5 w-3.5 text-gold" />
              {user && buildings.length === 0 ? 'Build your first memory' : 'Contribute a memory'}
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            {districts
              .filter((d) => districtFilter === 'all' || d.id === districtFilter)
              .map((district) => {
                const items = filteredBuildings.filter((b) => b.districtId === district.id);
                if (items.length === 0 && districtFilter === 'all' && (query || categoryFilter !== 'all')) {
                  return null;
                }
                return (
                  <section key={district.id} aria-labelledby={`district-${district.id}`} className="space-y-3">
                    <div className="flex items-baseline justify-between border-b border-muted-blue/25 pb-2">
                      <div>
                        <h2 id={`district-${district.id}`} className="font-serif-editorial text-2xl text-cream">
                          {district.name}
                        </h2>
                        <p className="text-xs text-muted-blue">{district.description}</p>
                      </div>
                      <span className="font-ui-label text-xs text-gold">{items.length} homes</span>
                    </div>

                    {items.length === 0 ? (
                      <p className="diary-card rounded-xl p-4 font-serif-editorial text-base italic text-muted-blue">
                        Room for a new story.
                      </p>
                    ) : (
                      <ul className="grid gap-3 sm:grid-cols-2" role="list">
                        {items.map((b) => (
                          <li key={b.id} className="diary-card rounded-xl p-4 transition hover:border-gold/55">
                            <button
                              type="button"
                              onClick={() => selectBuildingByMemoryId(b.memoryId)}
                              className="block w-full text-left"
                            >
                              <div className="flex items-center justify-between font-ui-label text-[11px] text-gold">
                                <span className="capitalize">
                                  {b.buildingType}
                                  {b.category ? ` · ${b.category}` : ''}
                                </span>
                                <span>{b.eventYear}</span>
                              </div>
                              <p className="mt-1 font-serif-editorial text-xl text-cream">{b.title}</p>
                              {b.emotionTags && b.emotionTags.length > 0 && (
                                <p className="mt-1 text-[11px] text-muted-blue">
                                  {b.emotionTags.join(' · ')}
                                </p>
                              )}
                            </button>
                            <div className="mt-2.5 flex justify-end border-t border-gold/10 pt-2">
                              <QuickPlacePhotoButton memoryId={b.memoryId} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
          </div>
        )}

        {/* Living City Elements Sections: Lamplights, Mosque, Trains, Fountains, Stores, Trees & Walkers */}
        <div className="space-y-6 border-t border-gold/25 pt-6">
              <div>
                <h2 className="font-serif-editorial text-3xl text-cream">
                  Living City Elements &amp; Heritage Landmarks
                </h2>
                <p className="text-xs text-muted-blue">
                  Open memories attached to every lamplight, mosque courtyard, passing train, waterfall
                  fountain, corner store, tree, boat, and park playground.
                </p>
              </div>
              {ELEMENT_SECTION_META.map((sec) => {
                const elemItems = showcaseElements.filter((el) => {
                  if (el.section !== sec.kind) return false;
                  if (districtFilter !== 'all' && el.districtId !== districtFilter) return false;
                  if (categoryFilter !== 'all' && el.category !== categoryFilter) return false;
                  const q = query.trim().toLowerCase();
                  if (q) {
                    const hay = `${el.title} ${el.story} ${el.eventYear} ${el.emotionTags.join(' ')}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                  }
                  return true;
                });
                if (elemItems.length === 0) return null;
                return (
                  <section key={sec.kind} aria-labelledby={`elem-sec-${sec.kind}`} className="space-y-3">
                    <div className="flex items-baseline justify-between border-b border-muted-blue/25 pb-2">
                      <div>
                        <h3 id={`elem-sec-${sec.kind}`} className="font-serif-editorial text-2xl text-cream">
                          {sec.label}
                        </h3>
                        <p className="text-xs text-muted-blue">{sec.description}</p>
                      </div>
                      <span className="font-ui-label text-xs text-gold">{elemItems.length} places</span>
                    </div>
                    <ul className="grid gap-3 sm:grid-cols-2" role="list">
                      {elemItems.map((el) => (
                        <li key={el.id} className="diary-card rounded-xl p-4 transition hover:border-gold/55">
                          <button
                            type="button"
                            onClick={() => selectBuildingByMemoryId(el.id)}
                            className="block w-full text-left"
                          >
                            <div className="flex items-center justify-between font-ui-label text-[11px] text-gold">
                              <span>{DISTRICT_BY_ID[el.districtId]?.name ?? el.districtId}</span>
                              <span>{el.eventYear}</span>
                            </div>
                            <p className="mt-1 font-serif-editorial text-xl text-cream">{el.title}</p>
                            <p className="mt-1 line-clamp-2 text-xs text-muted-blue">{el.story}</p>
                          </button>
                          <div className="mt-2.5 flex justify-end border-t border-gold/10 pt-2">
                            <QuickPlacePhotoButton memoryId={el.id} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
        <SiteFooter />
      </div>
    </section>
  );
};

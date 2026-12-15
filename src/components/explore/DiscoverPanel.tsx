import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Compass, Dices, Sparkles, X } from 'lucide-react';
import { DISTRICT_BY_ID } from '@/config/cityDistricts';
import { QuickPlacePhotoButton } from '@/components/common/QuickPlacePhotoButton';
import {
  ELEMENT_SECTION_META,
  getAllShowcaseElementMemories,
} from '@/data/elementMemories';
import { useCity } from '@/context/CityContext';
import { useDiscoverFeedQuery } from '@/lib/api/hooks';

export const DiscoverPanel: React.FC = () => {
  const {
    discoverOpen,
    setDiscoverOpen,
    selectBuildingByMemoryId,
    flyToRandomMemory,
    navigate,
    user,
    openCreateWizard,
  } = useCity();

  const [tab, setTab] = useState<'featured' | 'recent' | 'elements' | 'random'>('featured');
  const [offset, setOffset] = useState(0);
  const elementMemories = React.useMemo(() => getAllShowcaseElementMemories(), []);

  const feedQuery = useDiscoverFeedQuery(
    tab === 'recent' ? 'recent' : 'featured',
    offset,
    discoverOpen && tab !== 'random' && tab !== 'elements',
    user?.id ?? null
  );

  React.useEffect(() => {
    setOffset(0);
  }, [user?.id, tab]);

  return (
    <AnimatePresence>
      {discoverOpen && (
        <motion.aside
          role="dialog"
          aria-modal="false"
          aria-label="Discover stories across the city"
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.28 }}
          className="diary-panel paper-grain fixed inset-y-4 left-4 z-30 flex w-[min(92vw,390px)] flex-col rounded-2xl shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-gold/20 px-5 py-4">
            <div>
              <p className="font-ui-label text-[11px] tracking-[0.16em] uppercase text-gold">
                Wander gently
              </p>
              <h2 className="font-serif-editorial text-2xl text-cream">Discover</h2>
            </div>
            <button
              type="button"
              onClick={() => setDiscoverOpen(false)}
              aria-label="Close Discover panel"
              className="rounded-full border border-muted-blue/25 p-1.5 text-muted-blue hover:border-gold/45 hover:text-cream"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 border-b border-gold/15 px-4 py-2.5">
            {(
              [
                { id: 'featured', label: 'Featured' },
                { id: 'recent', label: 'Recently added' },
                { id: 'elements', label: 'Every element' },
                { id: 'random', label: 'Random story' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setOffset(0);
                }}
                className={`rounded-full px-3 py-1.5 font-ui-label text-xs transition ${
                  tab === t.id
                    ? 'border border-gold/50 bg-gold/18 text-cream'
                    : 'text-muted-blue hover:text-cream'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="diary-scroll flex-1 overflow-y-auto p-4 space-y-3">
            {tab === 'elements' ? (
              <div className="space-y-4">
                {ELEMENT_SECTION_META.map((sec) => {
                  const list = elementMemories.filter((e) => e.section === sec.kind);
                  if (list.length === 0) return null;
                  return (
                    <div key={sec.kind} className="space-y-2">
                      <p className="font-ui-label text-[11px] tracking-[0.14em] uppercase text-gold">
                        {sec.label}
                      </p>
                      {list.map((el) => (
                        <div
                          key={el.id}
                          className="diary-card w-full rounded-xl p-3.5 text-left transition hover:border-gold/50"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setDiscoverOpen(false);
                              selectBuildingByMemoryId(el.id);
                            }}
                            className="block w-full text-left"
                          >
                            <div className="flex items-center justify-between text-[10px] font-ui-label text-gold/80">
                              <span>{DISTRICT_BY_ID[el.districtId]?.name}</span>
                              <span>{el.eventYear}</span>
                            </div>
                            <h3 className="mt-0.5 font-serif-editorial text-lg text-cream">
                              {el.title}
                            </h3>
                            <p className="mt-1 line-clamp-2 text-xs text-muted-blue">{el.story}</p>
                          </button>
                          <div className="mt-2 flex items-center justify-between border-t border-gold/10 pt-2">
                            <span className="font-ui-label text-[10px] text-gold/80">
                              4+ stories · Album
                            </span>
                            <QuickPlacePhotoButton memoryId={el.id} />
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            ) : tab === 'random' ? (
              <div className="flex flex-col items-center justify-center py-12 text-center space-y-4">
                <div className="rounded-full border border-gold/35 bg-gold/10 p-4">
                  <Dices className="h-8 w-8 text-gold" />
                </div>
                <p className="font-serif-editorial text-2xl text-cream">
                  Let the city choose a door
                </p>
                <p className="max-w-xs text-xs leading-relaxed text-muted-blue">
                  Fly directly to one illuminated window somewhere across the six districts.
                </p>
                <button
                  type="button"
                  onClick={flyToRandomMemory}
                  className="inline-flex items-center gap-2 rounded-full border border-gold/60 bg-gold/20 px-6 py-2.5 font-ui-label text-xs font-medium text-cream hover:bg-gold/30"
                >
                  <Sparkles className="h-3.5 w-3.5 text-gold" />
                  Take me somewhere
                </button>
              </div>
            ) : feedQuery.isPending ? (
              <div className="space-y-3">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-deep/75" />
                ))}
              </div>
            ) : (
              <>
                {(feedQuery.data?.items ?? []).length === 0 ? (
                  <div className="diary-card rounded-xl p-5 text-center space-y-3">
                    <p className="font-serif-editorial text-lg text-cream">
                      {user
                        ? tab === 'featured'
                          ? 'You have not starred or milestone-marked a memory yet.'
                          : 'Your personal skyline has no stories yet.'
                        : 'No demo stories available right now.'}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-blue">
                      {user
                        ? tab === 'featured'
                          ? 'Check the Recent tab for your saved memories, or build your next chapter on the blank map.'
                          : 'Create your first memory and Aria will guide it onto the city map.'
                        : 'Sign in with Gmail anytime to begin your own private memory city.'}
                    </p>
                    {user && (
                      <button
                        type="button"
                        onClick={() => {
                          setDiscoverOpen(false);
                          openCreateWizard();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-gold/60 bg-gold/20 px-4 py-1.5 font-ui-label text-xs text-cream hover:bg-gold/30"
                      >
                        Build a Memory
                      </button>
                    )}
                  </div>
                ) : (
                  (feedQuery.data?.items ?? []).map((item) => {
                  const dist = DISTRICT_BY_ID[item.districtId];
                  return (
                    <div
                      key={item.id}
                      className="diary-card w-full rounded-xl p-4 text-left transition hover:border-gold/50"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setDiscoverOpen(false);
                          selectBuildingByMemoryId(item.id);
                        }}
                        className="block w-full text-left"
                      >
                        <div className="flex items-center justify-between text-[11px] font-ui-label text-gold/85">
                          <span>{dist?.name}</span>
                          <span>{item.eventYear}</span>
                        </div>
                        <h3 className="mt-1 font-serif-editorial text-xl text-cream">
                          {item.title}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-blue">
                          {item.excerpt}
                        </p>
                      </button>
                      <div className="mt-2.5 flex items-center justify-end border-t border-gold/10 pt-2">
                        <QuickPlacePhotoButton memoryId={item.id} onUploaded={() => feedQuery.refetch()} />
                      </div>
                    </div>
                  );
                })
                )}

                <div className="flex items-center justify-between pt-2">
                  {offset > 0 && (
                    <button
                      type="button"
                      onClick={() => setOffset((o) => Math.max(0, o - 8))}
                      className="font-ui-label text-xs text-muted-blue hover:text-cream"
                    >
                      Previous
                    </button>
                  )}
                  {feedQuery.data?.hasMore && (
                    <button
                      type="button"
                      onClick={() => setOffset((o) => o + 8)}
                      className="ml-auto font-ui-label text-xs text-gold hover:underline"
                    >
                      Load more
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="border-t border-gold/15 px-5 py-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setDiscoverOpen(false);
                navigate('/archive');
              }}
              className="inline-flex items-center gap-1.5 font-ui-label text-xs text-gold hover:underline"
            >
              <Compass className="h-3.5 w-3.5" />
              Open full Memory Archive
            </button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};

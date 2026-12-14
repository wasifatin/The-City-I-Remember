import React, { useMemo } from 'react';
import { Award, Compass, Trees, X } from 'lucide-react';
import { useCity } from '@/context/CityContext';
import { useTreeSettingsQuery } from '@/lib/api/hooks';
import { saveTreeSettings } from '@/lib/api/phase45Api';

export const TreeListViewModal: React.FC = () => {
  const {
    treeListModalOpen,
    setTreeListModalOpen,
    user,
    buildings,
    selectBuildingByMemoryId,
    setTreeWalking,
    flyToDistrict,
  } = useCity();

  const treeSettingsQuery = useTreeSettingsQuery(user?.id ?? null);

  const treeMemories = useMemo(() => {
    if (!user) return [];
    return buildings
      .filter((b) => b.isOwner)
      .sort((a, b) => a.eventYear - b.eventYear);
  }, [buildings, user]);

  const branches = useMemo(() => {
    const map = new Map<string, typeof treeMemories>();
    for (const m of treeMemories) {
      const key = `${Math.floor(m.eventYear / 10) * 10}s`;
      const list = map.get(key) ?? [];
      list.push(m);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [treeMemories]);

  if (!treeListModalOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="My Memory Tree List View"
      className="fixed inset-0 z-40 flex items-center justify-center bg-midnight/80 px-4 backdrop-blur-md"
    >
      <div className="diary-panel paper-grain flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-gold/20 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Trees className="h-5 w-5 text-gold" />
            <h2 className="font-serif-editorial text-2xl text-cream">My Memory Tree</h2>
          </div>
          <button
            type="button"
            onClick={() => setTreeListModalOpen(false)}
            aria-label="Close Memory Tree list view"
            className="rounded-full border border-muted-blue/25 p-1.5 text-muted-blue hover:text-cream"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="diary-scroll flex-1 overflow-y-auto p-6 space-y-5">
          {user && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/20 bg-midnight/60 p-4">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-cream">
                <input
                  type="checkbox"
                  checked={treeSettingsQuery.data?.isPublic ?? false}
                  onChange={async (e) => {
                    await saveTreeSettings(user.id, { isPublic: e.target.checked });
                    await treeSettingsQuery.refetch();
                  }}
                  className="accent-gold"
                />
                <span>Make my tree visible in The Grove (public memories only)</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setTreeListModalOpen(false);
                  flyToDistrict('grove');
                  setTreeWalking(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-gold/45 bg-gold/15 px-3.5 py-1.5 font-ui-label text-xs text-cream"
              >
                <Compass className="h-3.5 w-3.5 text-gold" />
                Walk through my tree
              </button>
            </div>
          )}

          {branches.length === 0 ? (
            <p className="font-serif-editorial text-lg italic text-muted-blue">
              When you add memories to the city, branches and leaves sprout here gently by decade.
            </p>
          ) : (
            branches.map(([decade, items]) => (
              <div key={decade} className="space-y-2 border-b border-gold/15 pb-4">
                <h3 className="font-ui-label text-xs tracking-[0.16em] uppercase text-gold">
                  Branch: {decade} ({items.length})
                </h3>
                <div className="space-y-2">
                  {items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTreeListModalOpen(false);
                        selectBuildingByMemoryId(item.memoryId);
                      }}
                      className="diary-card flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-left hover:border-gold/50"
                    >
                      <span className="flex items-center gap-2 font-serif-editorial text-lg text-cream">
                        {item.isMilestone && (
                          <Award className="h-4 w-4 text-gold" aria-label="Milestone fruit" />
                        )}
                        {item.title}
                      </span>
                      <span className="font-ui-label text-xs text-muted-blue">
                        {item.eventYear}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

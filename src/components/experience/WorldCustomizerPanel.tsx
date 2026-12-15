import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eraser,
  Hand,
  Plus,
  RotateCcw,
  RotateCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  getPersonalPlotAnchors,
  WORLD_ELEMENT_CATALOG,
  type WorldElementGroup,
} from '@/config/expansionPlots';
import { useCity } from '@/context/CityContext';

const GROUP_TABS: Array<{ id: 'all' | WorldElementGroup; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'nature', label: 'Nature' },
  { id: 'lights', label: 'Lights & Water' },
  { id: 'places', label: 'Places' },
  { id: 'companions', label: 'Animals' },
];

export const WorldCustomizerPanel: React.FC = () => {
  const {
    user,
    route,
    createWizardOpen,
    customizerOpen,
    setCustomizerOpen,
    customizeMode,
    setCustomizeMode,
    starterPlot,
    customPlots,
    worldElements,
    buildings,
    selectedWorldItem,
    setSelectedWorldItem,
    addWorldElement,
    moveWorldItem,
    updateWorldElement,
    removeWorldElement,
    clearWholePlot,
    selectBuildingByMemoryId,
  } = useCity();

  const [group, setGroup] = useState<'all' | WorldElementGroup>('all');
  const [targetPlotId, setTargetPlotId] = useState<string>('starter-plot');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const anchors = useMemo(
    () => getPersonalPlotAnchors(starterPlot, customPlots),
    [starterPlot, customPlots]
  );

  const activeTargetId = anchors.some((a) => a.id === targetPlotId) ? targetPlotId : starterPlot.id;

  const filteredCatalog = useMemo(
    () =>
      group === 'all'
        ? WORLD_ELEMENT_CATALOG
        : WORLD_ELEMENT_CATALOG.filter((item) => item.group === group),
    [group]
  );

  const selectedElement =
    selectedWorldItem?.kind === 'element'
      ? worldElements.find((el) => el.id === selectedWorldItem.id) ?? null
      : null;

  const selectedPlot =
    selectedWorldItem?.kind === 'plot'
      ? selectedWorldItem.id === starterPlot.id
        ? starterPlot
        : customPlots.find((cp) => cp.id === selectedWorldItem.id) ?? null
      : null;

  const selectedBuildingItem =
    selectedWorldItem?.kind === 'building'
      ? buildings.find((b) => b.memoryId === selectedWorldItem.id) ?? null
      : null;

  if (!user || route !== '/' || createWizardOpen || !customizerOpen) return null;

  const handleClear = async (includeMemories: boolean) => {
    setClearing(true);
    try {
      await clearWholePlot({ includeMemories });
      setConfirmClearOpen(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.aside
        role="dialog"
        aria-modal="false"
        aria-label="Customize Plot and World Elements"
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 24 }}
        transition={{ duration: 0.24 }}
        className="diary-panel paper-grain fixed inset-y-20 right-4 z-30 flex w-[min(92vw,375px)] flex-col rounded-2xl shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-gold/20 px-4 py-3.5">
          <div>
            <p className="font-ui-label text-[10px] tracking-[0.18em] uppercase text-gold">
              Personal Mindmap Studio
            </p>
            <h2 className="font-serif-editorial text-2xl text-cream">Customize Plot</h2>
          </div>
          <button
            type="button"
            onClick={() => setCustomizerOpen(false)}
            aria-label="Close Customize Plot panel"
            className="rounded-full border border-muted-blue/25 p-1.5 text-muted-blue hover:border-gold/50 hover:text-cream"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drag-and-Drop Mode Switch */}
        <div className="border-b border-gold/15 px-4 py-3 space-y-2">
          <button
            type="button"
            aria-pressed={customizeMode}
            onClick={() => setCustomizeMode(!customizeMode)}
            className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
              customizeMode
                ? 'border-gold bg-gold/20 text-cream shadow-[0_0_16px_rgba(214,181,116,0.22)]'
                : 'border-muted-blue/30 bg-midnight/60 text-cream/85 hover:border-gold/45'
            }`}
          >
            <span className="flex items-center gap-2 font-ui-label text-xs font-medium">
              <Hand className="h-4 w-4 text-gold" />
              <span>Drag Elements Anywhere in 3D</span>
            </span>
            <span
              className={`rounded-full px-2 py-0.5 font-ui-label text-[10px] ${
                customizeMode ? 'bg-gold text-midnight font-semibold' : 'bg-slate-deep text-muted-blue'
              }`}
            >
              {customizeMode ? 'ON' : 'OFF'}
            </span>
          </button>
          <p className="text-[11px] leading-relaxed text-muted-blue">
            {customizeMode
              ? 'Drag any placed tree, lantern, landmark, animal, building, or mindmap plot across the canvas.'
              : 'Turn Drag Mode ON to reposition items smoothly on the 3D plot, or add new elements below.'}
          </p>
        </div>

        <div className="diary-scroll flex-1 overflow-y-auto px-4 py-3 space-y-4">
          {/* Selected Item Position / Rotate / Resize Controls */}
          {(selectedElement || selectedPlot || selectedBuildingItem) && (
            <div className="rounded-xl border border-gold/35 bg-midnight/75 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-ui-label text-[11px] uppercase tracking-wider text-gold">
                  {selectedElement
                    ? WORLD_ELEMENT_CATALOG.find((c) => c.kind === selectedElement.kind)?.label ??
                      selectedElement.kind
                    : selectedPlot
                      ? `Plot · ${selectedPlot.name}`
                      : `Building · ${selectedBuildingItem?.title}`}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedWorldItem(null)}
                  className="text-[11px] text-muted-blue hover:text-cream"
                >
                  Done
                </button>
              </div>

              {/* Accessible Nudge Pad (mirrors 3D drag) */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1" aria-label="Move item position">
                  <button
                    type="button"
                    aria-label="Move left"
                    onClick={() => {
                      if (selectedElement) {
                        moveWorldItem('element', selectedElement.id, selectedElement.x - 0.8, selectedElement.z);
                      } else if (selectedPlot) {
                        moveWorldItem('plot', selectedPlot.id, selectedPlot.centerX - 1.5, selectedPlot.centerZ);
                      } else if (selectedBuildingItem) {
                        moveWorldItem('building', selectedBuildingItem.memoryId, selectedBuildingItem.posX - 0.8, selectedBuildingItem.posZ);
                      }
                    }}
                    className="rounded-lg border border-muted-blue/30 p-1.5 text-cream hover:border-gold/50"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move up"
                    onClick={() => {
                      if (selectedElement) {
                        moveWorldItem('element', selectedElement.id, selectedElement.x, selectedElement.z - 0.8);
                      } else if (selectedPlot) {
                        moveWorldItem('plot', selectedPlot.id, selectedPlot.centerX, selectedPlot.centerZ - 1.5);
                      } else if (selectedBuildingItem) {
                        moveWorldItem('building', selectedBuildingItem.memoryId, selectedBuildingItem.posX, selectedBuildingItem.posZ - 0.8);
                      }
                    }}
                    className="rounded-lg border border-muted-blue/30 p-1.5 text-cream hover:border-gold/50"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    onClick={() => {
                      if (selectedElement) {
                        moveWorldItem('element', selectedElement.id, selectedElement.x, selectedElement.z + 0.8);
                      } else if (selectedPlot) {
                        moveWorldItem('plot', selectedPlot.id, selectedPlot.centerX, selectedPlot.centerZ + 1.5);
                      } else if (selectedBuildingItem) {
                        moveWorldItem('building', selectedBuildingItem.memoryId, selectedBuildingItem.posX, selectedBuildingItem.posZ + 0.8);
                      }
                    }}
                    className="rounded-lg border border-muted-blue/30 p-1.5 text-cream hover:border-gold/50"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move right"
                    onClick={() => {
                      if (selectedElement) {
                        moveWorldItem('element', selectedElement.id, selectedElement.x + 0.8, selectedElement.z);
                      } else if (selectedPlot) {
                        moveWorldItem('plot', selectedPlot.id, selectedPlot.centerX + 1.5, selectedPlot.centerZ);
                      } else if (selectedBuildingItem) {
                        moveWorldItem('building', selectedBuildingItem.memoryId, selectedBuildingItem.posX + 0.8, selectedBuildingItem.posZ);
                      }
                    }}
                    className="rounded-lg border border-muted-blue/30 p-1.5 text-cream hover:border-gold/50"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {selectedElement && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Rotate left"
                      onClick={() =>
                        updateWorldElement(selectedElement.id, {
                          rotation: selectedElement.rotation - Math.PI / 4,
                        })
                      }
                      className="rounded-lg border border-muted-blue/30 p-1.5 text-cream hover:border-gold/50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Rotate right"
                      onClick={() =>
                        updateWorldElement(selectedElement.id, {
                          rotation: selectedElement.rotation + Math.PI / 4,
                        })
                      }
                      className="rounded-lg border border-muted-blue/30 p-1.5 text-cream hover:border-gold/50"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateWorldElement(selectedElement.id, {
                          scale: selectedElement.scale >= 1.3 ? 0.8 : Number((selectedElement.scale + 0.25).toFixed(2)),
                        })
                      }
                      className="rounded-lg border border-muted-blue/30 px-2 py-1 font-ui-label text-[10px] text-cream hover:border-gold/50"
                    >
                      {selectedElement.scale.toFixed(1)}x
                    </button>
                    <button
                      type="button"
                      aria-label="Remove element"
                      onClick={() => removeWorldElement(selectedElement.id)}
                      className="rounded-lg border border-muted-blue/30 p-1.5 text-muted-blue hover:border-gold hover:text-gold"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {selectedBuildingItem && (
                  <button
                    type="button"
                    onClick={() => selectBuildingByMemoryId(selectedBuildingItem.memoryId)}
                    className="rounded-full border border-gold/45 px-2.5 py-1 font-ui-label text-[11px] text-gold hover:bg-gold/15"
                  >
                    Open Story
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Target Plot Selector & Category Filter */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="customizer-target-plot" className="font-ui-label text-[11px] text-muted-blue">
                Place new items onto
              </label>
              <select
                id="customizer-target-plot"
                value={activeTargetId}
                onChange={(e) => setTargetPlotId(e.target.value)}
                className="rounded-lg border border-gold/25 bg-midnight/85 px-2.5 py-1 text-xs text-cream"
              >
                {anchors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1">
              {GROUP_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setGroup(t.id)}
                  className={`rounded-full px-2.5 py-1 font-ui-label text-[10px] transition ${
                    group === t.id
                      ? 'border border-gold/60 bg-gold/20 text-cream'
                      : 'border border-muted-blue/20 text-muted-blue hover:text-cream'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Element Catalog Grid */}
          <div className="grid grid-cols-2 gap-2">
            {filteredCatalog.map((item) => (
              <button
                key={item.kind}
                type="button"
                onClick={() => addWorldElement(item.kind, activeTargetId)}
                className="diary-card flex flex-col justify-between rounded-xl p-2.5 text-left transition hover:border-gold/55"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-ui-label text-xs font-medium text-cream">{item.label}</span>
                  <Plus className="h-3.5 w-3.5 shrink-0 text-gold" />
                </div>
                <p className="mt-1 text-[10px] leading-snug text-muted-blue">{item.description}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Clear Whole Plot / Restart From Beginning */}
        <div className="border-t border-gold/20 px-4 py-3 space-y-2">
          {!confirmClearOpen ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted-blue">
                {worldElements.length} placed · {customPlots.length + 1} plot
                {customPlots.length === 0 ? '' : 's'}
              </span>
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-muted-blue/35 px-3 py-1.5 font-ui-label text-xs text-cream/90 transition hover:border-gold/60 hover:text-gold"
              >
                <Eraser className="h-3.5 w-3.5 text-gold" />
                <span>Clear Whole Plot</span>
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-gold/40 bg-midnight/85 p-3 space-y-2">
              <p className="font-ui-label text-xs text-cream flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-gold" />
                Restart back to 1 empty starter plot?
              </p>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => void handleClear(false)}
                  className="w-full rounded-lg border border-gold/45 bg-gold/15 px-3 py-1.5 font-ui-label text-[11px] text-cream hover:bg-gold/25 disabled:opacity-50"
                >
                  {clearing ? 'Resetting…' : 'Clear Elements, Plots & Bridges (Keep Stories)'}
                </button>
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => void handleClear(true)}
                  className="w-full rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-1.5 font-ui-label text-[11px] text-cream hover:bg-red-500/25 disabled:opacity-50"
                >
                  {clearing ? 'Resetting…' : 'Clear Everything & Start Completely Fresh'}
                </button>
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => setConfirmClearOpen(false)}
                  className="text-[11px] text-muted-blue hover:text-cream pt-0.5"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.aside>
    </AnimatePresence>
  );
};

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Database,
  Download,
  Eraser,
  GripVertical,
  Hand,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  filterWorldElementCatalog,
  getAllPlotAnchors,
  getPersonalPlotAnchors,
  getWorldElementCatalogItem,
  getWorldStorageLocationInfo,
  WORLD_ELEMENT_CATALOG,
  type WorldElementGroup,
} from '@/config/expansionPlots';
import { useCity } from '@/context/CityContext';

const GROUP_TABS: Array<{ id: 'all' | WorldElementGroup; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'houses', label: 'Houses' },
  { id: 'places', label: 'Places' },
  { id: 'nature', label: 'Nature' },
  { id: 'transport', label: 'Vehicles' },
  { id: 'lights', label: 'Lights & Props' },
  { id: 'companions', label: 'People & Pets' },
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
    customBridges,
    worldElements,
    buildingPositions,
    sceneTransforms,
    buildings,
    selectedWorldItem,
    setSelectedWorldItem,
    addWorldElement,
    moveWorldItem,
    updateWorldElement,
    updateSceneTransform,
    resetSceneTransform,
    removeWorldElement,
    clearWholePlot,
    selectBuildingByMemoryId,
  } = useCity();

  const [group, setGroup] = useState<'all' | WorldElementGroup>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [targetPlotId, setTargetPlotId] = useState<string>('starter-plot');
  const [storageOpen, setStorageOpen] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [resetError, setResetError] = useState('');
  const [clearing, setClearing] = useState(false);

  const anchors = useMemo(
    () => (user ? getPersonalPlotAnchors(starterPlot, customPlots) : getAllPlotAnchors(customPlots)),
    [user, starterPlot, customPlots]
  );

  const activeTargetId = anchors.some((a) => a.id === targetPlotId)
    ? targetPlotId
    : anchors[0]?.id ?? starterPlot.id;

  const filteredCatalog = useMemo(
    () => filterWorldElementCatalog(group, searchQuery),
    [group, searchQuery]
  );

  const storageInfo = useMemo(() => getWorldStorageLocationInfo(user?.id), [user?.id]);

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

  const selectedSceneTransform =
    selectedWorldItem?.kind === 'scene' ? sceneTransforms[selectedWorldItem.id] ?? null : null;

  if (route !== '/' || !customizerOpen || createWizardOpen) return null;

  const stepPos = 0.8;
  const activePos = selectedElement
    ? {
        x: selectedElement.x,
        z: selectedElement.z,
        name: getWorldElementCatalogItem(selectedElement.kind)?.label ?? selectedElement.kind,
      }
    : selectedPlot
      ? { x: selectedPlot.centerX, z: selectedPlot.centerZ, name: selectedPlot.name }
      : selectedBuildingItem
        ? { x: selectedBuildingItem.posX, z: selectedBuildingItem.posZ, name: selectedBuildingItem.title }
        : selectedWorldItem?.kind === 'scene'
          ? {
              x: selectedSceneTransform?.x ?? selectedWorldItem.x ?? 0,
              z: selectedSceneTransform?.z ?? selectedWorldItem.z ?? 0,
              name: selectedWorldItem.label ?? selectedWorldItem.id,
            }
          : null;

  const handleClear = async (includeMemories: boolean) => {
    setClearing(true);
    try {
      setResetError('');
      await clearWholePlot({ includeMemories });
      setConfirmClearOpen(false);
    } catch (error) {
      setResetError(error instanceof Error ? error.message : 'Reset failed. Please retry.');
    } finally {
      setClearing(false);
    }
  };

  const buildLayoutExport = () =>
    JSON.stringify(
      {
        version: 3,
        storageKey: storageInfo.localKey,
        cloudTable: storageInfo.cloudTable,
        registeredElementsCount: WORLD_ELEMENT_CATALOG.length,
        starterPlot,
        customPlots,
        customBridges,
        worldElements,
        buildingPositions,
        sceneTransforms,
      },
      null,
      2
    );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(buildLayoutExport());
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      /* ignore clipboard refusal */
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([buildLayoutExport()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `city-layout-${storageInfo.scope}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AnimatePresence>
      <motion.aside
        key="world-customizer-panel"
        role="dialog"
        aria-label="Customize Plot and City Elements"
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 24 }}
        transition={{ duration: 0.22 }}
        className="diary-panel bg-midnight/95 backdrop-blur-xl pointer-events-auto fixed bottom-2 left-2 right-2 top-auto max-h-[56dvh] z-40 flex flex-col overflow-hidden rounded-2xl shadow-2xl sm:left-auto sm:right-4 sm:top-20 sm:bottom-4 sm:max-h-none sm:w-[400px]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gold/20 px-4 py-3">
          <div>
            <p className="font-ui-label text-[10px] uppercase tracking-[0.2em] text-gold">
              City Builder Menu Bar · {WORLD_ELEMENT_CATALOG.length} Elements
            </p>
            <h2 className="font-serif-editorial text-lg text-cream">
              Customize Plot &amp; City Palette
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCustomizerOpen(false)}
            aria-label="Close customize plot dialog"
            className="rounded-full border border-muted-blue/30 p-1.5 text-muted-blue hover:border-gold/50 hover:text-cream"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="diary-scroll flex-1 overflow-y-auto px-4 py-3 space-y-3">
          {/* Free Drag / Edit Mode Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCustomizeMode(!customizeMode)}
              aria-pressed={customizeMode}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-ui-label text-xs transition ${
                customizeMode
                  ? 'border-gold bg-gold/20 text-gold shadow-sm'
                  : 'border-muted-blue/30 text-cream/85 hover:border-gold/50 hover:text-gold'
              }`}
            >
              <Hand className="h-3.5 w-3.5" />
              <span>{customizeMode ? 'Free Drag Mode: ON' : 'Enable Free 3D Dragging'}</span>
            </button>

            <button
              type="button"
              onClick={() => setStorageOpen((v) => !v)}
              aria-expanded={storageOpen}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gold/30 bg-midnight/60 px-2.5 py-2 font-ui-label text-[11px] text-cream/90 hover:border-gold/60 hover:text-gold"
              title="See where your city elements & custom positions are stored"
            >
              <Database className="h-3.5 w-3.5 text-gold" />
              <span>Storage</span>
            </button>
          </div>

          <p className="text-[11px] leading-snug text-muted-blue">
            Drag any element card straight onto the 3D map, click to spawn on a zone, or drag any placed element, house, or building freely in 3D.
          </p>

          {/* Storage Inspector Card (shows exactly where elements & layouts are saved) */}
          {storageOpen && (
            <div className="rounded-xl border border-gold/35 bg-midnight/85 p-3 space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-ui-label text-xs font-medium text-gold flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5" />
                  Where Your City Elements Are Saved
                </span>
                <span className="rounded-full border border-gold/30 px-2 py-0.5 font-ui-label text-[10px] text-cream/90">
                  {user ? 'Local + Cloud' : 'Local Browser'}
                </span>
              </div>
              <div className="space-y-1 text-muted-blue leading-relaxed">
                <p>
                  <strong className="text-cream">Catalog Definition:</strong>{' '}
                  <code className="text-gold/90">src/config/worldElementsRegistry.ts</code> ({WORLD_ELEMENT_CATALOG.length} saved 3D models &amp; props)
                </p>
                <p>
                  <strong className="text-cream">Local Layout Key:</strong>{' '}
                  <code className="break-all text-gold/90">{storageInfo.localKey}</code>
                </p>
                <p>
                  <strong className="text-cream">Cloud Table:</strong>{' '}
                  {storageInfo.cloudTable ? (
                    <code className="text-gold/90">public.{storageInfo.cloudTable}</code>
                  ) : (
                    <span>Sign in to mirror to Supabase <code className="text-gold/80">user_world_layouts</code></span>
                  )}
                </p>
                <p>
                  <strong className="text-cream">Saved State:</strong>{' '}
                  {worldElements.length} placed elements, {Object.keys(buildingPositions).length} moved buildings, {Object.keys(sceneTransforms).length} moved scene items, {customPlots.length + 1} plot(s).
                </p>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleCopyJson()}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-gold/35 bg-gold/10 py-1.5 font-ui-label text-[10px] text-cream hover:bg-gold/20"
                >
                  {copiedJson ? <Check className="h-3 w-3 text-gold" /> : <Copy className="h-3 w-3 text-gold" />}
                  <span>{copiedJson ? 'Copied JSON' : 'Copy Saved JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-gold/35 bg-gold/10 py-1.5 font-ui-label text-[10px] text-cream hover:bg-gold/20"
                >
                  <Download className="h-3 w-3 text-gold" />
                  <span>Export .json</span>
                </button>
              </div>
            </div>
          )}

          {/* Selected Item Position / Rotate / Scale Editor */}
          {selectedWorldItem && activePos && (
            <div className="rounded-xl border border-gold/35 bg-midnight/75 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-ui-label text-[10px] uppercase tracking-wider text-gold">
                    Selected {selectedWorldItem.kind}
                  </p>
                  <p className="truncate text-xs font-medium text-cream">{activePos.name}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-ui-label text-[10px] text-muted-blue">
                    ({activePos.x.toFixed(1)}, {activePos.z.toFixed(1)})
                  </span>
                  <button
                    type="button"
                    aria-label="Deselect item"
                    onClick={() => setSelectedWorldItem(null)}
                    className="rounded-full p-0.5 text-muted-blue hover:text-cream"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* D-pad & Transform actions */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Move left"
                    onClick={() =>
                      moveWorldItem(
                        selectedWorldItem.kind,
                        selectedWorldItem.id,
                        activePos.x - stepPos,
                        activePos.z
                      )
                    }
                    className="rounded-lg border border-muted-blue/30 p-1.5 text-cream hover:border-gold/50"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move up"
                    onClick={() =>
                      moveWorldItem(
                        selectedWorldItem.kind,
                        selectedWorldItem.id,
                        activePos.x,
                        activePos.z - stepPos
                      )
                    }
                    className="rounded-lg border border-muted-blue/30 p-1.5 text-cream hover:border-gold/50"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    onClick={() =>
                      moveWorldItem(
                        selectedWorldItem.kind,
                        selectedWorldItem.id,
                        activePos.x,
                        activePos.z + stepPos
                      )
                    }
                    className="rounded-lg border border-muted-blue/30 p-1.5 text-cream hover:border-gold/50"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move right"
                    onClick={() =>
                      moveWorldItem(
                        selectedWorldItem.kind,
                        selectedWorldItem.id,
                        activePos.x + stepPos,
                        activePos.z
                      )
                    }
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
                          scale:
                            selectedElement.scale >= 1.5
                              ? 0.75
                              : Number((selectedElement.scale + 0.25).toFixed(2)),
                        })
                      }
                      className="rounded-lg border border-muted-blue/30 px-2 py-1 font-ui-label text-[10px] text-cream hover:border-gold/50"
                    >
                      {selectedElement.scale.toFixed(1)}x
                    </button>
                    <button
                      type="button"
                      aria-label="Duplicate element"
                      title="Duplicate nearby"
                      onClick={() =>
                        addWorldElement(selectedElement.kind, undefined, {
                          x: selectedElement.x + 1.2,
                          z: selectedElement.z + 1.2,
                        })
                      }
                      className="rounded-lg border border-muted-blue/30 p-1.5 text-cream hover:border-gold/50"
                    >
                      <Copy className="h-3.5 w-3.5" />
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

                {selectedWorldItem.kind === 'scene' && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Rotate left"
                      onClick={() =>
                        updateSceneTransform(selectedWorldItem.id, {
                          x: activePos.x,
                          z: activePos.z,
                          rotation: (selectedSceneTransform?.rotation ?? 0) - Math.PI / 4,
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
                        updateSceneTransform(selectedWorldItem.id, {
                          x: activePos.x,
                          z: activePos.z,
                          rotation: (selectedSceneTransform?.rotation ?? 0) + Math.PI / 4,
                        })
                      }
                      className="rounded-lg border border-muted-blue/30 p-1.5 text-cream hover:border-gold/50"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cur = selectedSceneTransform?.scale ?? 1;
                        const next = cur >= 1.5 ? 0.75 : Number((cur + 0.25).toFixed(2));
                        updateSceneTransform(selectedWorldItem.id, {
                          x: activePos.x,
                          z: activePos.z,
                          scale: next,
                        });
                      }}
                      className="rounded-lg border border-muted-blue/30 px-2 py-1 font-ui-label text-[10px] text-cream hover:border-gold/50"
                    >
                      {(selectedSceneTransform?.scale ?? 1).toFixed(1)}x
                    </button>
                    <button
                      type="button"
                      aria-label="Reset scene item position"
                      title="Reset to default position"
                      onClick={() => resetSceneTransform(selectedWorldItem.id)}
                      className="rounded-lg border border-muted-blue/30 px-2 py-1 font-ui-label text-[10px] text-muted-blue hover:border-gold/50 hover:text-gold"
                    >
                      Reset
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

              {/* Fine X / Z Position Sliders for free precision editing */}
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <label className="flex flex-col gap-0.5 text-[10px] text-muted-blue">
                  <span>X: {activePos.x.toFixed(1)}</span>
                  <input
                    type="range"
                    aria-label="Adjust X position"
                    min={-48}
                    max={48}
                    step={0.25}
                    value={Math.max(-48, Math.min(48, activePos.x))}
                    onChange={(e) =>
                      moveWorldItem(
                        selectedWorldItem.kind,
                        selectedWorldItem.id,
                        Number(e.target.value),
                        activePos.z
                      )
                    }
                    className="accent-gold"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-[10px] text-muted-blue">
                  <span>Z: {activePos.z.toFixed(1)}</span>
                  <input
                    type="range"
                    aria-label="Adjust Z position"
                    min={-48}
                    max={48}
                    step={0.25}
                    value={Math.max(-48, Math.min(48, activePos.z))}
                    onChange={(e) =>
                      moveWorldItem(
                        selectedWorldItem.kind,
                        selectedWorldItem.id,
                        activePos.x,
                        Number(e.target.value)
                      )
                    }
                    className="accent-gold"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Target Plot Selector, Search & Category Filter */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="customizer-target-plot" className="font-ui-label text-[11px] text-muted-blue">
                Click-add zone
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

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-blue" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search houses, Zhiguli cars, station, trees..."
                aria-label="Search city elements"
                className="w-full rounded-xl border border-gold/25 bg-midnight/80 py-1.5 pl-8 pr-3 text-xs text-cream placeholder:text-muted-blue/70 focus:border-gold/60 focus:outline-none"
              />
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

          {/* Draggable + Clickable Element Catalog Grid */}
          <div className="grid grid-cols-2 gap-2">
            {filteredCatalog.map((item) => (
              <div
                key={item.kind}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-city-element', item.kind);
                  e.dataTransfer.setData('text/plain', item.kind);
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                className="diary-card group flex flex-col justify-between rounded-xl transition hover:border-gold/60 cursor-grab active:cursor-grabbing"
              >
                <button
                  type="button"
                  onClick={() => addWorldElement(item.kind, activeTargetId)}
                  className="flex flex-col justify-between p-2.5 text-left w-full h-full"
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="font-ui-label text-xs font-medium text-cream leading-tight">
                      {item.label}
                    </span>
                    <span className="flex items-center gap-0.5 shrink-0 text-gold">
                      <GripVertical className="h-3 w-3 opacity-60 group-hover:opacity-100" aria-hidden="true" />
                      <Plus className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] leading-snug text-muted-blue">{item.description}</p>
                </button>
              </div>
            ))}
          </div>
          {filteredCatalog.length === 0 && (
            <p className="py-4 text-center text-xs text-muted-blue">
              No elements match &ldquo;{searchQuery}&rdquo;.
            </p>
          )}
        </div>

        {/* Clear Whole Plot / Restart From Beginning */}
        <div className="border-t border-gold/20 px-4 py-3 space-y-2">
          {confirmClearOpen && resetError && <p role="alert">{resetError}</p>}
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

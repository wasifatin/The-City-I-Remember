import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Compass, MapPinPlus, Sparkles, Trash2, Waypoints, X } from 'lucide-react';
import {
  BASE_CITY_BRIDGES,
  EXPANSION_SITE_PRESETS,
  getAllPlotAnchors,
  getPersonalPlotAnchors,
  PLOT_THEME_PALETTES,
  suggestNextMindmapPlotPosition,
  type BridgeStyle,
} from '@/config/expansionPlots';
import { useCity } from '@/context/CityContext';

export const PlotsAndBridgesModal: React.FC = () => {
  const {
    user,
    plotsModalOpen,
    setPlotsModalOpen,
    starterPlot,
    renameStarterPlot,
    customPlots,
    customBridges,
    createCustomPlot,
    removeCustomPlot,
    connectPlotsWithBridge,
    removeCustomBridge,
    flyToPlot,
    setCustomizerOpen,
  } = useCity();

  const isPersonalMindmap = Boolean(user);
  const [tab, setTab] = useState<'plot' | 'bridge'>('plot');

  const availablePresets = useMemo(() => {
    const takenIds = new Set(customPlots.map((p) => p.id));
    return EXPANSION_SITE_PRESETS.filter((s) => !takenIds.has(s.id));
  }, [customPlots]);

  const [selectedSiteId, setSelectedSiteId] = useState<string>(
    EXPANSION_SITE_PRESETS[0].id
  );
  const [plotName, setPlotName] = useState<string>(() =>
    user ? 'Memory Chapter II' : EXPANSION_SITE_PRESETS[0].defaultName
  );
  const [plotSubtitle, setPlotSubtitle] = useState<string>(() =>
    user ? 'A new branch on your personal mindmap' : EXPANSION_SITE_PRESETS[0].subtitle
  );
  const [plotRadius, setPlotRadius] = useState<number>(6.2);
  const [paletteId, setPaletteId] = useState<string>(PLOT_THEME_PALETTES[0].id);
  const [autoBridgeTo, setAutoBridgeTo] = useState<string>(user ? 'starter-plot' : 'grove');
  const [newBridgeStyle, setNewBridgeStyle] = useState<BridgeStyle>('stone');

  const allAnchors = useMemo(
    () =>
      isPersonalMindmap
        ? getPersonalPlotAnchors(starterPlot, customPlots)
        : getAllPlotAnchors(customPlots),
    [isPersonalMindmap, starterPlot, customPlots]
  );
  const [fromPlotId, setFromPlotId] = useState<string>(
    isPersonalMindmap ? starterPlot.id : 'quiet-gardens'
  );
  const [toPlotId, setToPlotId] = useState<string>(
    isPersonalMindmap ? starterPlot.id : 'grove'
  );
  const [connectStyle, setConnectStyle] = useState<BridgeStyle>('stone');
  const [notice, setNotice] = useState<string | null>(null);

  const effectiveFromId = allAnchors.some((a) => a.id === fromPlotId)
    ? fromPlotId
    : allAnchors[0]?.id ?? '';
  const effectiveToId = allAnchors.some((a) => a.id === toPlotId)
    ? toPlotId
    : allAnchors[allAnchors.length > 1 ? 1 : 0]?.id ?? '';
  const effectiveAutoBridgeTo =
    autoBridgeTo === 'none' || allAnchors.some((a) => a.id === autoBridgeTo)
      ? autoBridgeTo
      : allAnchors[0]?.id ?? 'none';

  const handleSelectPreset = (siteId: string) => {
    setSelectedSiteId(siteId);
    const found = EXPANSION_SITE_PRESETS.find((s) => s.id === siteId);
    if (found) {
      setPlotName(found.defaultName);
      setPlotSubtitle(found.subtitle);
      const hasDefaultTarget = allAnchors.some((a) => a.id === found.defaultBridgeTo);
      setAutoBridgeTo(hasDefaultTarget ? found.defaultBridgeTo : allAnchors[0]?.id ?? 'none');
    }
  };

  const handleCreatePlot = (e: React.FormEvent) => {
    e.preventDefault();
    const palette =
      PLOT_THEME_PALETTES.find((p) => p.id === paletteId) ?? PLOT_THEME_PALETTES[0];

    if (isPersonalMindmap) {
      const pos = suggestNextMindmapPlotPosition(starterPlot, customPlots);
      const created = createCustomPlot({
        name: plotName,
        subtitle: plotSubtitle,
        centerX: pos.centerX,
        centerZ: pos.centerZ,
        radius: plotRadius,
        accentColor: palette.accent,
        lightColor: palette.light,
        autoBridgeTo: effectiveAutoBridgeTo === 'none' ? undefined : effectiveAutoBridgeTo,
        bridgeStyle: newBridgeStyle,
      });

      setNotice(`"${created.name}" joined your mindmap canvas.`);
      setFromPlotId(starterPlot.id);
      setToPlotId(created.id);
      setPlotName(`Mindmap Plot ${customPlots.length + 2}`);
      return;
    }

    const preset = EXPANSION_SITE_PRESETS.find((s) => s.id === selectedSiteId);
    const centerX = preset
      ? preset.centerX
      : Number((Math.cos(customPlots.length * 1.1) * 32).toFixed(1));
    const centerZ = preset ? preset.centerZ : Number((34 + customPlots.length * 6).toFixed(1));

    const created = createCustomPlot({
      siteId: preset ? preset.id : undefined,
      name: plotName,
      subtitle: plotSubtitle,
      centerX,
      centerZ,
      radius: preset?.radius ?? 5.6,
      accentColor: palette.accent,
      lightColor: palette.light,
      autoBridgeTo: effectiveAutoBridgeTo === 'none' ? undefined : effectiveAutoBridgeTo,
      bridgeStyle: newBridgeStyle,
    });

    setNotice(`"${created.name}" rose from the harbor water.`);
    setFromPlotId(created.id);
    setToPlotId(effectiveAutoBridgeTo === 'none' ? 'grove' : effectiveAutoBridgeTo);

    const nextFree = availablePresets.find((s) => s.id !== created.id);
    if (nextFree) {
      setSelectedSiteId(nextFree.id);
      setPlotName(nextFree.defaultName);
      setPlotSubtitle(nextFree.subtitle);
    }
  };

  const handleBuildBridge = (e: React.FormEvent) => {
    e.preventDefault();
    if (effectiveFromId === effectiveToId) {
      setNotice('Please choose two different plots to connect.');
      return;
    }
    const created = connectPlotsWithBridge(effectiveFromId, effectiveToId, connectStyle);
    if (!created) {
      setNotice('Select valid plots to span an arched bridge.');
      return;
    }
    const nameA = allAnchors.find((a) => a.id === effectiveFromId)?.name ?? effectiveFromId;
    const nameB = allAnchors.find((a) => a.id === effectiveToId)?.name ?? effectiveToId;
    setNotice(`Built a bridge connecting ${nameA} and ${nameB}.`);
  };

  return (
    <AnimatePresence>
      {plotsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create new plots and connect bridges"
          className="fixed inset-0 z-45 flex items-center justify-center bg-midnight/75 p-4 backdrop-blur-sm"
          onClick={() => setPlotsModalOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.24 }}
            onClick={(e) => e.stopPropagation()}
            className="diary-panel paper-grain flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-gold/20 px-6 py-4">
              <div>
                <p className="font-ui-label text-[10px] tracking-[0.18em] uppercase text-gold">
                  Harbor Architecture
                </p>
                <h2 className="font-serif-editorial text-2xl text-cream">
                  New Plots &amp; Connecting Bridges
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPlotsModalOpen(false)}
                aria-label="Close Plots and Bridges dialog"
                className="rounded-full border border-muted-blue/25 p-1.5 text-muted-blue hover:border-gold/50 hover:text-cream"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-2 border-b border-gold/15 px-6 py-2.5">
              <button
                type="button"
                onClick={() => {
                  setTab('plot');
                  setNotice(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-ui-label text-xs transition ${
                  tab === 'plot'
                    ? 'border border-gold/55 bg-gold/18 text-cream'
                    : 'text-muted-blue hover:text-cream'
                }`}
              >
                <MapPinPlus className="h-3.5 w-3.5 text-gold" />
                Create New Plot
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('bridge');
                  setNotice(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-ui-label text-xs transition ${
                  tab === 'bridge'
                    ? 'border border-gold/55 bg-gold/18 text-cream'
                    : 'text-muted-blue hover:text-cream'
                }`}
              >
                <Waypoints className="h-3.5 w-3.5 text-gold" />
                Connect with Bridge
              </button>
            </div>

            <div className="diary-scroll flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {notice && (
                <p
                  role="status"
                  className="rounded-xl border border-gold/35 bg-gold/12 px-3.5 py-2 text-xs text-cream"
                >
                  {notice}
                </p>
              )}

              {tab === 'plot' ? (
                <form onSubmit={handleCreatePlot} className="space-y-4">
                  {isPersonalMindmap ? (
                    <div className="rounded-xl border border-gold/25 bg-midnight/60 p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="starter-plot-name"
                          className="font-ui-label text-[11px] uppercase tracking-wider text-gold"
                        >
                          Starting Plot Name
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setPlotsModalOpen(false);
                            setCustomizerOpen(true);
                          }}
                          className="font-ui-label text-[11px] text-gold hover:underline"
                        >
                          Add elements / Clear plot →
                        </button>
                      </div>
                      <input
                        id="starter-plot-name"
                        type="text"
                        maxLength={48}
                        value={starterPlot.name}
                        onChange={(e) => renameStarterPlot({ name: e.target.value })}
                        className="w-full rounded-lg border border-gold/25 bg-midnight/85 px-3 py-1.5 text-xs text-cream"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <label
                        htmlFor="expansion-site-select"
                        className="block font-ui-label text-xs text-muted-blue"
                      >
                        Waterfront Expansion Site
                      </label>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {EXPANSION_SITE_PRESETS.map((site) => {
                          const alreadyPlaced = customPlots.some((p) => p.id === site.id);
                          const selected = selectedSiteId === site.id;
                          return (
                            <button
                              key={site.id}
                              type="button"
                              disabled={alreadyPlaced}
                              onClick={() => handleSelectPreset(site.id)}
                              className={`rounded-xl border px-3 py-2.5 text-left transition ${
                                alreadyPlaced
                                  ? 'border-muted-blue/15 bg-midnight/30 opacity-45 cursor-not-allowed'
                                  : selected
                                    ? 'border-gold bg-gold/16 text-cream'
                                    : 'border-muted-blue/25 bg-midnight/50 text-cream/85 hover:border-gold/45'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-ui-label text-xs font-medium">
                                  {site.defaultName}
                                </span>
                                {alreadyPlaced && (
                                  <span className="font-ui-label text-[10px] text-gold">Built</span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] text-muted-blue">{site.subtitle}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="new-plot-name"
                        className="block font-ui-label text-xs text-muted-blue"
                      >
                        Plot Name
                      </label>
                      <input
                        id="new-plot-name"
                        type="text"
                        required
                        maxLength={48}
                        value={plotName}
                        onChange={(e) => setPlotName(e.target.value)}
                        placeholder="e.g. Banyan Courtyard"
                        className="mt-1 w-full rounded-xl border border-gold/25 bg-midnight/80 px-3 py-2 text-xs text-cream"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="new-plot-palette"
                        className="block font-ui-label text-xs text-muted-blue"
                      >
                        Lantern Mood
                      </label>
                      <select
                        id="new-plot-palette"
                        value={paletteId}
                        onChange={(e) => setPaletteId(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-gold/25 bg-midnight/80 px-3 py-2 text-xs text-cream"
                      >
                        {PLOT_THEME_PALETTES.map((pal) => (
                          <option key={pal.id} value={pal.id}>
                            {pal.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="auto-bridge-select"
                        className="block font-ui-label text-xs text-muted-blue"
                      >
                        Link Immediately With Bridge To
                      </label>
                      <select
                        id="auto-bridge-select"
                        value={effectiveAutoBridgeTo}
                        onChange={(e) => setAutoBridgeTo(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-gold/25 bg-midnight/80 px-3 py-2 text-xs text-cream"
                      >
                        <option value="none">Leave as quiet island (connect later)</option>
                        {allAnchors.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="new-plot-bridge-style"
                        className="block font-ui-label text-xs text-muted-blue"
                      >
                        Bridge Material
                      </label>
                      <select
                        id="new-plot-bridge-style"
                        value={newBridgeStyle}
                        onChange={(e) => setNewBridgeStyle(e.target.value as BridgeStyle)}
                        className="mt-1 w-full rounded-xl border border-gold/25 bg-midnight/80 px-3 py-2 text-xs text-cream"
                      >
                        <option value="stone">Arched Cobblestone Bridge</option>
                        <option value="lantern-wood">Timber &amp; Brass Lantern Bridge</option>
                      </select>
                    </div>
                  </div>

                  {isPersonalMindmap && (
                    <div>
                      <label
                        htmlFor="new-plot-size"
                        className="block font-ui-label text-xs text-muted-blue"
                      >
                        Plot Size
                      </label>
                      <select
                        id="new-plot-size"
                        value={String(plotRadius)}
                        onChange={(e) => setPlotRadius(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl border border-gold/25 bg-midnight/80 px-3 py-2 text-xs text-cream"
                      >
                        <option value="5.2">Compact Plot</option>
                        <option value="6.2">Standard Plot</option>
                        <option value="8.0">Spacious Plaza Plot</option>
                      </select>
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      className="inline-flex min-h-10 items-center gap-2 rounded-full border border-gold/60 bg-gold/20 px-5 py-2 font-ui-label text-xs font-medium text-cream hover:bg-gold/30"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-gold" />
                      <span>
                        {isPersonalMindmap ? 'Create Mindmap Plot' : 'Create Waterfront Plot'}
                      </span>
                    </button>
                  </div>

                  {customPlots.length > 0 && (
                    <div className="space-y-2 border-t border-gold/15 pt-4">
                      <p className="font-ui-label text-[11px] uppercase tracking-wider text-gold">
                        Created Harbor Plots ({customPlots.length})
                      </p>
                      <div className="space-y-2">
                        {customPlots.map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-muted-blue/25 bg-midnight/50 px-3 py-2"
                          >
                            <div>
                              <p className="font-serif-editorial text-base text-cream">{p.name}</p>
                              <p className="text-[11px] text-muted-blue">{p.subtitle}</p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  flyToPlot(p.id);
                                  setPlotsModalOpen(false);
                                }}
                                aria-label={`Fly to ${p.name}`}
                                className="rounded-full border border-gold/35 px-2.5 py-1 font-ui-label text-[11px] text-cream hover:bg-gold/15"
                              >
                                <Compass className="h-3 w-3 inline mr-1 text-gold" />
                                Visit
                              </button>
                              <button
                                type="button"
                                onClick={() => removeCustomPlot(p.id)}
                                aria-label={`Remove ${p.name}`}
                                className="rounded-full p-1.5 text-muted-blue hover:text-gold"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </form>
              ) : (
                <form onSubmit={handleBuildBridge} className="space-y-4">
                  <p className="text-xs leading-relaxed text-muted-blue">
                    {isPersonalMindmap
                      ? 'Connect any two plots in your mindmap with an arched bridge. Dragging a plot later stretches connected bridges automatically.'
                      : `All ${BASE_CITY_BRIDGES.length} neighborhood stone bridges connect the main districts, Memory Plaza, and The Grove. Span additional arched bridges between any two plots below—walkers and cyclists will begin crossing right away.`}
                  </p>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="bridge-from-plot"
                        className="block font-ui-label text-xs text-muted-blue"
                      >
                        From Plot
                      </label>
                      <select
                        id="bridge-from-plot"
                        value={effectiveFromId}
                        onChange={(e) => setFromPlotId(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-gold/25 bg-midnight/80 px-3 py-2 text-xs text-cream"
                      >
                        {allAnchors.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="bridge-to-plot"
                        className="block font-ui-label text-xs text-muted-blue"
                      >
                        To Plot
                      </label>
                      <select
                        id="bridge-to-plot"
                        value={effectiveToId}
                        onChange={(e) => setToPlotId(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-gold/25 bg-midnight/80 px-3 py-2 text-xs text-cream"
                      >
                        {allAnchors.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="bridge-style-select"
                      className="block font-ui-label text-xs text-muted-blue"
                    >
                      Bridge Architecture
                    </label>
                    <select
                      id="bridge-style-select"
                      value={connectStyle}
                      onChange={(e) => setConnectStyle(e.target.value as BridgeStyle)}
                      className="mt-1 w-full rounded-xl border border-gold/25 bg-midnight/80 px-3 py-2 text-xs text-cream"
                    >
                      <option value="stone">Arched Cobblestone Masonry Bridge</option>
                      <option value="lantern-wood">Timber Promenade with Brass Lanterns</option>
                    </select>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex min-h-10 items-center gap-2 rounded-full border border-gold/60 bg-gold/20 px-5 py-2 font-ui-label text-xs font-medium text-cream hover:bg-gold/30"
                    >
                      <Waypoints className="h-3.5 w-3.5 text-gold" />
                      <span>Build Bridge</span>
                    </button>
                  </div>

                  {customBridges.length > 0 && (
                    <div className="space-y-2 border-t border-gold/15 pt-4">
                      <p className="font-ui-label text-[11px] uppercase tracking-wider text-gold">
                        Custom Bridges ({customBridges.length})
                      </p>
                      <div className="space-y-2">
                        {customBridges.map((br) => {
                          const a =
                            allAnchors.find((x) => x.id === br.fromPlotId)?.name ?? br.fromPlotId;
                          const b =
                            allAnchors.find((x) => x.id === br.toPlotId)?.name ?? br.toPlotId;
                          return (
                            <div
                              key={br.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-muted-blue/25 bg-midnight/50 px-3 py-2 text-xs"
                            >
                              <span className="text-cream/90">
                                {a} ↔ {b}
                              </span>
                              <button
                                type="button"
                                onClick={() => removeCustomBridge(br.id)}
                                aria-label={`Remove bridge between ${a} and ${b}`}
                                className="rounded-full p-1.5 text-muted-blue hover:text-gold"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </form>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

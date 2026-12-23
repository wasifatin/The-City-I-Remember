import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import {
  ArrowLeft,
  Bookmark,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Edit3,
  Flag,
  Layers,
  Lock,
  Lightbulb,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { PhotoAlbumBook } from '@/components/common/PhotoAlbumBook';
import { DISTRICT_BY_ID } from '@/config/cityDistricts';
import { getElementMemoryRecord } from '@/data/elementMemories';
import { BUILDING_OPTIONS } from '@/config/memoryCatalog';
import { useCity } from '@/context/CityContext';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';
import {
  addElementMemoryNote,
  attachPhotoToMemory,
  deleteOwnMemory,
  removePhotoFromMemory,
  submitMemoryReport,
  updateOwnMemory,
} from '@/lib/api/cityApi';
import { processMemoryPhotograph } from '@/lib/imageProcessor';
import { useMemoryDetailQuery } from '@/lib/api/hooks';
import {
  addMemoryChapter,
  deleteMemoryChapter,
  markUnfinishedCompleted,
} from '@/lib/api/phase45Api';
import type { BuildingType, MemoryPrivacy } from '@/lib/api/types';

export const StoryPanel: React.FC = () => {
  const {
    route,
    navigate,
    user,
    openAuthModal,
    selectedMemoryId,
    selectBuildingByMemoryId,
    focusCanvas,
    savedIds,
    toggleSaveForMemory,
    justBuiltMemoryId,
    clearJustBuilt,
    openCreateWizard,
    invalidateCityData,
    connectedMemories,
    echoBannerVisible,
    echoBackId,
    echoNotice,
    triggerEcho,
    returnFromEcho,
    themeMode,
    buildings,
    elementLights,
    toggleElementLight,
  } = useCity();

  const reducedMotion = useReducedMotionPreference();
  const memoryQuery = useMemoryDetailQuery(selectedMemoryId, user?.id ?? null);

  const panelRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onResize = () => setIsMobileViewport(window.innerWidth < 640);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Needs gentle review');
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editStory, setEditStory] = useState('');
  const [editYear, setEditYear] = useState(2020);
  const [editPrivacy, setEditPrivacy] = useState<MemoryPrivacy>('anonymous');
  const [editBuildingType, setEditBuildingType] = useState<BuildingType>('house');
  const [ownerBusy, setOwnerBusy] = useState(false);
  const [ownerNotice, setOwnerNotice] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);

  // Phase 5B Unfinished Chapter form
  const [chapterOpen, setChapterOpen] = useState(false);
  const [chapterTitle, setChapterTitle] = useState('');
  const [chapterText, setChapterText] = useState('');

  // Shared Element / Place Recollection Note state
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteNotice, setNoteNotice] = useState<string | null>(null);

  const closePanel = React.useCallback(() => {
    clearJustBuilt();
    selectBuildingByMemoryId(null);
    window.setTimeout(() => focusCanvas(), 30);
  }, [clearJustBuilt, selectBuildingByMemoryId, focusCanvas]);

  useEffect(() => {
    setMobileExpanded(false);
    setReportOpen(false);
    setReportNotice(null);
    setCopiedLink(false);
    setIsEditing(false);
    setConfirmDeleteOpen(false);
    setOwnerNotice(null);
    setPhotoNotice(null);
    setNoteOpen(false);
    setNoteTitle('');
    setNoteText('');
    setNoteNotice(null);
    setChapterOpen(false);
    setChapterTitle('');
    setChapterText('');
  }, [selectedMemoryId]);

  useEffect(() => {
    const m = memoryQuery.data;
    if (!m) return;
    setEditTitle(m.title);
    setEditStory(m.story);
    setEditYear(m.eventYear);
    setEditPrivacy(m.privacy);
    setEditBuildingType(m.buildingType);
  }, [memoryQuery.data]);

  useEffect(() => {
    if (!selectedMemoryId) return undefined;
    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isEditing) {
          setIsEditing(false);
          return;
        }
        closePanel();
        return;
      }

      if (e.key !== 'Tab' || !panelRef.current) return;
      const focusables = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedMemoryId, isEditing, closePanel]);

  const handleMobileDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y < -60 || info.velocity.y < -300) {
      setMobileExpanded(true);
    } else if (info.offset.y > 110 || info.velocity.y > 420) {
      if (mobileExpanded) setMobileExpanded(false);
      else closePanel();
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemoryId) return;
    if (!user) {
      openAuthModal({ type: 'report', memoryId: selectedMemoryId });
      return;
    }
    try {
      const result = await submitMemoryReport(
        { memoryId: selectedMemoryId, reason: reportReason },
        user.id
      );
      setReportNotice(result.message);
      setReportOpen(false);
    } catch (err) {
      setReportNotice(err instanceof Error ? err.message : 'Unable to send report right now.');
    }
  };

  const handleCopyShareLink = async () => {
    if (typeof window === 'undefined') return;
    try {
      const mem = memoryQuery.data;
      const shareUrl =
        mem && mem.privacy !== 'private'
          ? `${window.location.origin}/memory/${encodeURIComponent(mem.id)}`
          : window.location.href;
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !memoryQuery.data) return;
    setOwnerBusy(true);
    setOwnerNotice(null);
    try {
      const res = await updateOwnMemory(
        {
          memoryId: memoryQuery.data.id,
          title: editTitle,
          story: editStory,
          eventYear: editYear,
          privacy: editPrivacy,
          buildingType: editBuildingType,
        },
        user
      );
      await invalidateCityData(memoryQuery.data.id);
      setIsEditing(false);
      setOwnerNotice(
        res.status === 'pending'
          ? 'Your changes were saved and are awaiting review.'
          : 'Your changes have been kept.'
      );
    } catch (err) {
      setOwnerNotice(err instanceof Error ? err.message : 'Could not update memory right now.');
    } finally {
      setOwnerBusy(false);
    }
  };

  const handleDeleteMemory = async () => {
    if (!user || !memoryQuery.data) return;
    setOwnerBusy(true);
    try {
      await deleteOwnMemory(memoryQuery.data.id, user.id);
      await invalidateCityData();
      closePanel();
    } catch (err) {
      setOwnerNotice(err instanceof Error ? err.message : 'Could not remove memory right now.');
      setOwnerBusy(false);
    }
  };

  const handleAddChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !memoryQuery.data || !chapterTitle.trim() || !chapterText.trim()) return;
    setOwnerBusy(true);
    try {
      await addMemoryChapter(memoryQuery.data.id, chapterTitle, chapterText, user);
      setChapterTitle('');
      setChapterText('');
      setChapterOpen(false);
      await invalidateCityData(memoryQuery.data.id);
      await memoryQuery.refetch();
      setOwnerNotice('A new stone layer rose on this building.');
    } finally {
      setOwnerBusy(false);
    }
  };

  const handlePlacePhotosPicked = async (files: FileList | File[]) => {
    const fileArr = Array.from(files);
    if (fileArr.length === 0 || !memoryQuery.data) return;
    if (!user) {
      openAuthModal({ type: 'photo', memoryId: memoryQuery.data.id });
      return;
    }
    setPhotoBusy(true);
    setPhotoNotice(null);
    let added = 0;
    try {
      for (const file of fileArr) {
        const processed = await processMemoryPhotograph(file);
        await attachPhotoToMemory(memoryQuery.data.id, user, {
          blob: processed.blob,
          dataUrl: processed.dataUrl,
        });
        added += 1;
      }
      await invalidateCityData(memoryQuery.data.id);
      await memoryQuery.refetch();
      setPhotoNotice(
        added === 1
          ? 'Photograph placed inside this keepsake album.'
          : `${added} photographs added to this keepsake album.`
      );
    } catch (err) {
      setPhotoNotice(err instanceof Error ? err.message : 'Could not attach photograph.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const lineContainerVariants = {
    hidden: {},
    visible: {
      transition: { staggerChildren: reducedMotion ? 0 : 0.075 },
    },
  };

  const lineItemVariants = {
    hidden: { opacity: reducedMotion ? 1 : 0, y: reducedMotion ? 0 : 10 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: reducedMotion ? 0.01 : 0.36, ease: [0.22, 1, 0.36, 1] as const },
    },
  };

  const memory = memoryQuery.data;
  const district = memory ? DISTRICT_BY_ID[memory.districtId] : null;
  const needsSensitiveNote =
    memory && (memory.category === 'loss' || memory.districtId === 'forgotten-station');
  const isSaved = selectedMemoryId ? savedIds.includes(selectedMemoryId) : false;
  const showJustBuiltBanner = Boolean(memory && justBuiltMemoryId === memory.id);

  return (
    <AnimatePresence>
      {selectedMemoryId && (
        <motion.aside
          key={selectedMemoryId}
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="story-panel-title"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, x: 28, y: 18 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 24, y: 16 }}
          transition={{ duration: reducedMotion ? 0.01 : 0.32, ease: [0.22, 1, 0.36, 1] }}
          drag={isMobileViewport ? 'y' : false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={0.18}
          onDragEnd={handleMobileDragEnd}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className={`diary-panel paper-grain fixed inset-x-0 bottom-0 z-35 flex flex-col rounded-t-3xl transition-[height] duration-300 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:top-6 sm:h-auto sm:w-[440px] sm:rounded-2xl ${
            mobileExpanded ? 'h-[94vh]' : 'h-[72vh] sm:h-auto'
          }`}
        >
          <div className="flex justify-center pt-3 pb-1 sm:hidden">
            <button
              type="button"
              onClick={() => setMobileExpanded((v) => !v)}
              aria-label={mobileExpanded ? 'Collapse story sheet' : 'Expand story sheet'}
              className="h-1.5 w-12 rounded-full bg-gold/40"
            />
          </div>

          {memoryQuery.isPending && (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="h-2.5 w-2.5 animate-pulse rounded-full bg-gold" />
              <p
                id="story-panel-title"
                className="mt-4 font-serif-editorial text-xl italic text-cream/85"
              >
                Opening the pages…
              </p>
              <button
                type="button"
                ref={closeButtonRef}
                onClick={closePanel}
                className="mt-6 rounded-full border border-muted-blue/30 px-4 py-1.5 font-ui-label text-xs text-muted-blue hover:text-cream"
              >
                Close
              </button>
            </div>
          )}

          {memoryQuery.isError && !memoryQuery.isPending && (() => {
            const msg = memoryQuery.error instanceof Error ? memoryQuery.error.message : '';
            const isGoneOrPrivate = /not found|private|not currently visible|resting/i.test(msg);
            return (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <p id="story-panel-title" className="font-serif-editorial text-2xl text-cream">
                  {isGoneOrPrivate
                    ? 'This memory has returned to its owner or gently left the city.'
                    : 'The city is quiet right now. Try again?'}
                </p>
                <p className="mt-2 max-w-xs text-xs text-muted-blue">
                  {isGoneOrPrivate
                    ? 'When a storyteller removes a memory or sets it to private, its building disappears at once.'
                    : 'Check your connection and ask the harbor again.'}
                </p>
                <div className="mt-5 flex items-center gap-3">
                  {!isGoneOrPrivate && (
                    <button
                      type="button"
                      onClick={() => memoryQuery.refetch()}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-gold/50 bg-gold/15 px-4 py-2 font-ui-label text-xs text-cream hover:bg-gold/25"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Try again
                    </button>
                  )}
                  <button
                    type="button"
                    ref={closeButtonRef}
                    onClick={closePanel}
                    className="min-h-11 rounded-full border border-muted-blue/30 px-4 py-2 font-ui-label text-xs text-muted-blue hover:text-cream"
                  >
                    {isGoneOrPrivate ? 'Explore other stories' : 'Return'}
                  </button>
                </div>
              </div>
            );
          })()}

          {memory && district && (
            <>
              {/* Echo Resonance Banner + Back Breadcrumb */}
              {echoBannerVisible && (
                <div className="flex items-center justify-between gap-2 border-b border-lavender/30 bg-lavender/12 px-6 py-2.5">
                  <span className="font-serif-editorial text-base italic text-cream">
                    Someone else felt this too.
                  </span>
                  {echoBackId && (
                    <button
                      type="button"
                      onClick={returnFromEcho}
                      className="inline-flex items-center gap-1 font-ui-label text-xs text-gold hover:underline"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      Back
                    </button>
                  )}
                </div>
              )}

              {/* Post-creation Celebration Banner */}
              {showJustBuiltBanner && (
                <div className="border-b border-gold/25 bg-gold/12 px-6 py-3">
                  <p className="font-serif-editorial text-lg text-gold">
                    Your memory has a home now.
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyShareLink}
                      className="inline-flex items-center gap-1.5 rounded-full border border-gold/45 bg-midnight/60 px-3 py-1 font-ui-label text-xs text-cream hover:bg-gold/20"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-3 w-3 text-gold" />
                          Link copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 text-gold" />
                          Copy shareable link
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearJustBuilt();
                        openCreateWizard();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-muted-blue/30 bg-midnight/45 px-3 py-1 font-ui-label text-xs text-cream/90 hover:border-gold/45"
                    >
                      <Plus className="h-3 w-3 text-gold" />
                      Create another
                    </button>
                  </div>
                </div>
              )}

              {/* Header */}
              <div className="flex items-start justify-between gap-4 border-b border-gold/20 px-6 pt-4 pb-4 sm:pt-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-ui-label text-[11px] tracking-[0.18em] uppercase text-gold">
                      {district.name}
                    </p>
                    {route === '/archive' && (
                      <button
                        type="button"
                        onClick={() => {
                          navigate('/');
                          selectBuildingByMemoryId(memory.id);
                        }}
                        className="inline-flex items-center gap-1 font-ui-label text-[11px] text-gold hover:underline"
                      >
                        <Compass className="h-3 w-3" />
                        See it in the city
                      </button>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 font-ui-label text-[11px] capitalize text-gold">
                      {memory.category}
                    </span>
                    <span className="font-ui-label text-xs text-muted-blue">
                      {memory.eventYear}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-muted-blue/25 px-2.5 py-0.5 font-ui-label text-[11px] capitalize text-muted-blue">
                      {memory.privacy !== 'public' ? (
                        <Lock className="h-3 w-3 text-lavender" />
                      ) : (
                        <UserCheck className="h-3 w-3 text-gold/80" />
                      )}
                      {memory.privacy}
                    </span>
                    {memory.status === 'pending' && (
                      <span className="rounded-full border border-lavender/40 bg-lavender/10 px-2.5 py-0.5 font-ui-label text-[11px] text-lavender">
                        Awaiting review
                      </span>
                    )}
                    {memory.kind === 'unfinished' && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-lavender/40 bg-lavender/12 px-2.5 py-0.5 font-ui-label text-[11px] text-lavender">
                        <Layers className="h-3 w-3" />
                        {memory.constructionStage === 5
                          ? 'Completed'
                          : `Still becoming · Stage ${memory.constructionStage ?? 0}/5`}
                      </span>
                    )}
                  </div>

                  <h2
                    id="story-panel-title"
                    className="mt-3 font-serif-editorial text-3xl font-medium leading-tight text-cream"
                  >
                    {memory.title}
                  </h2>

                  <p className="mt-1.5 font-ui-label text-xs text-muted-blue">
                    Kept by{' '}
                    <span className="text-cream/85">
                      {memory.privacy === 'anonymous' ? 'A visitor' : memory.authorDisplayName}
                    </span>
                  </p>
                </div>

                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={closePanel}
                  aria-label="Close diary panel"
                  className="shrink-0 rounded-full border border-muted-blue/25 p-2 text-muted-blue transition hover:border-gold/55 hover:text-cream"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Per-building or lamplight/store interactive Light Switch */}
              {(() => {
                const targetBuilding = buildings.find((b) => b.memoryId === memory.id);
                const elemRecord = getElementMemoryRecord(memory.id);
                const lightTargetId = targetBuilding?.id ?? elemRecord?.lightControlId;
                if (!lightTargetId) return null;
                const storedLit = elementLights[lightTargetId];
                const isLit = storedLit !== undefined ? storedLit : themeMode === 'dark';
                const lightLabel = targetBuilding
                  ? targetBuilding.buildingType === 'cafe'
                    ? 'Store'
                    : targetBuilding.buildingType
                  : elemRecord?.section === 'lamplights'
                    ? 'Lamplight'
                    : 'Store light';
                return (
                  <div className="flex items-center justify-between border-b border-gold/15 bg-gold/5 px-6 py-2">
                    <span className="font-ui-label text-[11px] capitalize text-muted-blue">
                      Element lights ({lightLabel})
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleElementLight(lightTargetId)}
                      aria-pressed={isLit}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 font-ui-label text-xs transition ${
                        isLit
                          ? 'border-gold bg-gold/20 text-cream shadow-[0_0_12px_rgba(214,181,116,0.22)]'
                          : 'border-muted-blue/30 bg-midnight/50 text-muted-blue hover:border-gold/45 hover:text-cream'
                      }`}
                    >
                      <Lightbulb className={`h-3.5 w-3.5 ${isLit ? 'text-gold' : 'text-muted-blue'}`} />
                      <span>{isLit ? 'Lights: On (Switch Off)' : 'Lights: Off (Turn On)'}</span>
                    </button>
                  </div>
                );
              })()}

              {isEditing ? (
                <form
                  onSubmit={handleSaveEdit}
                  className="diary-scroll flex-1 overflow-y-auto px-6 py-5 space-y-4"
                >
                  <p className="font-serif-editorial text-xl text-cream">Refine your memory</p>
                  <div>
                    <label htmlFor="edit-title" className="block font-ui-label text-xs text-muted-blue">
                      Title
                    </label>
                    <input
                      id="edit-title"
                      type="text"
                      maxLength={80}
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-gold/30 bg-midnight/75 px-3.5 py-2.5 font-serif-editorial text-xl text-cream"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-story" className="block font-ui-label text-xs text-muted-blue">
                      Story
                    </label>
                    <textarea
                      id="edit-story"
                      rows={6}
                      required
                      value={editStory}
                      onChange={(e) => setEditStory(e.target.value)}
                      className="diary-ruled mt-1 w-full rounded-xl border border-gold/30 bg-midnight/75 px-3.5 py-2.5 font-serif-editorial text-lg leading-7 text-cream"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="edit-year" className="block font-ui-label text-xs text-muted-blue">
                        Year
                      </label>
                      <input
                        id="edit-year"
                        type="number"
                        min={1950}
                        max={new Date().getFullYear()}
                        value={editYear}
                        onChange={(e) => setEditYear(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl border border-muted-blue/30 bg-midnight/75 px-3 py-2 text-xs text-cream"
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-privacy" className="block font-ui-label text-xs text-muted-blue">
                        Visibility
                      </label>
                      <select
                        id="edit-privacy"
                        value={editPrivacy}
                        onChange={(e) => setEditPrivacy(e.target.value as MemoryPrivacy)}
                        className="mt-1 w-full rounded-xl border border-muted-blue/30 bg-midnight/75 px-3 py-2 text-xs text-cream"
                      >
                        <option value="anonymous">Anonymous</option>
                        <option value="public">Public</option>
                        <option value="private">Private</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="edit-building" className="block font-ui-label text-xs text-muted-blue">
                      Building style
                    </label>
                    <select
                      id="edit-building"
                      value={editBuildingType}
                      onChange={(e) => setEditBuildingType(e.target.value as BuildingType)}
                      className="mt-1 w-full rounded-xl border border-muted-blue/30 bg-midnight/75 px-3 py-2 text-xs text-cream"
                    >
                      {BUILDING_OPTIONS.map((opt) => (
                        <option key={opt.type} value={opt.type}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {ownerNotice && <p className="text-xs text-gold">{ownerNotice}</p>}

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="rounded-full px-4 py-2 font-ui-label text-xs text-muted-blue hover:text-cream"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={ownerBusy}
                      className="rounded-full border border-gold/60 bg-gold/20 px-5 py-2 font-ui-label text-xs font-medium text-cream hover:bg-gold/30 disabled:opacity-50"
                    >
                      {ownerBusy ? 'Saving…' : 'Save changes'}
                    </button>
                  </div>
                </form>
              ) : (
                <motion.div
                  variants={lineContainerVariants}
                  initial="hidden"
                  animate="visible"
                  className="diary-scroll diary-ruled flex-1 overflow-y-auto px-6 py-5 space-y-5"
                >
                  {needsSensitiveNote && (
                    <motion.div
                      variants={lineItemVariants}
                      className="rounded-xl border border-muted-blue/30 bg-midnight/65 px-4 py-3 text-xs leading-relaxed text-muted-blue"
                    >
                      {district.visualTheme.sensitiveNote ??
                        'If this story touches something heavy, take your time.'}
                    </motion.div>
                  )}

                  <motion.div variants={lineItemVariants}>
                    <PhotoAlbumBook
                      title={memory.title}
                      media={memory.media}
                      uploading={photoBusy}
                      uploadNotice={photoNotice}
                      onUploadFiles={handlePlacePhotosPicked}
                      canRemove={(med) =>
                        Boolean(
                          user && (memory.isOwner || med.id.startsWith(`med-${user.id.slice(0, 8)}`))
                        )
                      }
                      onRemove={async (mediaId) => {
                        if (!user) return;
                        await removePhotoFromMemory(memory.id, mediaId, user);
                        await invalidateCityData(memory.id);
                        await memoryQuery.refetch();
                      }}
                    />
                  </motion.div>

                  <motion.div
                    variants={lineItemVariants}
                    className="max-w-[60ch] space-y-3 font-serif-editorial text-[19px] leading-[1.78] text-cream/95"
                  >
                    {memory.story.split('\n').map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))}
                  </motion.div>

                  {memory.emotionTags.length > 0 && (
                    <motion.div
                      variants={lineItemVariants}
                      className="flex flex-wrap items-center gap-2 pt-1"
                    >
                      {memory.emotionTags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-muted-blue/25 bg-midnight/50 px-2.5 py-0.5 font-ui-label text-[11px] capitalize text-muted-blue"
                        >
                          {tag}
                        </span>
                      ))}
                    </motion.div>
                  )}

                  {/* Shared Memory Notes Section for every element (lamps, mosque, train, places) */}
                  {memory.kind !== 'unfinished' && (
                    <motion.div
                      variants={lineItemVariants}
                      className="border-t border-gold/20 pt-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-ui-label text-xs tracking-[0.14em] uppercase text-gold">
                          Shared memories here ({(memory.chapters ?? []).length})
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            if (!user) {
                              openAuthModal({ type: 'photo', memoryId: memory.id });
                              return;
                            }
                            setNoteOpen((prev) => !prev);
                          }}
                          className="inline-flex min-h-8 items-center gap-1 rounded-full border border-gold/45 bg-gold/12 px-3 py-1 font-ui-label text-xs text-cream hover:bg-gold/22"
                        >
                          <Plus className="h-3.5 w-3.5 text-gold" />
                          <span>Add memory</span>
                        </button>
                      </div>

                      {noteNotice && (
                        <p role="status" className="text-xs text-gold">
                          {noteNotice}
                        </p>
                      )}

                      {noteOpen && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (!user) return;
                            try {
                              await addElementMemoryNote(memory.id, user, {
                                title: noteTitle,
                                text: noteText,
                              });
                              setNoteTitle('');
                              setNoteText('');
                              setNoteOpen(false);
                              setNoteNotice('Your memory was placed gently in this archive.');
                              await invalidateCityData(memory.id);
                              await memoryQuery.refetch();
                            } catch (err) {
                              setNoteNotice(
                                err instanceof Error ? err.message : 'Unable to save note.'
                              );
                            }
                          }}
                          className="rounded-xl border border-gold/25 bg-midnight/60 p-3.5 space-y-2.5"
                        >
                          <input
                            type="text"
                            required
                            maxLength={80}
                            value={noteTitle}
                            onChange={(e) => setNoteTitle(e.target.value)}
                            placeholder="Title for your memory here"
                            aria-label="Title for your memory note"
                            className="w-full rounded-lg border border-gold/25 bg-midnight/85 px-3 py-2 text-xs text-cream placeholder:text-muted-blue/60"
                          />
                          <textarea
                            required
                            rows={3}
                            maxLength={1200}
                            value={noteText}
                            onChange={(e) => setNoteText(e.target.value)}
                            placeholder="What happened to you beside this lamplight, station, tree, or courtyard?"
                            aria-label="Memory note text"
                            className="w-full rounded-lg border border-gold/25 bg-midnight/85 px-3 py-2 font-serif-editorial text-base text-cream placeholder:text-muted-blue/60"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setNoteOpen(false)}
                              className="px-3 py-1 font-ui-label text-xs text-muted-blue hover:text-cream"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="rounded-full border border-gold/55 bg-gold/20 px-4 py-1.5 font-ui-label text-xs text-cream hover:bg-gold/30"
                            >
                              Keep memory
                            </button>
                          </div>
                        </form>
                      )}

                      {(memory.chapters ?? []).length > 0 && (
                        <div className="space-y-2.5 border-l border-gold/30 pl-3.5">
                          {(memory.chapters ?? []).map((note) => (
                            <div
                              key={note.id}
                              className="rounded-xl border border-muted-blue/20 bg-midnight/50 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-serif-editorial text-lg text-cream">
                                  {note.title}
                                </span>
                                <span className="font-ui-label text-[10px] text-muted-blue">
                                  {new Date(note.createdAt).toLocaleDateString()}
                                </span>
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-cream/85">
                                {note.text}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {/* Phase 5B Unfinished Building Chapters Timeline */}
                  {memory.kind === 'unfinished' && (
                    <motion.div
                      variants={lineItemVariants}
                      className="border-t border-lavender/25 pt-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-ui-label text-xs tracking-[0.14em] uppercase text-lavender">
                          Chapters still becoming
                        </p>
                        {memory.isOwner && memory.constructionStage !== 5 && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!user) return;
                              await markUnfinishedCompleted(memory.id, user);
                              await invalidateCityData(memory.id);
                              await memoryQuery.refetch();
                              setOwnerNotice('Its final lantern is lit—this promise is marked completed.');
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-gold/45 px-2.5 py-1 font-ui-label text-[11px] text-gold hover:bg-gold/15"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Mark as completed
                          </button>
                        )}
                      </div>

                      <div className="space-y-2.5 border-l border-lavender/35 pl-4">
                        {(memory.chapters ?? []).map((ch) => (
                          <div key={ch.id} className="rounded-xl border border-muted-blue/20 bg-midnight/55 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-serif-editorial text-lg text-cream">
                                {ch.chapterNumber}. {ch.title}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="font-ui-label text-[10px] text-muted-blue">
                                  {new Date(ch.createdAt).toLocaleDateString()}
                                </span>
                                {memory.isOwner && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!user) return;
                                      await deleteMemoryChapter(ch.id, memory.id, user);
                                      await memoryQuery.refetch();
                                    }}
                                    aria-label={`Delete chapter ${ch.title}`}
                                    className="text-muted-blue hover:text-cream"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-cream/85">{ch.text}</p>
                          </div>
                        ))}
                      </div>

                      {memory.isOwner && (
                        <>
                          {chapterOpen ? (
                            <form
                              onSubmit={handleAddChapter}
                              className="rounded-xl border border-lavender/35 bg-midnight/75 p-3.5 space-y-2.5"
                            >
                              <input
                                type="text"
                                required
                                value={chapterTitle}
                                onChange={(e) => setChapterTitle(e.target.value)}
                                placeholder="Chapter title..."
                                className="w-full rounded-lg border border-muted-blue/25 bg-slate-deep px-3 py-1.5 text-xs text-cream"
                              />
                              <textarea
                                rows={2}
                                required
                                value={chapterText}
                                onChange={(e) => setChapterText(e.target.value)}
                                placeholder="What shifted or moved forward?"
                                className="w-full rounded-lg border border-muted-blue/25 bg-slate-deep px-3 py-1.5 text-xs text-cream"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setChapterOpen(false)}
                                  className="px-2.5 py-1 text-xs text-muted-blue"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  disabled={ownerBusy}
                                  className="rounded-full border border-gold/50 bg-gold/20 px-3.5 py-1 text-xs text-cream"
                                >
                                  Add stone layer
                                </button>
                              </div>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setChapterOpen(true)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-lavender/45 px-3.5 py-1.5 font-ui-label text-xs text-lavender hover:bg-lavender/12"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Add a chapter
                            </button>
                          )}
                        </>
                      )}
                    </motion.div>
                  )}

                  {/* Phase 5A: Echoes of the Same Feeling */}
                  <motion.div variants={lineItemVariants} className="border-t border-gold/15 pt-4 space-y-3">
                    <button
                      type="button"
                      onClick={() => triggerEcho(memory.id)}
                      className="flex w-full items-center justify-between rounded-xl border border-gold/35 bg-gold/12 px-4 py-3 text-left transition hover:border-gold/65 hover:bg-gold/18"
                    >
                      <span className="flex items-center gap-2 font-ui-label text-xs font-medium text-cream">
                        <Sparkles className="h-4 w-4 text-gold" />
                        Show me someone who felt the same way
                      </span>
                      <Compass className="h-4 w-4 text-gold/80" />
                    </button>

                    {echoNotice && (
                      <p className="text-xs italic text-muted-blue">{echoNotice}</p>
                    )}

                    {/* Phase 5A: Connected Stories (Constellation) */}
                    {connectedMemories.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <p className="font-ui-label text-[11px] tracking-[0.14em] uppercase text-gold">
                          Connected stories
                        </p>
                        {connectedMemories.map((conn) => (
                          <button
                            key={conn.relatedMemoryId}
                            type="button"
                            onClick={() => {
                              if (route !== '/') navigate('/');
                              selectBuildingByMemoryId(conn.relatedMemoryId);
                            }}
                            className="w-full rounded-xl border border-muted-blue/20 bg-midnight/55 p-3 text-left transition hover:border-gold/45"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-serif-editorial text-base text-cream">
                                {conn.title}
                              </span>
                              <span className="font-ui-label text-[11px] text-gold">
                                {conn.eventYear}
                              </span>
                            </div>
                            <p className="mt-0.5 font-ui-label text-[11px] text-muted-blue">
                              {DISTRICT_BY_ID[conn.districtId]?.name} · {conn.reason}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </motion.div>

                  {confirmDeleteOpen && (
                    <div className="rounded-xl border border-gold/35 bg-midnight/85 p-4 space-y-3">
                      <p className="font-serif-editorial text-lg text-cream">
                        Remove this memory from the city? The building will disappear.
                      </p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOpen(false)}
                          className="px-3 py-1.5 text-xs text-muted-blue hover:text-cream"
                        >
                          Keep it
                        </button>
                        <button
                          type="button"
                          disabled={ownerBusy}
                          onClick={handleDeleteMemory}
                          className="rounded-full border border-gold/55 bg-gold/20 px-4 py-1.5 text-xs text-cream hover:bg-gold/35"
                        >
                          {ownerBusy ? 'Removing…' : 'Remove memory'}
                        </button>
                      </div>
                    </div>
                  )}

                  {reportOpen && (
                    <form
                      onSubmit={handleReportSubmit}
                      className="rounded-xl border border-muted-blue/30 bg-midnight/85 p-4 space-y-3"
                    >
                      <p className="font-ui-label text-xs font-medium text-cream">
                        Report a concern
                      </p>
                      <select
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value)}
                        aria-label="Reason for report"
                        className="w-full rounded-lg border border-muted-blue/30 bg-slate-deep px-3 py-2 text-xs text-cream"
                      >
                        <option>Needs gentle review</option>
                        <option>Contains personal identifying details</option>
                        <option>Disrespectful or harmful language</option>
                        <option>Spam or out of place</option>
                      </select>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReportOpen(false)}
                          className="px-3 py-1.5 text-xs text-muted-blue hover:text-cream"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="rounded-lg border border-gold/40 bg-gold/15 px-3.5 py-1.5 text-xs text-cream hover:bg-gold/25"
                        >
                          Submit note
                        </button>
                      </div>
                    </form>
                  )}

                  {(reportNotice || ownerNotice) && (
                    <p className="rounded-xl border border-gold/25 bg-midnight/75 px-3.5 py-2.5 text-xs text-gold">
                      {ownerNotice ?? reportNotice}
                    </p>
                  )}
                </motion.div>
              )}

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gold/20 px-6 py-3.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleSaveForMemory(memory.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-ui-label text-xs transition ${
                      isSaved
                        ? 'border-gold/65 bg-gold/20 text-cream'
                        : 'border-muted-blue/30 text-cream/85 hover:border-gold/45'
                    }`}
                  >
                    <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-gold text-gold' : ''}`} />
                    <span>{isSaved ? 'Saved' : 'Save'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    aria-label="Copy link to this memory"
                    className="inline-flex items-center gap-1.5 rounded-full border border-muted-blue/25 px-3 py-1.5 font-ui-label text-xs text-muted-blue transition hover:border-gold/40 hover:text-cream"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-gold" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Share</span>
                      </>
                    )}
                  </button>
                </div>

                {memory.isOwner ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditing((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-gold/35 px-3 py-1.5 font-ui-label text-xs text-gold hover:bg-gold/15"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-muted-blue/30 px-3 py-1.5 font-ui-label text-xs text-muted-blue hover:border-gold/45 hover:text-cream"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) {
                        openAuthModal({ type: 'report', memoryId: memory.id });
                        return;
                      }
                      setReportOpen((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-muted-blue/25 px-3.5 py-1.5 font-ui-label text-xs text-muted-blue transition hover:border-gold/40 hover:text-cream"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>Report</span>
                  </button>
                )}
              </div>
            </>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
};

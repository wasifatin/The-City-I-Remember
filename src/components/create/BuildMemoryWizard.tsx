import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Compass,
  Feather,
  Flower2,
  Globe,
  Heart,
  Home,
  ImagePlus,
  Lock,
  Sparkles,
  Sprout,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { DISTRICT_BY_ID } from '@/config/cityDistricts';
import {
  BUILDING_OPTIONS,
  CATEGORY_META,
  EMOTION_CHIPS,
  STORY_PROMPTS,
} from '@/config/memoryCatalog';
import { TurnstileWidget } from '@/components/security/TurnstileWidget';
import { WizardAriaCoach } from '@/components/create/WizardAriaCoach';
import { useCity } from '@/context/CityContext';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';
import { trackCityEvent } from '@/lib/analytics';
import { AUTO_APPROVE, createMemoryAndBuilding } from '@/lib/api/cityApi';
import type {
  BuildingType,
  DistrictId,
  MemoryCategory,
  MemoryDraft,
  MemoryPrivacy,
} from '@/lib/api/types';
import { processMemoryPhotograph } from '@/lib/imageProcessor';
import {
  CachedBuildingThumbnail,
  LiveBuildingPreview3D,
} from '@/components/city/BuildingPreview3D';
import { PhotoAlbumBook } from '@/components/common/PhotoAlbumBook';

const TOTAL_STEPS = 8;

function getDraftKey(userId: string | undefined) {
  return `city_memory_draft_v3:${userId ?? 'guest'}`;
}

function getDefaultDraft(): MemoryDraft {
  return {
    category: 'childhood',
    title: '',
    story: '',
    eventYear: 2016,
    emotionTags: ['nostalgia'],
    buildingType: 'house',
    districtId: 'childhood-lane',
    privacy: 'anonymous', // Default to Anonymous
    stepIndex: 0,
    updatedAt: new Date().toISOString(),
  };
}

function readSavedDraft(userId: string | undefined): MemoryDraft {
  if (typeof window === 'undefined') return getDefaultDraft();
  try {
    const raw = window.localStorage.getItem(getDraftKey(userId));
    if (!raw) return getDefaultDraft();
    return { ...getDefaultDraft(), ...(JSON.parse(raw) as Partial<MemoryDraft>) };
  } catch {
    return getDefaultDraft();
  }
}

function clearSavedDraft(userId: string | undefined) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getDraftKey(userId));
  } catch {
    // Ignore storage error
  }
}

const CATEGORY_ICONS: Record<MemoryCategory, React.ReactNode> = {
  childhood: <Home className="h-4 w-4 text-gold" />,
  friendship: <Users className="h-4 w-4 text-gold" />,
  family: <Heart className="h-4 w-4 text-gold" />,
  love: <Flower2 className="h-4 w-4 text-gold" />,
  education: <BookOpen className="h-4 w-4 text-gold" />,
  travel: <Compass className="h-4 w-4 text-gold" />,
  achievement: <Award className="h-4 w-4 text-gold" />,
  loss: <Feather className="h-4 w-4 text-muted-blue" />,
  growth: <Sprout className="h-4 w-4 text-gold" />,
  peaceful_moments: <Flower2 className="h-4 w-4 text-soft-green" />,
  other: <Sparkles className="h-4 w-4 text-lavender" />,
};

export const BuildMemoryWizard: React.FC = () => {
  const {
    user,
    createWizardOpen,
    closeCreateWizard,
    districts,
    starterPlot,
    customPlots,
    beginBuildingRise,
    isNewUserOnboarding,
    buildings,
  } = useCity();

  const personalAnchors = useMemo(
    () => (user ? [starterPlot, ...customPlots] : []),
    [user, starterPlot, customPlots]
  );
  const [targetPlotId, setTargetPlotId] = useState<string>('starter-plot');

  const reducedMotion = useReducedMotionPreference();

  const [draft, setDraft] = useState<MemoryDraft>(() => readSavedDraft(user?.id));
  const [photoBlob, setPhotoBlob] = useState<Blob | undefined>(undefined);
  const [extraPhotoBlobs, setExtraPhotoBlobs] = useState<Array<{ blob?: Blob; dataUrl: string }>>([]);
  const [photoProcessProgress, setPhotoProcessProgress] = useState<number>(0);
  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [promptIndex, setPromptIndex] = useState(0);
  const [confirmedRights, setConfirmedRights] = useState(false);
  const [submitProgress, setSubmitProgress] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedLaterBanner, setSavedLaterBanner] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string>(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `mem-${Date.now()}`
  );

  const titleInputRef = useRef<HTMLInputElement>(null);
  const storyTextareaRef = useRef<HTMLTextAreaElement>(null);
  const yearInputRef = useRef<HTMLInputElement>(null);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);

  const step = draft.stepIndex;
  const currentYear = new Date().getFullYear();

  // Reload user draft when opening
  useEffect(() => {
    if (createWizardOpen) {
      setDraft(readSavedDraft(user?.id));
      setSubmitError(null);
      setSavedLaterBanner(false);
      idempotencyKeyRef.current =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `mem-${Date.now()}`;
      trackCityEvent('started_create');
    }
  }, [createWizardOpen, user?.id]);

  // Autosave draft on every meaningful change
  useEffect(() => {
    if (!createWizardOpen || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        getDraftKey(user?.id),
        JSON.stringify({ ...draft, updatedAt: new Date().toISOString() })
      );
    } catch {
      // Ignore quota issue if image dataUrl is large
    }
  }, [draft, createWizardOpen, user?.id]);

  // Focus management when changing steps
  useEffect(() => {
    if (!createWizardOpen) return;
    const t = window.setTimeout(() => {
      if (step === 1) titleInputRef.current?.focus();
      else if (step === 2) storyTextareaRef.current?.focus();
      else if (step === 3) yearInputRef.current?.focus();
      else stepHeadingRef.current?.focus();
    }, 80);
    return () => window.clearTimeout(t);
  }, [step, createWizardOpen]);

  const canProceedRef = useRef<() => boolean>(() => true);
  canProceedRef.current = () => {
    if (step === 1) return draft.title.trim().length >= 2 && draft.title.trim().length <= 80;
    if (step === 2) return draft.story.trim().length >= 10;
    if (step === 3) return draft.eventYear >= 1950 && draft.eventYear <= currentYear;
    if (step === 7) return confirmedRights;
    return true;
  };

  // Keyboard navigation (Escape saves & closes; Enter advances on non-textarea steps)
  useEffect(() => {
    if (!createWizardOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCreateWizard();
        return;
      }
      if (
        e.key === 'Enter' &&
        step !== 2 &&
        step < TOTAL_STEPS - 1 &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'BUTTON' &&
        document.activeElement?.tagName !== 'SELECT' &&
        !(document.activeElement as HTMLElement | null)?.closest?.('[data-aria-coach]')
      ) {
        e.preventDefault();
        if (canProceedRef.current()) {
          setDraft((prev) => ({ ...prev, stepIndex: Math.min(TOTAL_STEPS - 1, prev.stepIndex + 1) }));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createWizardOpen, step, closeCreateWizard]);

  const selectedCategoryMeta = useMemo(
    () => CATEGORY_META.find((c) => c.id === draft.category) ?? CATEGORY_META[0],
    [draft.category]
  );

  const selectedBuildingMeta = useMemo(
    () => BUILDING_OPTIONS.find((b) => b.type === draft.buildingType) ?? BUILDING_OPTIONS[0],
    [draft.buildingType]
  );

  const canProceed = (): boolean => {
    if (step === 1) return draft.title.trim().length >= 2 && draft.title.trim().length <= 80;
    if (step === 2) return draft.story.trim().length >= 10;
    if (step === 3) return draft.eventYear >= 1950 && draft.eventYear <= currentYear;
    if (step === 7) return confirmedRights;
    return true;
  };

  const handleCategorySelect = (catId: MemoryCategory) => {
    const meta = CATEGORY_META.find((c) => c.id === catId);
    setDraft((prev) => ({
      ...prev,
      category: catId,
      districtId: meta?.suggestedDistrict ?? prev.districtId,
      buildingType: meta?.suggestedBuilding ?? prev.buildingType,
    }));
  };

  const toggleEmotion = (tag: string) => {
    setDraft((prev) => {
      const exists = prev.emotionTags.includes(tag);
      const next = exists
        ? prev.emotionTags.filter((t) => t !== tag)
        : [...prev.emotionTags.slice(-3), tag];
      return { ...prev, emotionTags: next };
    });
  };

  const handleFiles = async (files: FileList | File[]) => {
    const fileArr = Array.from(files);
    if (fileArr.length === 0) return;
    setPhotoError(null);
    setPhotoProcessing(true);
    setPhotoProcessProgress(10);
    try {
      for (const file of fileArr) {
        const processed = await processMemoryPhotograph(file, setPhotoProcessProgress);
        setDraft((prev) => {
          const prevList =
            prev.photos ??
            (prev.photoDataUrl ? [{ dataUrl: prev.photoDataUrl, name: prev.photoName ?? 'Keepsake' }] : []);
          const nextList = [...prevList, { dataUrl: processed.dataUrl, name: file.name }];
          return {
            ...prev,
            photoDataUrl: nextList[0]?.dataUrl,
            photoName: nextList[0]?.name,
            photos: nextList,
          };
        });
        setExtraPhotoBlobs((prev) => {
          if (prev.length === 0 && !photoBlob) {
            setPhotoBlob(processed.blob);
            return prev;
          }
          return [...prev, { blob: processed.blob, dataUrl: processed.dataUrl }];
        });
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to prepare that photograph.');
    } finally {
      setPhotoProcessing(false);
    }
  };

  const handleSaveForLater = () => {
    setSavedLaterBanner(true);
    window.setTimeout(() => {
      closeCreateWizard();
    }, 650);
  };

  const handleBuildIt = async () => {
    if (!user || !confirmedRights || !turnstileToken) return;
    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitProgress(10);
    try {
      const targetDistrict = draft.kind === 'unfinished' ? 'dream-district' : draft.districtId;
      const result = await createMemoryAndBuilding(
        {
          kind: draft.kind ?? 'memory',
          category: draft.category,
          title: draft.title,
          story: draft.story,
          eventYear: draft.eventYear,
          emotionTags: draft.emotionTags,
          buildingType: draft.buildingType,
          districtId: targetDistrict,
          privacy: draft.privacy,
          isMilestone: Boolean(draft.isMilestone),
          photoBlob,
          photoDataUrl: draft.photoDataUrl,
          extraPhotos:
            extraPhotoBlobs.length > 0
              ? extraPhotoBlobs
              : (draft.photos ?? []).slice(1).map((p) => ({ dataUrl: p.dataUrl })),
          idempotencyKey: idempotencyKeyRef.current,
        },
        user,
        setSubmitProgress
      );
      trackCityEvent('finished_create', {
        districtId: targetDistrict,
        privacy: draft.privacy,
        kind: draft.kind ?? 'memory',
      });
      clearSavedDraft(user.id);
      setPhotoBlob(undefined);
      setExtraPhotoBlobs([]);
      setConfirmedRights(false);
      idempotencyKeyRef.current =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `mem-${Date.now()}`;
      beginBuildingRise(result, user ? targetPlotId : undefined);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'The city paused for a moment. Your draft is safely kept—please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!createWizardOpen) return null;

  const progressPct = ((step + 1) / TOTAL_STEPS) * 100;
  const charCount = draft.story.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Build Your Memory"
      className="fixed inset-0 z-40 flex flex-col bg-midnight/68 backdrop-blur-sm"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {/* Thin gold progress line at the very top (no "Step X of 8" text) */}
      <div className="h-1 w-full bg-slate-deep/80" aria-hidden="true">
        <div
          className="h-full bg-gradient-to-r from-gold/70 via-gold to-cream transition-all duration-500 ease-out"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Top Quiet Header */}
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 pt-4 pb-2 sm:px-8">
        <button
          type="button"
          onClick={handleSaveForLater}
          className="rounded-full border border-muted-blue/25 bg-slate-deep/70 px-4 py-1.5 font-ui-label text-xs text-muted-blue transition hover:border-gold/40 hover:text-cream"
        >
          Save for later
        </button>

        <span aria-live="polite" className="font-serif-editorial text-sm italic text-gold/90">
          {savedLaterBanner ? 'Draft kept safely for when you return.' : 'Your story is safe here.'}
        </span>

        <button
          type="button"
          onClick={closeCreateWizard}
          aria-label="Close memory builder"
          className="rounded-full border border-muted-blue/25 bg-slate-deep/70 p-2 text-muted-blue transition hover:border-gold/45 hover:text-cream"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Centered Craft Surface */}
      <div className="diary-scroll flex-1 overflow-y-auto px-4 py-4 sm:px-8 sm:py-6">
        <div className="diary-panel paper-grain mx-auto w-full max-w-2xl rounded-2xl p-6 sm:p-8">
          <WizardAriaCoach
            stepIndex={step}
            isNewUserOnboarding={isNewUserOnboarding}
            category={draft.category}
            districtId={draft.kind === 'unfinished' ? 'dream-district' : draft.districtId}
            buildingType={draft.buildingType}
            kind={draft.kind ?? 'memory'}
            privacy={draft.privacy}
            titleLength={draft.title.trim().length}
            storyLength={draft.story.trim().length}
            hasPhoto={Boolean(draft.photoDataUrl || (draft.photos && draft.photos.length > 0))}
            confirmedRights={confirmedRights}
            buildingCount={buildings.length}
          />
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: reducedMotion ? 0.01 : 0.28 }}
            >
              {/* STEP A: CATEGORY */}
              {step === 0 && (
                <div className="space-y-6">
                  <div>
                    <h2
                      ref={stepHeadingRef}
                      tabIndex={-1}
                      className="font-serif-editorial text-3xl text-cream outline-none sm:text-4xl"
                    >
                      What kind of chapter is this?
                    </h2>
                    <p className="mt-1.5 text-sm text-muted-blue">
                      Choose the feeling closest to where this memory belongs.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {CATEGORY_META.map((cat) => {
                      const active = draft.category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => handleCategorySelect(cat.id)}
                          className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                            active
                              ? 'border-gold bg-gold/15 text-cream shadow-[0_0_24px_rgba(214,181,116,0.14)]'
                              : 'border-muted-blue/20 bg-midnight/45 text-muted-blue hover:border-gold/40 hover:text-cream'
                          }`}
                        >
                          <span className="mt-0.5 rounded-lg bg-slate-deep/80 p-2">
                            {CATEGORY_ICONS[cat.id]}
                          </span>
                          <span>
                            <span className="block font-ui-label text-sm font-medium text-cream">
                              {cat.label}
                            </span>
                            <span className="mt-0.5 block text-xs text-muted-blue">
                              {cat.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <p className="font-serif-editorial text-base italic text-gold/90">
                    {draft.kind === 'unfinished'
                      ? 'An Unfinished Building begins on the Dream District edge — still becoming.'
                      : `${selectedCategoryMeta.quietDistrictNote}.`}
                  </p>

                  <button
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        kind: p.kind === 'unfinished' ? 'memory' : 'unfinished',
                        districtId: p.kind === 'unfinished' ? p.districtId : 'dream-district',
                      }))
                    }
                    className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition ${
                      draft.kind === 'unfinished'
                        ? 'border-lavender bg-lavender/15 text-cream'
                        : 'border-muted-blue/25 bg-midnight/45 text-muted-blue hover:border-lavender/50'
                    }`}
                  >
                    <div>
                      <span className="block font-ui-label text-xs font-medium text-cream">
                        Unfinished — still becoming
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted-blue">
                        Not every memory has an ending: a dream, a person you hope to meet again, or
                        a promise built chapter by chapter.
                      </span>
                    </div>
                    <Sparkles className="h-4 w-4 shrink-0 text-lavender" />
                  </button>
                </div>
              )}

              {/* STEP B: TITLE */}
              {step === 1 && (
                <div className="space-y-6 py-4">
                  <div>
                    <label
                      htmlFor="memory-title-input"
                      className="block font-serif-editorial text-3xl text-cream sm:text-4xl"
                    >
                      Give this house a name
                    </label>
                    <p className="mt-1.5 text-sm text-muted-blue">
                      What would be engraved on a small brass plaque by the door?
                    </p>
                  </div>

                  <div>
                    <input
                      id="memory-title-input"
                      ref={titleInputRef}
                      type="text"
                      maxLength={80}
                      value={draft.title}
                      onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                      placeholder="The last day of school"
                      className="w-full rounded-xl border border-gold/35 bg-midnight/75 px-5 py-4 font-serif-editorial text-2xl text-cream placeholder:text-muted-blue/45 sm:text-3xl"
                    />
                    <div className="mt-2 flex items-center justify-between text-xs text-muted-blue">
                      <span>Simple titles are often the ones visitors remember longest.</span>
                      <span className="font-ui-label">{draft.title.length} / 80</span>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP C: STORY */}
              {step === 2 && (
                <div className="space-y-5">
                  <div>
                    <label
                      htmlFor="memory-story-textarea"
                      className="block font-serif-editorial text-3xl text-cream sm:text-4xl"
                    >
                      Open the diary page
                    </label>
                    <p className="mt-1.5 text-sm text-muted-blue">
                      {draft.category === 'loss'
                        ? 'Take your time. You can write as much or as little as you want.'
                        : 'Write gently, as though leaving a lamp lit for someone passing by.'}
                    </p>
                  </div>

                  <textarea
                    id="memory-story-textarea"
                    ref={storyTextareaRef}
                    rows={7}
                    maxLength={5000}
                    value={draft.story}
                    onChange={(e) => setDraft((p) => ({ ...p, story: e.target.value }))}
                    placeholder="Begin wherever the memory still feels clear..."
                    className="diary-ruled w-full rounded-xl border border-gold/30 bg-midnight/75 px-4 py-3 font-serif-editorial text-lg leading-8 text-cream placeholder:text-muted-blue/45"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-blue">
                    <span>
                      Prompt: <em className="text-cream/85">{STORY_PROMPTS[promptIndex]}</em>{' '}
                      <button
                        type="button"
                        onClick={() => setPromptIndex((i) => (i + 1) % STORY_PROMPTS.length)}
                        className="ml-1 text-gold hover:underline"
                      >
                        Another prompt
                      </button>
                    </span>
                    <span className="font-ui-label">
                      {charCount < 40
                        ? `Recommended: 40–1,200 characters (${charCount} so far)`
                        : `${charCount} characters`}
                    </span>
                  </div>
                </div>
              )}

              {/* STEP D: YEAR & EMOTION TAGS */}
              {step === 3 && (
                <div className="space-y-7">
                  <div>
                    <label
                      htmlFor="memory-year-input"
                      className="block font-serif-editorial text-3xl text-cream sm:text-4xl"
                    >
                      When did this happen?
                    </label>
                    <p className="mt-1.5 text-sm text-muted-blue">
                      Choose the year—or your closest recollection.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <input
                      id="memory-year-input"
                      ref={yearInputRef}
                      type="number"
                      min={1950}
                      max={currentYear}
                      value={draft.eventYear}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          eventYear: Math.max(1950, Math.min(currentYear, Number(e.target.value) || currentYear)),
                        }))
                      }
                      className="w-28 rounded-xl border border-gold/40 bg-midnight/80 px-4 py-3 font-serif-editorial text-3xl text-gold"
                    />
                    <input
                      type="range"
                      min={1950}
                      max={currentYear}
                      value={draft.eventYear}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, eventYear: Number(e.target.value) }))
                      }
                      aria-label="Select year between 1950 and current year"
                      className="city-slider min-w-[180px] flex-1"
                    />
                  </div>

                  <div className="space-y-3 border-t border-gold/15 pt-5">
                    <div>
                      <p className="font-serif-editorial text-xl text-cream">
                        How does this memory feel?
                      </p>
                      <p className="text-xs text-muted-blue">
                        Optional—these gentle tones shape the city&apos;s atmosphere in future seasons.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {EMOTION_CHIPS.map((tag) => {
                        const selected = draft.emotionTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleEmotion(tag)}
                            className={`rounded-full border px-3.5 py-1.5 font-ui-label text-xs capitalize transition ${
                              selected
                                ? 'border-gold bg-gold/20 text-cream'
                                : 'border-muted-blue/25 bg-midnight/45 text-muted-blue hover:border-gold/40 hover:text-cream'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>

                    <label className="mt-3 flex cursor-pointer items-center gap-2.5 rounded-xl border border-gold/20 bg-midnight/45 p-3 text-xs text-cream/90">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.isMilestone)}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, isMilestone: e.target.checked }))
                        }
                        className="accent-gold"
                      />
                      <span>Mark as a glowing milestone fruit on my Memory Tree</span>
                    </label>
                  </div>
                </div>
              )}

              {/* STEP E: OPTIONAL PHOTOGRAPH */}
              {step === 4 && (
                <div className="space-y-5">
                  <div>
                    <h2
                      ref={stepHeadingRef}
                      tabIndex={-1}
                      className="font-serif-editorial text-3xl text-cream outline-none sm:text-4xl"
                    >
                      A photograph or keepsake?
                    </h2>
                    <p className="mt-1.5 text-sm text-muted-blue">
                      Old photos, drawings, or scanned letters (JPG, PNG, WebP up to 5 MB).
                      Location data is stripped automatically before upload.
                    </p>
                  </div>

                  {!draft.photoDataUrl ? (
                    <label
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingFile(true);
                      }}
                      onDragLeave={() => setIsDraggingFile(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingFile(false);
                        if (e.dataTransfer.files?.length) void handleFiles(e.dataTransfer.files);
                      }}
                      className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center transition ${
                        isDraggingFile
                          ? 'border-gold bg-gold/12'
                          : 'border-gold/35 bg-midnight/45 hover:border-gold/65'
                      }`}
                    >
                      <ImagePlus className="h-8 w-8 text-gold/85" />
                      <span className="mt-3 font-ui-label text-sm text-cream">
                        Drop keepsakes here, or tap to choose multiple photos
                      </span>
                      <span className="mt-1 text-xs text-muted-blue">
                        EXIF &amp; GPS metadata removed cleanly on your device
                      </span>
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                          if (e.target.files?.length) void handleFiles(e.target.files);
                        }}
                        className="hidden"
                      />
                    </label>
                  ) : (
                    <PhotoAlbumBook
                      title={draft.title || 'New Memory Album'}
                      media={(
                        draft.photos && draft.photos.length > 0
                          ? draft.photos
                          : [{ dataUrl: draft.photoDataUrl, name: draft.photoName ?? 'Keepsake' }]
                      ).map((p, i) => ({
                        id: `draft-med-${i}`,
                        memoryId: 'draft',
                        mediaUrl: p.dataUrl,
                        mediaType: 'image',
                        createdAt: new Date().toISOString(),
                      }))}
                      uploading={photoProcessing}
                      onUploadFiles={handleFiles}
                      canRemove={() => true}
                      onRemove={(mediaId) => {
                        const removeIdx = Number(mediaId.replace('draft-med-', ''));
                        setDraft((prev) => {
                          const list =
                            prev.photos ??
                            (prev.photoDataUrl
                              ? [{ dataUrl: prev.photoDataUrl, name: prev.photoName ?? 'Keepsake' }]
                              : []);
                          const next = list.filter((_, i) => i !== removeIdx);
                          return {
                            ...prev,
                            photos: next,
                            photoDataUrl: next[0]?.dataUrl,
                            photoName: next[0]?.name,
                          };
                        });
                        if (removeIdx === 0) setPhotoBlob(undefined);
                        else setExtraPhotoBlobs((prev) => prev.filter((_, i) => i !== removeIdx - 1));
                      }}
                    />
                  )}

                  {photoProcessing && (
                    <div className="space-y-1.5">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-midnight">
                        <div
                          className="h-full bg-gold transition-all duration-300"
                          style={{ width: `${photoProcessProgress}%` }}
                        />
                      </div>
                      <p className="text-xs text-muted-blue">
                        Gently compressing and stripping location metadata… {photoProcessProgress}%
                      </p>
                    </div>
                  )}

                  {photoError && (
                    <p role="alert" className="text-xs text-gold">
                      {photoError}
                    </p>
                  )}

                  {!draft.photoDataUrl && (
                    <div className="pt-1 text-center">
                      <button
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, stepIndex: 5 }))}
                        className="font-ui-label text-xs text-muted-blue underline decoration-gold/35 underline-offset-4 hover:text-cream"
                      >
                        I&apos;ll just tell the story
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* STEP F: CHOOSE YOUR BUILDING (Single Live 3D Preview + Cached Thumbnails) */}
              {step === 5 && (
                <div className="space-y-5">
                  <div>
                    <h2
                      ref={stepHeadingRef}
                      tabIndex={-1}
                      className="font-serif-editorial text-3xl text-cream outline-none sm:text-4xl"
                    >
                      Choose a home for it
                    </h2>
                    <p className="mt-1 text-sm text-muted-blue">
                      Every building holds its own quiet architecture in the night skyline.
                    </p>
                  </div>

                  <LiveBuildingPreview3D
                    buildingType={draft.buildingType}
                    label={selectedBuildingMeta.label}
                  />

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          kind: 'unfinished',
                          buildingType: 'monument',
                          districtId: 'dream-district',
                        }))
                      }
                      className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition sm:col-span-2 ${
                        draft.kind === 'unfinished'
                          ? 'border-lavender bg-lavender/16 text-cream'
                          : 'border-muted-blue/20 bg-midnight/45 text-muted-blue hover:border-lavender/45'
                      }`}
                    >
                      <CachedBuildingThumbnail buildingType="monument" />
                      <div className="min-w-0 flex-1">
                        <span className="font-ui-label text-xs font-medium text-cream">
                          The Unfinished Building
                        </span>
                        <p className="mt-0.5 text-[11px] leading-snug text-muted-blue">
                          Not every memory has an ending — grows chapter by chapter while still becoming.
                        </p>
                      </div>
                    </button>

                    {BUILDING_OPTIONS.map((opt) => {
                      const active = draft.kind !== 'unfinished' && draft.buildingType === opt.type;
                      const isSuggested = selectedCategoryMeta.suggestedBuilding === opt.type;
                      return (
                        <button
                          key={opt.type}
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              kind: 'memory',
                              buildingType: opt.type as BuildingType,
                            }))
                          }
                          className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                            active
                              ? 'border-gold bg-gold/16 text-cream'
                              : 'border-muted-blue/20 bg-midnight/45 text-muted-blue hover:border-gold/35'
                          }`}
                        >
                          <CachedBuildingThumbnail buildingType={opt.type} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-ui-label text-xs font-medium text-cream">
                                {opt.label}
                              </span>
                              {isSuggested && (
                                <span className="rounded-full border border-gold/35 px-1.5 py-0.5 font-ui-label text-[10px] text-gold">
                                  Suggested
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] leading-snug text-muted-blue">
                              {opt.meaning}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {user ? (
                    <div>
                      <label
                        htmlFor="memory-plot-select"
                        className="block font-ui-label text-xs text-muted-blue"
                      >
                        Mindmap Plot &amp; Chapter Theme
                      </label>
                      <select
                        id="memory-plot-select"
                        value={
                          personalAnchors.some((p) => p.id === targetPlotId)
                            ? targetPlotId
                            : starterPlot.id
                        }
                        onChange={(e) => setTargetPlotId(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-gold/25 bg-midnight/75 px-3.5 py-2.5 text-xs text-cream"
                      >
                        {personalAnchors.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label
                        htmlFor="memory-district-select"
                        className="block font-ui-label text-xs text-muted-blue"
                      >
                        District neighborhood
                      </label>
                      <select
                        id="memory-district-select"
                        value={draft.districtId}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, districtId: e.target.value as DistrictId }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-gold/25 bg-midnight/75 px-3.5 py-2.5 text-xs text-cream"
                      >
                        {districts
                          .filter((d) => d.id !== 'grove')
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name} — {d.visualTheme.subtitle}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* STEP G: PRIVACY */}
              {step === 6 && (
                <div className="space-y-5">
                  <div>
                    <h2
                      ref={stepHeadingRef}
                      tabIndex={-1}
                      className="font-serif-editorial text-3xl text-cream outline-none sm:text-4xl"
                    >
                      Who may step inside?
                    </h2>
                    <p className="mt-1.5 text-sm text-muted-blue">
                      You can change this or remove your building at any time.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {(
                      [
                        {
                          id: 'anonymous' as MemoryPrivacy,
                          title: 'Anonymous',
                          desc: 'The story lights up the city for visitors, while your identity stays hidden.',
                          icon: <Sparkles className="h-4 w-4 text-gold" />,
                        },
                        {
                          id: 'public' as MemoryPrivacy,
                          title: 'Public',
                          desc: 'Anyone wandering the city can discover this memory and see your display name.',
                          icon: <Globe className="h-4 w-4 text-gold" />,
                        },
                        {
                          id: 'private' as MemoryPrivacy,
                          title: 'Private',
                          desc: 'Kept softly in lavender light—visible strictly to you when signed in.',
                          icon: <Lock className="h-4 w-4 text-lavender" />,
                        },
                      ]
                    ).map((opt) => {
                      const active = draft.privacy === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDraft((p) => ({ ...p, privacy: opt.id }))}
                          className={`flex w-full items-start gap-3.5 rounded-xl border p-4 text-left transition ${
                            active
                              ? 'border-gold bg-gold/14 text-cream'
                              : 'border-muted-blue/20 bg-midnight/45 text-muted-blue hover:border-gold/35'
                          }`}
                        >
                          <span className="mt-0.5">{opt.icon}</span>
                          <div>
                            <p className="font-ui-label text-sm font-medium text-cream">
                              {opt.title}
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed text-muted-blue">
                              {opt.desc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Live visitor preview */}
                  <div className="rounded-xl border border-gold/20 bg-midnight/75 p-4">
                    <p className="font-ui-label text-[11px] text-gold">
                      How visitors will see this
                    </p>
                    {draft.privacy === 'private' ? (
                      <p className="mt-1.5 font-serif-editorial text-lg italic text-lavender">
                        Hidden from public view — visible only in your quiet skyline.
                      </p>
                    ) : (
                      <p className="mt-1.5 font-serif-editorial text-lg text-cream">
                        &ldquo;{draft.title || 'Your memory title'}&rdquo; · {draft.eventYear} ·{' '}
                        <span className="text-muted-blue">
                          Kept by{' '}
                          {draft.privacy === 'anonymous'
                            ? 'A visitor'
                            : user?.username || 'You'}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* STEP H: REVIEW AND BUILD IT */}
              {step === 7 && (
                <div className="space-y-5">
                  <div>
                    <h2
                      ref={stepHeadingRef}
                      tabIndex={-1}
                      className="font-serif-editorial text-3xl text-cream outline-none sm:text-4xl"
                    >
                      Ready to find its place
                    </h2>
                    <p className="mt-1 text-sm text-muted-blue">
                      Every memory deserves a place to live.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-gold/30 bg-midnight/75 p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-ui-label text-gold">
                      <span>
                        {DISTRICT_BY_ID[draft.kind === 'unfinished' ? 'dream-district' : draft.districtId]?.name}
                      </span>
                      <span>
                        {selectedBuildingMeta.label} · {draft.eventYear}
                      </span>
                    </div>
                    <h3 className="font-serif-editorial text-3xl text-cream">
                      {draft.title}
                    </h3>
                    <p className="line-clamp-4 font-serif-editorial text-lg leading-relaxed text-cream/85">
                      {draft.story}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-2 text-xs text-muted-blue border-t border-gold/15">
                      <span className="capitalize">Visibility: {draft.privacy}</span>
                      {draft.photoDataUrl && <span>· Photograph tucked inside</span>}
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-muted-blue/25 bg-midnight/50 p-3.5 text-xs leading-relaxed text-cream/90">
                    <input
                      type="checkbox"
                      checked={confirmedRights}
                      onChange={(e) => setConfirmedRights(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-gold"
                    />
                    <span>
                      I understand this memory will be visible according to the privacy setting I
                      chose, and I own this story or have the right to share it.
                    </span>
                  </label>

                  <p className="text-xs text-muted-blue">
                    {AUTO_APPROVE
                      ? 'Public memories are reviewed before appearing across the city (instant preview is enabled in this environment).'
                      : 'Public memories are reviewed before appearing to visitors; yours will shimmer softly for you while awaiting review.'}
                  </p>

                  <TurnstileWidget
                    actionLabel="memory submission"
                    onVerify={setTurnstileToken}
                  />

                  {isSubmitting && (
                    <div className="space-y-1.5">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-midnight">
                        <div
                          className="h-full bg-gold transition-all duration-300"
                          style={{ width: `${submitProgress}%` }}
                        />
                      </div>
                      <p className="inline-flex items-center gap-1.5 text-xs text-gold">
                        <Upload className="h-3.5 w-3.5" />
                        Placing foundation stones in{' '}
                        {DISTRICT_BY_ID[draft.kind === 'unfinished' ? 'dream-district' : draft.districtId]?.name}…
                      </p>
                    </div>
                  )}

                  {submitError && (
                    <div
                      role="alert"
                      aria-live="polite"
                      className="rounded-xl border border-gold/40 bg-midnight/85 p-3.5 text-xs text-gold"
                    >
                      {submitError}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Footer Navigation */}
          <div className="mt-8 flex items-center justify-between border-t border-gold/15 pt-5">
            <button
              type="button"
              onClick={() =>
                step === 0
                  ? closeCreateWizard()
                  : setDraft((p) => ({ ...p, stepIndex: p.stepIndex - 1 }))
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-muted-blue/25 px-4 py-2 font-ui-label text-xs text-muted-blue transition hover:border-gold/40 hover:text-cream"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{step === 0 ? 'Cancel' : 'Back'}</span>
            </button>

            {step < TOTAL_STEPS - 1 ? (
              <button
                type="button"
                disabled={!canProceed()}
                onClick={() => setDraft((p) => ({ ...p, stepIndex: p.stepIndex + 1 }))}
                className="inline-flex items-center gap-2 rounded-full border border-gold/60 bg-gold/20 px-6 py-2.5 font-ui-label text-xs font-medium text-cream transition hover:bg-gold/30 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!canProceed() || isSubmitting || !turnstileToken}
                onClick={handleBuildIt}
                className="inline-flex items-center gap-2 rounded-full border border-gold bg-gold px-7 py-2.5 font-ui-label text-xs font-semibold tracking-wide text-midnight shadow-[0_0_28px_rgba(214,181,116,0.3)] transition hover:bg-cream disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{isSubmitting ? 'Building…' : 'Build it'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

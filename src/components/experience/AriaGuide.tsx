import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Send, Volume2, VolumeX, X } from 'lucide-react';
import { useCity } from '@/context/CityContext';
import { futureFx, useFutureFx } from '@/lib/futureFx';
import { useWalkMode } from '@/lib/walkMode';
import {
  ARIA_BLANK_CITY_FAQ,
  ARIA_DEMO_FAQ,
  ARIA_DEMO_STEPS,
  answerAriaQuestion,
  getBlankCitySteps,
  type AriaActionId,
  type AriaAnswer,
} from '@/lib/ariaAssistant';

const SEEN_KEY = 'city_guide_seen_v1';

/* A calm, illustrated portrait used until a photo is added at /guide/aria.jpg */
const PortraitSvg: React.FC = () => (
  <svg viewBox="0 0 120 120" role="img" aria-label="Aria, your guide" className="h-full w-full">
    <defs>
      <radialGradient id="ariaBg" cx="50%" cy="38%" r="75%">
        <stop offset="0" stopColor="#2A3B47" />
        <stop offset="1" stopColor="#0C131A" />
      </radialGradient>
      <linearGradient id="ariaSkin" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#F0CDB0" />
        <stop offset="1" stopColor="#D2A583" />
      </linearGradient>
      <linearGradient id="ariaHair" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#3A2A24" />
        <stop offset="1" stopColor="#17100E" />
      </linearGradient>
      <linearGradient id="ariaCoat" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#233341" />
        <stop offset="1" stopColor="#101922" />
      </linearGradient>
      <clipPath id="ariaClip">
        <circle cx="60" cy="60" r="60" />
      </clipPath>
    </defs>
    <g clipPath="url(#ariaClip)">
      <rect width="120" height="120" fill="url(#ariaBg)" />
      <path d="M18 120 C20 98 36 90 60 90 C84 90 100 98 102 120 Z" fill="url(#ariaCoat)" />
      <path d="M46 92 L60 112 L74 92 L66 90 L60 98 L54 90 Z" fill="#E9E2D3" />
      <path d="M50 78 L50 92 C54 97 66 97 70 92 L70 78 Z" fill="#CFA181" />
      <path d="M30 62 C26 30 44 14 62 14 C84 14 96 34 90 66 C92 84 88 98 84 104 L36 104 C32 94 30 76 30 62 Z" fill="url(#ariaHair)" />
      <ellipse cx="60" cy="57" rx="22" ry="27" fill="url(#ariaSkin)" />
      <path d="M38 52 C40 30 54 24 66 26 C80 28 84 40 82 52 C76 40 62 34 50 38 C44 40 40 46 38 52 Z" fill="url(#ariaHair)" />
      <ellipse cx="48" cy="68" rx="5" ry="3" fill="#E39A8E" opacity="0.18" />
      <ellipse cx="72" cy="68" rx="5" ry="3" fill="#E39A8E" opacity="0.18" />
      <path d="M44 53 Q49 50.5 54 52.5" stroke="#3A2A24" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M66 52.5 Q71 50.5 76 53" stroke="#3A2A24" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M45 58.5 Q49.5 55.5 54 58.5 Q49.5 61 45 58.5 Z" fill="#FFFFFF" />
      <path d="M66 58.5 Q70.5 55.5 75 58.5 Q70.5 61 66 58.5 Z" fill="#FFFFFF" />
      <circle cx="49.5" cy="58.4" r="2.2" fill="#4A3223" />
      <circle cx="70.5" cy="58.4" r="2.2" fill="#4A3223" />
      <circle cx="50.2" cy="57.7" r="0.7" fill="#FFFFFF" />
      <circle cx="71.2" cy="57.7" r="0.7" fill="#FFFFFF" />
      <path d="M60 60 Q58.5 68 60.5 70 Q62 70.6 63 69.8" stroke="#B88566" strokeWidth="1.1" fill="none" strokeLinecap="round" />
      <path d="M52 76.5 Q60 81.5 68 76.5 Q60 78.2 52 76.5 Z" fill="#B96B6B" />
      <path d="M52.5 76.2 Q56 74.6 60 75.6 Q64 74.6 67.5 76.2 Q60 77.6 52.5 76.2 Z" fill="#C98080" />
      <path d="M92 40 C96 60 94 82 88 100" stroke="#5ED6E8" strokeOpacity="0.5" strokeWidth="1.4" fill="none" />
    </g>
    <circle cx="60" cy="60" r="59" fill="none" stroke="#5ED6E8" strokeOpacity="0.45" strokeWidth="1.2" />
  </svg>
);

const GuideAvatar: React.FC<{ speaking: boolean; size: number }> = ({ speaking, size }) => {
  const [photoOk, setPhotoOk] = useState(true);
  const src = `${import.meta.env.BASE_URL}guide/aria.jpg`;
  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full ${speaking ? 'aria-speaking' : ''}`}
      style={{ width: size, height: size }}
    >
      {photoOk ? (
        <img src={src} alt="Aria, your guide" className="h-full w-full object-cover" onError={() => setPhotoOk(false)} />
      ) : (
        <PortraitSvg />
      )}
    </div>
  );
};

export const AriaGuide: React.FC = () => {
  const {
    route,
    enteredCity,
    createWizardOpen,
    openCreateWizard,
    flyToDistrict,
    listViewOpen,
    customizerOpen,
    user,
    buildings,
    isLoadingCity,
    isNewUserOnboarding,
    dismissNewUserOnboarding,
    setPlotsModalOpen,
    setCustomizerOpen,
    justBuiltMemoryId,
    timeTravelLayerOn,
  } = useCity();
  const { guide } = useFutureFx();
  const { active: walkActive } = useWalkMode();
  const [stepIndex, setStepIndex] = useState(0);
  const [voice, setVoice] = useState(false);
  const [typed, setTyped] = useState('');
  const [questionInput, setQuestionInput] = useState('');
  const [customReply, setCustomReply] = useState<AriaAnswer | null>(null);
  const autoOpenedBlankUserRef = useRef<string | null>(null);
  const autoCelebratedUserRef = useRef<string | null>(null);
  const prevUserIdRef = useRef<string | null>(null);
  const reduced = useRef(
    typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  );

  const steps = useMemo(
    () => (user ? getBlankCitySteps(buildings.length) : ARIA_DEMO_STEPS),
    [user, buildings.length]
  );

  const faqList = useMemo(
    () => (user && isNewUserOnboarding ? ARIA_BLANK_CITY_FAQ : ARIA_DEMO_FAQ),
    [user, isNewUserOnboarding]
  );

  const step = steps[Math.min(stepIndex, steps.length - 1)];
  const fullText = customReply?.answer ?? step.text;

  // Reset Aria state cleanly when switching between logged-out demo and a signed-in account.
  useEffect(() => {
    const nextUserId = user?.id ?? null;
    if (prevUserIdRef.current !== nextUserId) {
      prevUserIdRef.current = nextUserId;
      if (!nextUserId) {
        autoOpenedBlankUserRef.current = null;
        autoCelebratedUserRef.current = null;
      }
      setStepIndex(0);
      setCustomReply(null);
      if (nextUserId && !isNewUserOnboarding && !isLoadingCity) {
        futureFx.setGuide(false);
      }
    }
  }, [user?.id, isNewUserOnboarding, isLoadingCity]);

  // Continuous guidance trigger:
  // - Logged-out visitor: auto-open once on demo entry (SEEN_KEY).
  // - New signed-in user (0 stored memories initially): always welcome on their blank map.
  // - New user after their 1st building rises: celebrate & offer guide completion.
  // - Returning ("old") user: never auto-open; stays quietly available on demand.
  useEffect(() => {
    if (!enteredCity || route !== '/' || isLoadingCity) return undefined;

    if (user?.id) {
      if (!isNewUserOnboarding) return undefined;

      if (buildings.length === 0 && autoOpenedBlankUserRef.current !== user.id) {
        autoOpenedBlankUserRef.current = user.id;
        const timer = window.setTimeout(() => {
          futureFx.setGuide(true);
        }, 250);
        return () => window.clearTimeout(timer);
      }

      if (buildings.length > 0 && justBuiltMemoryId && autoCelebratedUserRef.current !== user.id) {
        autoCelebratedUserRef.current = user.id;
        setStepIndex(0);
        setCustomReply(null);
        const timer = window.setTimeout(() => {
          futureFx.setGuide(true);
        }, 650);
        return () => window.clearTimeout(timer);
      }

      return undefined;
    }

    let seen = false;
    try {
      seen = window.localStorage.getItem(SEEN_KEY) === '1';
    } catch {
      /* ignore */
    }
    if (seen) return undefined;
    const timer = window.setTimeout(() => futureFx.setGuide(true), 1500);
    return () => window.clearTimeout(timer);
  }, [enteredCity, route, isLoadingCity, user?.id, isNewUserOnboarding, buildings.length, justBuiltMemoryId]);

  const close = useCallback(() => {
    futureFx.setGuide(false);
    setCustomReply(null);
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
    if (!user?.id) {
      try {
        window.localStorage.setItem(SEEN_KEY, '1');
      } catch {
        /* ignore */
      }
    }
  }, [user?.id]);

  const runAction = useCallback(
    (actionId?: AriaActionId) => {
      if (!actionId) return;
      if (actionId === 'open_create') {
        openCreateWizard();
      } else if (actionId === 'open_customizer') {
        setCustomizerOpen(true);
      } else if (actionId === 'fly_childhood') {
        flyToDistrict('childhood-lane');
      } else if (actionId === 'fly_bonds') {
        flyToDistrict('garden-of-bonds');
      } else if (actionId === 'open_plots') {
        setPlotsModalOpen(true);
      } else if (actionId === 'open_tour') {
        futureFx.setTour(true);
      } else if (actionId === 'finish_onboarding') {
        dismissNewUserOnboarding();
        close();
      }
    },
    [openCreateWizard, setCustomizerOpen, flyToDistrict, setPlotsModalOpen, dismissNewUserOnboarding, close]
  );

  const handleQuestionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = questionInput.trim();
    if (!trimmed) return;
    setCustomReply(
      answerAriaQuestion(trimmed, {
        isSignedIn: Boolean(user?.id),
        isNewUserOnboarding,
        buildingCount: buildings.length,
      })
    );
    setQuestionInput('');
  };

  // Typing effect.
  useEffect(() => {
    if (!guide) return undefined;
    if (reduced.current) {
      setTyped(fullText);
      return undefined;
    }
    setTyped('');
    let n = 0;
    const timer = window.setInterval(() => {
      n += 2;
      setTyped(fullText.slice(0, n));
      if (n >= fullText.length) window.clearInterval(timer);
    }, 16);
    return () => window.clearInterval(timer);
  }, [guide, fullText]);

  // Optional spoken guidance (browser speech, off by default).
  useEffect(() => {
    if (!guide || !voice || typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(fullText);
    utter.rate = 0.98;
    utter.pitch = 1.02;
    window.speechSynthesis.speak(utter);
    return () => window.speechSynthesis.cancel();
  }, [guide, voice, fullText]);

  useEffect(() => {
    if (!guide) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [guide, close]);

  if (route !== '/' || listViewOpen || createWizardOpen || customizerOpen || walkActive || !guide) {
    return null;
  }

  const last = stepIndex >= steps.length - 1;
  const speaking = typed.length < fullText.length;

  return (
    <section
      role="dialog"
      aria-label="Aria, your city guide"
      className={`aria-card fixed inset-x-3 z-30 flex max-h-[min(52dvh,420px)] flex-col overflow-hidden md:inset-x-auto md:left-[15.25rem] md:max-h-[calc(100dvh-168px)] md:w-[372px] lg:left-[16.5rem] lg:max-h-[calc(100dvh-140px)] lg:w-[390px] ${
        timeTravelLayerOn ? 'bottom-36 md:bottom-[14.25rem]' : 'bottom-[4.25rem] md:bottom-[4.5rem] lg:bottom-5'
      }`}
    >
      <div className="flex shrink-0 items-start gap-3">
        <GuideAvatar speaking={speaking} size={52} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="font-ui-label text-[11px] uppercase tracking-[0.18em] opacity-70">Aria · AI guide</p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="aria-icon"
                aria-pressed={voice}
                aria-label={voice ? 'Turn voice off' : 'Turn voice on'}
                onClick={() => setVoice((v) => !v)}
              >
                {voice ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
              </button>
              <button type="button" className="aria-icon" aria-label="Close the guide" onClick={close}>
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
          <h2 className="mt-0.5 text-base leading-tight sm:text-lg">{customReply ? 'Aria answers' : step.title}</h2>
        </div>
      </div>

      <div className="diary-scroll mt-2 min-h-0 flex-1 overflow-y-auto pr-1">
        <p className="text-sm leading-relaxed" aria-live="polite">
          {typed}
        </p>

        {customReply?.actionId && customReply.actionLabel && (
          <button
            type="button"
            className="aria-primary mt-2"
            onClick={() => runAction(customReply.actionId)}
          >
            {customReply.actionLabel}
          </button>
        )}

        {!customReply && step.actionId && step.actionLabel && (
          <button type="button" className="aria-primary mt-2" onClick={() => runAction(step.actionId)}>
            {step.actionLabel}
          </button>
        )}

        <form onSubmit={handleQuestionSubmit} className="mt-2.5 flex items-center gap-1.5">
          <label htmlFor="aria-guide-ask-input" className="sr-only">
            Ask Aria a question
          </label>
          <input
            id="aria-guide-ask-input"
            type="text"
            value={questionInput}
            onChange={(e) => setQuestionInput(e.target.value)}
            placeholder={
              isNewUserOnboarding ? 'Ask Aria how to build your world...' : 'Ask Aria anything...'
            }
            className="flex-1 rounded-full border border-white/15 bg-black/25 px-3 py-1.5 text-xs text-inherit placeholder:opacity-60 focus:border-cyan-300/60 focus:outline-none"
          />
          <button type="submit" className="aria-icon" aria-label="Send question to Aria">
            <Send size={14} aria-hidden="true" />
          </button>
        </form>

        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Quick questions">
          {faqList.map((item) => (
            <button
              key={item.q}
              type="button"
              className="aria-chip"
              onClick={() =>
                setCustomReply({
                  answer: item.a,
                  actionId: item.actionId,
                  actionLabel: item.actionLabel,
                })
              }
            >
              {item.q}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2.5 flex shrink-0 items-center justify-between gap-2 border-t border-white/10 pt-2.5">
        <div className="flex items-center gap-2">
          <div className="flex gap-1" aria-hidden="true">
            {steps.map((_, i) => (
              <span key={i} className={`aria-dot ${i === stepIndex ? 'is-on' : ''}`} />
            ))}
          </div>
          {isNewUserOnboarding && (
            <button
              type="button"
              onClick={() => {
                dismissNewUserOnboarding();
                close();
              }}
              className="text-[11px] opacity-70 hover:opacity-100 hover:underline"
            >
              Skip guide
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="aria-icon"
            aria-label="Previous tip"
            disabled={stepIndex === 0 && !customReply}
            onClick={() => (customReply ? setCustomReply(null) : setStepIndex((i) => Math.max(0, i - 1)))}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="aria-primary"
            onClick={() => {
              if (customReply) setCustomReply(null);
              else if (last) {
                if (isNewUserOnboarding && buildings.length > 0) {
                  dismissNewUserOnboarding();
                }
                close();
              } else setStepIndex((i) => i + 1);
            }}
          >
            {customReply
              ? 'Back to tour'
              : last
                ? isNewUserOnboarding && buildings.length === 0
                  ? 'Explore map'
                  : 'Finish'
                : 'Next'}
            {!last && !customReply && <ChevronRight size={15} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </section>
  );
};

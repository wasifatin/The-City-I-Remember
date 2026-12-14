import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Volume2, VolumeX, X } from 'lucide-react';
import { useCity } from '@/context/CityContext';
import { futureFx, useFutureFx } from '@/lib/futureFx';

const SEEN_KEY = 'city_guide_seen_v1';

interface Step {
  title: string;
  text: string;
  actionLabel?: string;
  action?: () => void;
}

const FAQ: Array<{ q: string; a: string }> = [
  { q: 'How do I add my memory?', a: 'Press the plus button in the navigation, or the Create button. You will choose a category, write your story, pick a building and a privacy level, then watch your building rise.' },
  { q: 'Who can see my story?', a: 'You decide. Public shows your name, Anonymous shows the story without your identity, and Private is visible only to you.' },
  { q: 'What are the glowing columns?', a: 'Neon beacons mark featured memories. The taller gold one is today’s Memory of the Day.' },
  { q: 'Can I pet the animals?', a: 'Yes. Tap a cat, dog, cow or goat to pet it. Tap a pigeon and the whole flock takes off.' },
  { q: 'How do I take a photo?', a: 'Use the camera button on the left toolbar. It saves a picture of the city to your device.' },
];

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
  const { route, enteredCity, createWizardOpen, openCreateWizard, flyToDistrict, listViewOpen } = useCity();
  const { guide } = useFutureFx();
  const [stepIndex, setStepIndex] = useState(0);
  const [voice, setVoice] = useState(false);
  const [typed, setTyped] = useState('');
  const [faqAnswer, setFaqAnswer] = useState<string | null>(null);
  const reduced = useRef(
    typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  );

  const steps = useMemo<Step[]>(
    () => [
      { title: 'Welcome, I’m Aria', text: 'I’ll show you around The City I Remember. Every building here is a real person’s memory, and there is a place waiting for yours.' },
      { title: 'Move around', text: 'Drag to pan, scroll or pinch to zoom, and tap any building to read its story. Tap an empty spot to close it.' },
      {
        title: 'Six districts',
        text: 'Childhood, friendship, learning, goodbyes, dreams and quiet moments each have their own district and mood.',
        actionLabel: 'Show me one',
        action: () => flyToDistrict('garden-of-bonds'),
      },
      {
        title: 'Share your memory',
        text: 'Choose a category, write your story, pick a building and decide who can see it. Then watch it rise.',
        actionLabel: 'Start creating',
        action: () => openCreateWizard(),
      },
      { title: 'Live city', text: 'Weather shifts with the mood of the stories. Use the layers to connect related memories or travel through the years.' },
      {
        title: 'Your tools',
        text: 'On the left: neon effects, Memory of the Day, a guided tour and photo mode.',
        actionLabel: 'Start the tour',
        action: () => futureFx.setTour(true),
      },
      { title: 'Meet the animals', text: 'Cats, dogs and pigeons roam the town, and cows and goats graze in the Quiet Gardens. Tap one to pet it.' },
      { title: 'Safe and private', text: 'Public, anonymous or private: you are always in control. If a story troubles you, use the report button and our team will review it.' },
    ],
    [flyToDistrict, openCreateWizard]
  );

  const step = steps[Math.min(stepIndex, steps.length - 1)];
  const fullText = faqAnswer ?? step.text;

  // Auto-open once for new visitors after they enter the city.
  useEffect(() => {
    if (!enteredCity || route !== '/') return undefined;
    let seen = false;
    try {
      seen = window.localStorage.getItem(SEEN_KEY) === '1';
    } catch {
      /* ignore */
    }
    if (seen) return undefined;
    const timer = window.setTimeout(() => futureFx.setGuide(true), 1500);
    return () => window.clearTimeout(timer);
  }, [enteredCity, route]);

  const close = useCallback(() => {
    futureFx.setGuide(false);
    setFaqAnswer(null);
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
    try {
      window.localStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* ignore */
    }
  }, []);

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

  if (route !== '/' || listViewOpen || createWizardOpen || !guide) return null;

  const last = stepIndex >= steps.length - 1;
  const speaking = typed.length < fullText.length;

  return (
    <section
      role="dialog"
      aria-label="Aria, your city guide"
      className="aria-card fixed inset-x-3 bottom-3 z-30 md:inset-x-auto md:bottom-5 md:left-[17rem] md:w-[390px]"
    >
      <div className="flex items-start gap-3">
        <GuideAvatar speaking={speaking} size={60} />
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
          <h2 className="mt-1 text-lg leading-tight">{faqAnswer ? 'Good question' : step.title}</h2>
        </div>
      </div>

      <p className="mt-3 min-h-[3.6rem] text-sm leading-relaxed" aria-live="polite">
        {typed}
      </p>

      {!faqAnswer && step.action && step.actionLabel && (
        <button type="button" className="aria-primary mt-2" onClick={step.action}>
          {step.actionLabel}
        </button>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Quick questions">
        {FAQ.map((item) => (
          <button key={item.q} type="button" className="aria-chip" onClick={() => setFaqAnswer(item.a)}>
            {item.q}
          </button>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between">
        <div className="flex gap-1" aria-hidden="true">
          {steps.map((_, i) => (
            <span key={i} className={`aria-dot ${i === stepIndex ? 'is-on' : ''}`} />
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="aria-icon"
            aria-label="Previous tip"
            disabled={stepIndex === 0 && !faqAnswer}
            onClick={() => (faqAnswer ? setFaqAnswer(null) : setStepIndex((i) => Math.max(0, i - 1)))}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="aria-primary"
            onClick={() => {
              if (faqAnswer) setFaqAnswer(null);
              else if (last) close();
              else setStepIndex((i) => i + 1);
            }}
          >
            {faqAnswer ? 'Back to tour' : last ? 'Finish' : 'Next'}
            {!last && !faqAnswer && <ChevronRight size={15} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </section>
  );
};

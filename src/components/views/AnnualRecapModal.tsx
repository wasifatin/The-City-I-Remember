import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CalendarHeart,
  Download,
  Sparkles,
  X,
} from 'lucide-react';
import { DISTRICT_BY_ID } from '@/config/cityDistricts';
import { useCity } from '@/context/CityContext';
import { MusicPlayerControl } from '@/components/experience/MusicPlayerControl';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';
import { useAnnualRecapQuery } from '@/lib/api/hooks';

export const AnnualRecapModal: React.FC = () => {
  const {
    route,
    navigate,
    user,
    recapInitialYear,
    festivalLightsActive,
    setFestivalLightsActive,
  } = useCity();

  const reducedMotion = useReducedMotionPreference();
  const [selectedYear, setSelectedYear] = useState(recapInitialYear);
  const [sceneIdx, setSceneIdx] = useState(0);

  const recapQuery = useAnnualRecapQuery(selectedYear, user?.id ?? null, route === '/recap');

  useEffect(() => {
    if (route !== '/recap') return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') navigate('/');
      else if (e.key === 'ArrowRight') setSceneIdx((i) => Math.min(6, i + 1));
      else if (e.key === 'ArrowLeft') setSceneIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [route, navigate]);

  if (route !== '/recap') return null;

  const recap = recapQuery.data;

  const downloadShareCard = () => {
    if (!recap) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#101820';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(214, 181, 116, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);

    ctx.fillStyle = '#D6B574';
    ctx.font = '600 28px Georgia, serif';
    ctx.fillText('THE CITY I REMEMBER', 96, 140);

    ctx.fillStyle = '#F1E7D0';
    ctx.font = '400 76px Georgia, serif';
    ctx.fillText(`${recap.year} Lantern Recap`, 96, 250);

    ctx.font = '400 38px Georgia, serif';
    ctx.fillStyle = '#849BAA';
    ctx.fillText(`${recap.totalMemories} public memories stood in the skyline`, 96, 360);

    if (recap.personal) {
      ctx.fillStyle = '#D6B574';
      ctx.font = '600 34px Georgia, serif';
      ctx.fillText('Your year in the city', 96, 520);
      ctx.fillStyle = '#F1E7D0';
      ctx.font = '400 44px Georgia, serif';
      ctx.fillText(`${recap.personal.memoriesAdded} memories placed`, 96, 595);
      if (recap.personal.topDistrict) {
        ctx.fillText(
          `Most often in ${DISTRICT_BY_ID[recap.personal.topDistrict]?.name}`,
          96,
          665
        );
      }
      ctx.fillText(`${recap.personal.milestonesCount} milestone fruits`, 96, 735);
    }

    ctx.fillStyle = '#849BAA';
    ctx.font = 'italic 30px Georgia, serif';
    ctx.fillText('Every memory deserves a place to live.', 96, 1220);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `city-i-remember-${recap.year}-recap.png`;
    a.click();
  };

  const scenes = recap
    ? [
        {
          eyebrow: `December 31 · ${recap.year}`,
          headline: 'Another year of quiet lights across the water.',
          body: 'Before the city turns a new page, pause to see what lingered in lamplight this year.',
        },
        {
          eyebrow: 'Homes Raised',
          headline: `${recap.totalMemories} memories found a home.`,
          body: `The busiest month for quiet reflection was ${recap.busiestMonth}.`,
        },
        {
          eyebrow: 'Chapters Most Remembered',
          headline: recap.topCategories[0]?.category
            ? `Most stories spoke of ${recap.topCategories[0].category}.`
            : 'Every chapter found a corner.',
          body: recap.topCategories
            .map((c) => `${c.category} (${c.count})`)
            .join(' · '),
        },
        {
          eyebrow: 'Emotional Atmosphere',
          headline: recap.topEmotions[0]?.emotion
            ? `The air carried ${recap.topEmotions[0].emotion}.`
            : 'Warm lamplight over deep water.',
          body: recap.topEmotions
            .map((e) => `${e.emotion} (${e.count})`)
            .join(' · '),
        },
        {
          eyebrow: 'Neighborhoods',
          headline: recap.districts[0]?.districtId
            ? `${DISTRICT_BY_ID[recap.districts[0].districtId]?.name} shone brightest.`
            : 'Six districts aglow.',
          body: recap.districts
            .slice(0, 4)
            .map((d) => `${DISTRICT_BY_ID[d.districtId]?.name}: ${d.count}`)
            .join(' · '),
        },
        {
          eyebrow: 'Promises & Landmarks',
          headline: `${recap.unfinishedCompleted} unfinished promises reached completion.`,
          body:
            recap.landmarks[0]?.title
              ? `New permanent landmark: ${recap.landmarks[0].title} — "${recap.landmarks[0].inscription}"`
              : 'Every stage—foundation or finished roof—carries dignity.',
        },
        {
          eyebrow: 'Your Year in the City',
          headline: recap.personal
            ? `You placed ${recap.personal.memoriesAdded} ${
                recap.personal.memoriesAdded === 1 ? 'memory' : 'memories'
              } in ${recap.year}.`
            : 'The Festival of Lights awaits outside.',
          body: recap.personal?.topDistrict
            ? `Your footsteps gathered most in ${
                DISTRICT_BY_ID[recap.personal.topDistrict]?.name
              }.`
            : 'Launch the Festival of Lights to watch lanterns drift above every district.',
        },
      ]
    : [];

  const activeScene = scenes[sceneIdx];

  return (
    <section
      aria-label="Annual City Transformation Recap"
      className="fixed inset-0 z-35 flex flex-col justify-between bg-midnight/88 px-6 py-8 backdrop-blur-lg sm:px-12"
    >
      {/* Top Bar: Archive of Years, Sound, Skip */}
      <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarHeart className="h-4 w-4 text-gold" />
          <select
            value={selectedYear}
            onChange={(e) => {
              setSelectedYear(Number(e.target.value));
              setSceneIdx(0);
            }}
            aria-label="Archive of years"
            className="rounded-full border border-gold/30 bg-slate-deep px-3.5 py-1.5 font-ui-label text-xs text-cream"
          >
            {[2026, 2025, 2024, 2023].map((y) => (
              <option key={y} value={y}>
                Year {y}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <MusicPlayerControl compact />

          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 rounded-full border border-muted-blue/30 px-3.5 py-1.5 font-ui-label text-xs text-muted-blue hover:text-cream"
          >
            <span>Skip to city</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Center Scene */}
      <div className="mx-auto max-w-2xl text-center" aria-live="polite">
        {recapQuery.isPending || !activeScene ? (
          <p className="font-serif-editorial text-2xl italic text-cream/80">
            Gathering the year&apos;s window lights…
          </p>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${selectedYear}-${sceneIdx}`}
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
              transition={{ duration: reducedMotion ? 0.01 : 0.45 }}
              className="space-y-5"
            >
              <span className="font-ui-label text-xs tracking-[0.2em] uppercase text-gold">
                {activeScene.eyebrow}
              </span>
              <h1 className="font-serif-editorial text-4xl font-normal text-cream sm:text-6xl leading-tight">
                {activeScene.headline}
              </h1>
              <p className="mx-auto max-w-lg text-base leading-relaxed text-muted-blue">
                {activeScene.body}
              </p>

              {sceneIdx === 6 && (
                <div className="flex flex-wrap justify-center gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setFestivalLightsActive(!festivalLightsActive);
                      navigate('/');
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-gold bg-gold px-6 py-2.5 font-ui-label text-xs font-semibold text-midnight hover:bg-cream"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {festivalLightsActive ? 'Return to Festival of Lights' : 'Launch Festival of Lights'}
                  </button>

                  <button
                    type="button"
                    onClick={downloadShareCard}
                    className="inline-flex items-center gap-2 rounded-full border border-gold/45 bg-gold/12 px-5 py-2.5 font-ui-label text-xs text-cream hover:bg-gold/25"
                  >
                    <Download className="h-3.5 w-3.5 text-gold" />
                    Share card (privacy-safe)
                  </button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="mx-auto flex w-full max-w-xl items-center justify-between">
        <button
          type="button"
          disabled={sceneIdx === 0}
          onClick={() => setSceneIdx((i) => Math.max(0, i - 1))}
          className="inline-flex items-center gap-1.5 rounded-full border border-muted-blue/25 px-4 py-2 font-ui-label text-xs text-muted-blue hover:text-cream disabled:opacity-35"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Previous
        </button>

        <div className="flex gap-1.5">
          {scenes.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setSceneIdx(i)}
              aria-label={`Scene ${i + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                i === sceneIdx ? 'w-6 bg-gold' : 'w-2 bg-muted-blue/35'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          disabled={sceneIdx >= scenes.length - 1}
          onClick={() => setSceneIdx((i) => Math.min(scenes.length - 1, i + 1))}
          className="inline-flex items-center gap-1.5 rounded-full border border-gold/45 px-4 py-2 font-ui-label text-xs text-cream hover:bg-gold/15 disabled:opacity-35"
        >
          Next
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
};

import { GraphicsMode } from './GraphicsMode';
import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Clock, Moon, RotateCcw, Sun } from 'lucide-react';
import { useCity } from '@/context/CityContext';
import { MusicPlayerControl } from '@/components/experience/MusicPlayerControl';

export const EntranceSequence: React.FC = () => {
  const {
    isLoadingCity,
    isCityError,
    retryLoadCity,
    enteredCity,
    enterCity,
    setListViewOpen,
    webglFallbackReason,
    themeMode,
    themePreference,
    setThemePreference,
  } = useCity();

  const isLight = themeMode === 'light';

  return (
    <AnimatePresence>
      {!enteredCity && (
        <motion.div
          key="entrance-overlay"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } }}
          className="fixed inset-0 z-40 flex flex-col justify-between gap-4 overflow-y-auto px-6 py-6 sm:px-12 sm:py-10"
          style={{
            background: isLight
              ? 'radial-gradient(circle at 50% 44%, rgba(238, 243, 247, 0.36) 0%, rgba(238, 243, 247, 0.72) 62%, rgba(238, 243, 247, 0.90) 100%)'
              : 'radial-gradient(circle at 50% 44%, rgba(10, 19, 32, 0.32) 0%, rgba(10, 19, 32, 0.72) 62%, rgba(10, 19, 32, 0.90) 100%)',
          }}
        >
          <img
            src="/entrance-preview.jpg"
            alt=""
            fetchPriority="high"
            className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover"
            style={{ opacity: isLight ? 0.16 : 0.5 }}
          />
          {/* Theme & Sound Toggles — No Navbar */}
          <div className="flex items-center justify-end gap-2.5">
            <div
              role="group"
              aria-label="Theme mode"
              className="diary-card inline-flex items-center gap-0.5 rounded-full p-1"
            >
              <button
                type="button"
                onClick={() => setThemePreference('light')}
                aria-pressed={themePreference === 'light'}
                aria-label="Switch to Day mode"
                className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 font-ui-label text-xs transition ${
                  themePreference === 'light'
                    ? 'bg-gold/18 text-gold'
                    : 'text-cream/80 hover:text-cream'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>Day</span>
              </button>
              <button
                type="button"
                onClick={() => setThemePreference('dark')}
                aria-pressed={themePreference === 'dark'}
                aria-label="Switch to Night mode"
                className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 font-ui-label text-xs transition ${
                  themePreference === 'dark'
                    ? 'bg-gold/18 text-gold'
                    : 'text-cream/80 hover:text-cream'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>Night</span>
              </button>
              <button
                type="button"
                onClick={() => setThemePreference('auto')}
                aria-pressed={themePreference === 'auto'}
                aria-label="Auto day/night from local time"
                title="Match local time automatically"
                className={`inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 font-ui-label text-xs transition ${
                  themePreference === 'auto'
                    ? 'bg-gold/18 text-gold'
                    : 'text-cream/80 hover:text-cream'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Auto</span>
              </button>
            </div>

            <MusicPlayerControl />
          </div>

          {/* Center Moment */}
          <div className="mx-auto max-w-2xl text-center">
            {isLoadingCity ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col items-center gap-4"
              >
                <div className="flex items-center gap-2.5">
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <motion.span
                      key={idx}
                      className="h-2 w-2 rounded-full bg-gold"
                      animate={{ opacity: [0.2, 1, 0.2], scale: [0.85, 1.15, 0.85] }}
                      transition={{ duration: 1.8, repeat: Infinity, delay: idx * 0.22 }}
                    />
                  ))}
                </div>
                <p className="font-serif-editorial text-xl italic text-cream/80">
                  Lighting the first windows across the water…
                </p>
              </motion.div>
            ) : isCityError ? (
              <div className="diary-panel mx-auto max-w-md rounded-2xl p-6 text-center">
                <p className="font-serif-editorial text-2xl text-cream">
                  The city is quiet right now. Try again?
                </p>
                <button
                  type="button"
                  onClick={retryLoadCity}
                  className="mt-5 inline-flex items-center gap-2 rounded-full border border-gold/55 bg-gold/15 px-5 py-2.5 font-ui-label text-xs text-cream hover:bg-gold/25"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Try again
                </button>
              </div>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="mb-5 inline-flex items-center gap-3">
                  <span className="h-px w-8 bg-gold/50" />
                  <span className="font-ui-label text-xs tracking-[0.22em] uppercase text-gold">
                    A living archive
                  </span>
                  <span className="h-px w-8 bg-gold/50" />
                </div>

                <h1 className="font-serif-editorial text-5xl font-normal tracking-tight text-cream sm:text-7xl leading-[1.05]">
                  Every memory has a home.
                </h1>

                <p className="mx-auto mt-6 max-w-lg text-base leading-relaxed text-cream/80 sm:text-lg">
                  Somewhere in this city, a piece of someone&apos;s life is waiting to be
                  discovered.
                </p>

                {!webglFallbackReason && <div className="mt-5"><GraphicsMode /></div>}
                <div className="mt-5">
                  <button
                    type="button"
                    onClick={enterCity}
                    className="group relative inline-flex items-center gap-3 rounded-full border border-gold/60 bg-slate-deep/85 px-8 py-3.5 font-ui-label text-sm font-medium tracking-[0.08em] text-cream shadow-[0_0_32px_rgba(214,181,116,0.22)] transition duration-300 hover:border-gold hover:bg-gold/15 hover:shadow-[0_0_44px_rgba(214,181,116,0.38)]"
                  >
                    <span>Explore the city</span>
                    <span
                      aria-hidden="true"
                      className="inline-block h-1.5 w-1.5 rounded-full bg-gold transition-transform duration-300 group-hover:scale-150"
                    />
                  </button>
                  {!webglFallbackReason && (
                    <button
                      type="button"
                      className="mx-auto mt-2 block px-4 py-3 text-sm text-cream/85 underline underline-offset-4"
                      onClick={() => {
                        setListViewOpen(true);
                        enterCity();
                      }}
                    >
                      Browse without 3D
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </div>

          <div className="text-center">
            <p className="font-serif-editorial text-sm italic text-muted-blue/85">
              &ldquo;Every memory deserves a place to live.&rdquo;
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

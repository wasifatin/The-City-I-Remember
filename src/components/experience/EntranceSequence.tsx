import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Moon, RotateCcw, Sun } from 'lucide-react';
import { useCity } from '@/context/CityContext';
import { MusicPlayerControl } from '@/components/experience/MusicPlayerControl';

export const EntranceSequence: React.FC = () => {
  const {
    isLoadingCity,
    isCityError,
    retryLoadCity,
    enteredCity,
    enterCity,
    themeMode,
    toggleThemeMode,
  } = useCity();

  const isLight = themeMode === 'light';

  return (
    <AnimatePresence>
      {!enteredCity && (
        <motion.div
          key="entrance-overlay"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 1.0, ease: [0.22, 1, 0.36, 1] } }}
          className="fixed inset-0 z-40 flex flex-col justify-between px-6 py-8 sm:px-12 sm:py-10"
          style={{
            background: isLight
              ? 'radial-gradient(circle at 50% 44%, rgba(245, 239, 226, 0.42) 0%, rgba(245, 239, 226, 0.78) 62%, rgba(245, 239, 226, 0.94) 100%)'
              : 'radial-gradient(circle at 50% 44%, rgba(16, 24, 32, 0.34) 0%, rgba(16, 24, 32, 0.78) 62%, rgba(16, 24, 32, 0.94) 100%)',
          }}
        >
          {/* Theme & Sound Toggles — No Navbar */}
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={toggleThemeMode}
              aria-label={isLight ? 'Switch to Dark night mode' : 'Switch to Light daylight mode'}
              aria-pressed={isLight}
              className="diary-card inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 font-ui-label text-xs tracking-wide text-cream/90 transition hover:border-gold/50 hover:text-cream"
            >
              {isLight ? (
                <Sun className="h-3.5 w-3.5 text-gold" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-gold" />
              )}
              <span>{isLight ? 'Light' : 'Night'}</span>
            </button>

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

                <div className="mt-10">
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

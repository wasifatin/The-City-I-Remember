import React, { useEffect, useRef, useState } from 'react';
import { Car, Eye, Footprints, Lightbulb, LogOut } from 'lucide-react';
import { useCity } from '@/context/CityContext';
import { CAR_VARIANT_LABELS } from '@/components/city/streetProps';
import { walkInput, walkMode, useWalkMode } from '@/lib/walkMode';
import { driveInput, driveMode, useDriveMode } from '@/lib/driveMode';

const JOY = 108;

const Joystick: React.FC = () => {
  const knob = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const id = useRef<number | null>(null);
  const update = (clientX: number, clientY: number) => {
    const rect = base.current?.getBoundingClientRect();
    if (!rect) return;
    let x = (clientX - (rect.left + rect.width / 2)) / (JOY / 2);
    let y = (clientY - (rect.top + rect.height / 2)) / (JOY / 2);
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    if (knob.current) knob.current.style.transform = `translate(${x * 30}px, ${y * 30}px)`;
    walkInput.joyStrafe = x;
    walkInput.joyForward = -y;
  };
  const end = () => {
    id.current = null;
    if (knob.current) knob.current.style.transform = 'translate(0,0)';
    walkInput.joyStrafe = 0;
    walkInput.joyForward = 0;
  };
  return (
    <div
      ref={base}
      className="fx-pill pointer-events-auto fixed bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+4.25rem))] left-4 z-30 touch-none rounded-full"
      style={{ width: JOY, height: JOY }}
      onPointerDown={(e) => {
        id.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => id.current === e.pointerId && update(e.clientX, e.clientY)}
      onPointerUp={end}
      onPointerCancel={end}
      aria-label="Movement joystick"
    >
      <div
        ref={knob}
        className="absolute left-1/2 top-1/2 -ml-[26px] -mt-[26px] h-[52px] w-[52px] rounded-full bg-cyan-200/30 ring-1 ring-cyan-200/60"
      />
    </div>
  );
};

/** On-screen guidance, 1st/3rd-person toggle, car driving speedometer, prompt, joystick & exit controls. */
export const WalkModeHud: React.FC = () => {
  const { active, prompt } = useWalkMode();
  const { viewMode, drivingCarId, drivingLabel, headlightsOn, speedKmh } = useDriveMode();
  const { selectedMemoryId } = useCity();
  const [carPickerOpen, setCarPickerOpen] = useState(false);
  const coarse =
    typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);

  useEffect(() => {
    if (!active || drivingCarId) setCarPickerOpen(false);
  }, [active, drivingCarId]);

  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (carPickerOpen) {
          setCarPickerOpen(false);
        } else if (driveMode.get().drivingCarId) {
          driveInput.exitCar = true;
        } else if (!selectedMemoryId) {
          walkMode.exit();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, selectedMemoryId, carPickerOpen]);

  if (!active) return null;
  const isDriving = Boolean(drivingCarId);
  const isFirst = viewMode === 'first';

  return (
    <>
      <div className="fx-pill pointer-events-auto fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-30 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-2 overflow-x-auto whitespace-nowrap rounded-full px-3.5 py-2 font-ui-label text-xs sm:gap-3 sm:px-4">
        {isDriving ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-gold">
              <Car size={15} aria-hidden="true" />
              <span className="font-medium">{drivingLabel ?? 'Zhiguli'}</span>
            </span>
            <span
              aria-live="polite"
              className="rounded-full border border-gold/35 bg-gold/10 px-2 py-0.5 tabular-nums text-[11px] text-cream"
            >
              {speedKmh} km/h
            </span>
            <span className="hidden lg:inline opacity-80">
              WASD drive · Space brake · F lights · V view · E exit
            </span>
            <button
              type="button"
              onClick={() => driveMode.toggleHeadlights()}
              aria-pressed={headlightsOn}
              aria-label={headlightsOn ? 'Turn headlights off' : 'Turn headlights on'}
              title="Toggle headlights (F)"
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] transition ${
                headlightsOn
                  ? 'border-gold/60 bg-gold/20 text-gold'
                  : 'border-cyan-200/35 opacity-80 hover:opacity-100'
              }`}
            >
              <Lightbulb size={13} aria-hidden="true" />
              <span className="hidden sm:inline">{headlightsOn ? 'Lights' : 'Off'}</span>
            </button>
          </>
        ) : (
          <>
            <Footprints size={15} aria-hidden="true" />
            <span className="hidden md:inline">
              WASD move · Shift run · drag look · V view · E drive / read
            </span>
            <span className="md:hidden">{isFirst ? '1st Person' : 'Walking'}</span>
            <button
              type="button"
              aria-expanded={carPickerOpen}
              onClick={() => setCarPickerOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition ${
                carPickerOpen
                  ? 'border-gold/70 bg-gold/20 text-gold'
                  : 'border-gold/40 text-gold hover:bg-gold/15'
              }`}
            >
              <Car size={13} aria-hidden="true" />
              <span>Drive Car</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => driveMode.toggleViewMode()}
          aria-pressed={isFirst}
          aria-label={isFirst ? 'Switch to third-person view' : 'Switch to first-person view'}
          title="Toggle 1st / 3rd person view (V)"
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition ${
            isFirst
              ? 'border-cyan-200/70 bg-cyan-200/20 text-cream'
              : 'border-cyan-200/35 hover:bg-cyan-200/10'
          }`}
        >
          <Eye size={13} aria-hidden="true" />
          <span>{isDriving ? (isFirst ? 'Hood View' : 'Full Car') : isFirst ? '1st Person' : '3rd Person'}</span>
        </button>

        {isDriving ? (
          <button
            type="button"
            className="flex items-center gap-1 rounded-full border border-gold/50 px-2.5 py-1 text-gold hover:bg-gold/15"
            onClick={() => {
              driveInput.exitCar = true;
            }}
          >
            <LogOut size={13} aria-hidden="true" /> Exit Car
          </button>
        ) : (
          <button
            type="button"
            className="flex items-center gap-1 rounded-full border border-cyan-200/40 px-2.5 py-1 hover:bg-cyan-200/10"
            onClick={() => walkMode.exit()}
          >
            <LogOut size={13} aria-hidden="true" /> Exit
          </button>
        )}
      </div>

      {carPickerOpen && !isDriving && (
        <div
          role="menu"
          aria-label="Choose a Zhiguli car to drive"
          className="fx-pill pointer-events-auto fixed bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+3.75rem))] left-1/2 z-35 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-2xl px-3 py-2 font-ui-label text-xs shadow-2xl"
        >
          {CAR_VARIANT_LABELS.map((label, idx) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              onClick={() => {
                setCarPickerOpen(false);
                driveInput.enterNearestVariant = idx as 0 | 1 | 2 | 3;
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-gold/35 px-3 py-1.5 text-cream transition hover:border-gold hover:bg-gold/15 hover:text-gold"
            >
              <Car size={13} className="text-gold" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}

      {prompt && !isDriving && !carPickerOpen && (
        <button
          type="button"
          className={`aria-primary pointer-events-auto fixed left-1/2 z-30 -translate-x-1/2 whitespace-nowrap ${
            coarse
              ? 'bottom-[max(12.25rem,calc(env(safe-area-inset-bottom)+11.75rem))] sm:bottom-24'
              : 'bottom-24'
          }`}
          onClick={() => {
            walkInput.interact = true;
          }}
        >
          <kbd className="rounded border border-black/30 px-1.5 text-[11px]">E</kbd> {prompt}
        </button>
      )}

      {coarse && (
        <>
          <Joystick />
          <button
            type="button"
            className="fx-pill pointer-events-auto fixed bottom-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] right-4 z-30 h-14 w-14 touch-none rounded-full font-ui-label text-xs"
            onPointerDown={() => {
              if (isDriving) driveInput.brake = true;
              else walkInput.run = true;
            }}
            onPointerUp={() => {
              driveInput.brake = false;
              walkInput.run = false;
            }}
            onPointerCancel={() => {
              driveInput.brake = false;
              walkInput.run = false;
            }}
          >
            {isDriving ? 'Brake' : 'Run'}
          </button>
        </>
      )}
    </>
  );
};

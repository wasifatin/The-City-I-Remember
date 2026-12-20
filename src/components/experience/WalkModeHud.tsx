import React, { useEffect, useRef } from 'react';
import { Footprints, LogOut } from 'lucide-react';
import { useCity } from '@/context/CityContext';
import { walkInput, walkMode, useWalkMode } from '@/lib/walkMode';

const JOY = 120;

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
    if (knob.current) knob.current.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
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
      className="fx-pill pointer-events-auto fixed bottom-6 left-6 z-30 touch-none rounded-full"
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

/** On-screen guidance, interaction prompt, joystick (touch) and exit button for third-person walk mode. */
export const WalkModeHud: React.FC = () => {
  const { active, prompt } = useWalkMode();
  const { selectedMemoryId } = useCity();
  const coarse = typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);

  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !selectedMemoryId) walkMode.exit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, selectedMemoryId]);

  if (!active) return null;
  return (
    <>
      <div className="fx-pill pointer-events-auto fixed left-1/2 top-16 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full px-4 py-2 font-ui-label text-xs md:left-auto md:right-5 md:top-5 md:translate-x-0">
        <Footprints size={15} aria-hidden="true" />
        <span className="hidden sm:inline">WASD move · Shift run · drag to look · scroll to zoom · E interact</span>
        <span className="sm:hidden">Walking</span>
        <button
          type="button"
          className="flex items-center gap-1 rounded-full border border-cyan-200/40 px-2.5 py-1 hover:bg-cyan-200/10"
          onClick={() => walkMode.exit()}
        >
          <LogOut size={13} aria-hidden="true" /> Exit
        </button>
      </div>

      {prompt && (
        <button
          type="button"
          className="aria-primary pointer-events-auto fixed bottom-24 left-1/2 z-30 -translate-x-1/2"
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
            className="fx-pill pointer-events-auto fixed bottom-8 right-6 z-30 h-14 w-14 touch-none rounded-full font-ui-label text-xs"
            onPointerDown={() => {
              walkInput.run = true;
            }}
            onPointerUp={() => {
              walkInput.run = false;
            }}
            onPointerCancel={() => {
              walkInput.run = false;
            }}
          >
            Run
          </button>
        </>
      )}
    </>
  );
};

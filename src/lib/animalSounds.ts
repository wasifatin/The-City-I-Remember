let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx = ctx ?? new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(
  c: AudioContext,
  type: OscillatorType,
  from: number,
  to: number,
  start: number,
  dur: number,
  gain: number,
  lowpass = 2400
) {
  const o = c.createOscillator();
  const g = c.createGain();
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = lowpass;
  o.type = type;
  o.frequency.setValueAtTime(from, c.currentTime + start);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), c.currentTime + start + dur);
  g.gain.setValueAtTime(0.0001, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + start + dur * 0.15);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(f).connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.05);
}

/** Short, soft, user-triggered synth sounds (only played when a visitor pets an animal). */
export function playAnimalSound(species: string) {
  const c = audio();
  if (!c) return;
  switch (species) {
    case 'cat':
      tone(c, 'triangle', 720, 520, 0, 0.42, 0.05, 1800);
      break;
    case 'dog':
      tone(c, 'sawtooth', 220, 130, 0, 0.13, 0.05, 1200);
      tone(c, 'sawtooth', 210, 120, 0.2, 0.13, 0.045, 1200);
      break;
    case 'cow':
      tone(c, 'sawtooth', 120, 85, 0, 0.9, 0.045, 700);
      break;
    case 'goat':
      tone(c, 'sawtooth', 420, 330, 0, 0.6, 0.035, 1400);
      tone(c, 'sine', 18, 22, 0, 0.6, 0.0, 400);
      break;
    default:
      tone(c, 'sine', 340, 300, 0, 0.18, 0.04, 900);
      tone(c, 'sine', 330, 290, 0.22, 0.18, 0.035, 900);
  }
}

import { useSyncExternalStore } from 'react';

interface WalkState {
  active: boolean;
  /** Text of the "press E" interaction prompt, or null when nothing is nearby. */
  prompt: string | null;
}

let state: WalkState = { active: false, prompt: null };
const listeners = new Set<() => void>();

function commit(next: WalkState) {
  state = next;
  listeners.forEach((l) => l());
}

/** Mutable per-frame input (not reactive on purpose). Written by keyboard and the on-screen joystick, read by WalkMode. */
export const walkInput = {
  kbForward: 0,
  kbStrafe: 0,
  joyForward: 0,
  joyStrafe: 0,
  run: false,
  interact: false,
};

function resetInput() {
  walkInput.kbForward = 0;
  walkInput.kbStrafe = 0;
  walkInput.joyForward = 0;
  walkInput.joyStrafe = 0;
  walkInput.run = false;
  walkInput.interact = false;
}

export const walkMode = {
  get: (): WalkState => state,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  enter() {
    if (!state.active) commit({ active: true, prompt: null });
  },
  exit() {
    resetInput();
    if (state.active || state.prompt) commit({ active: false, prompt: null });
  },
  toggle() {
    if (state.active) walkMode.exit();
    else walkMode.enter();
  },
  setPrompt(prompt: string | null) {
    if (state.prompt !== prompt) commit({ ...state, prompt });
  },
};

export function useWalkMode(): WalkState {
  return useSyncExternalStore(walkMode.subscribe, walkMode.get, walkMode.get);
}

"use client";

import { create } from "zustand";
import { type Action, applyAction, tick } from "@/domain/actions";
import type { DomainError, Result } from "@/domain/core";
import type { DemoState } from "@/domain/types";
import { createSeed } from "@/mock/seed";
import { clock } from "./clock";
import { parsePersisted, readStorage, serialize, writeStorage } from "./persistence";

export interface DemoStore {
  state: DemoState;
  /** False until the persisted state has been read in the browser. */
  hydrated: boolean;
  lastError: DomainError | null;
  /** Apply one domain action atomically. Returns the domain result for inline UI feedback. */
  dispatch: (action: Action) => Result;
  /** Restore the seeded world for every role (atomic). */
  reset: () => void;
  hydrate: () => void;
  runTick: () => void;
  /** Replace state from another tab (storage event). */
  receive: (raw: string | null) => void;
}

export const useDemoStore = create<DemoStore>((set, get) => ({
  // The static HTML renders against a seed; the browser swaps in persisted state on hydrate.
  state: createSeed(0),
  hydrated: false,
  lastError: null,

  dispatch: (action) => {
    const now = clock.now();
    const result = applyAction(get().state, action, { now });
    if (result.ok) {
      set({ state: result.state, lastError: null });
      writeStorage(serialize(result.state, now));
    } else {
      set({ lastError: result.error });
    }
    return result;
  },

  reset: () => {
    const now = clock.now();
    const state = createSeed(now);
    set({ state, lastError: null });
    writeStorage(serialize(state, now));
  },

  hydrate: () => {
    const now = clock.now();
    const raw = readStorage();
    const persisted = parsePersisted(raw);
    if (raw && !persisted)
      console.warn("[MediLink demo] Stored demo data was invalid or outdated; restored the seed.");
    const state = persisted ?? createSeed(now);
    if (!persisted) writeStorage(serialize(state, now));
    set({ state, hydrated: true });
  },

  runTick: () => {
    const now = clock.now();
    const current = get().state;
    const next = tick(current, { now });
    if (next !== current) {
      set({ state: next });
      writeStorage(serialize(next, now));
    }
  },

  receive: (raw) => {
    const persisted = parsePersisted(raw);
    if (persisted) set({ state: persisted });
    else if (raw === null) set({ state: createSeed(clock.now()) });
  },
}));

/** Stable reference to the whole world; derive views with useMemo in components. */
export const useDemoState = () => useDemoStore((s) => s.state);
export const useHydrated = () => useDemoStore((s) => s.hydrated);
export const useDispatch = () => useDemoStore((s) => s.dispatch);

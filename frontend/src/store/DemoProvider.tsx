"use client";

import { useEffect, useState } from "react";
import { clock } from "./clock";
import { useDemoStore } from "./demo-store";
import { STORAGE_KEY } from "./persistence";

const TICK_MS = 1000;

/** Hydrates persisted demo state, keeps tabs in sync and runs time-based demo rules. */
export function DemoProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const { hydrate, runTick, receive } = useDemoStore.getState();
    hydrate();
    runTick();
    const id = window.setInterval(runTick, TICK_MS);
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) receive(e.newValue);
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return <>{children}</>;
}

/** Current time for rendering relative labels; refreshes every `intervalMs`. */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => clock.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(clock.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

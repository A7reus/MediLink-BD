import type { DemoState } from "@/domain/types";
import { SCHEMA_VERSION } from "@/mock/seed";

export const STORAGE_KEY = "medilink-bd-demo";

interface Envelope {
  v: number;
  savedAt: number;
  state: DemoState;
}

const ARRAY_KEYS: (keyof DemoState)[] = [
  "variants",
  "pharmacies",
  "batches",
  "reservations",
  "orders",
  "sales",
  "adjustments",
  "distributors",
  "catalog",
  "purchaseOrders",
  "institutions",
  "donors",
  "requests",
  "responses",
  "bloodStock",
  "bloodAdjustments",
  "applied",
];

/** Structural check of a persisted payload. Anything unexpected → null (caller falls back to the seed). */
export function parsePersisted(raw: string | null): DemoState | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const env = data as Partial<Envelope>;
  if (env.v !== SCHEMA_VERSION || !env.state || typeof env.state !== "object") return null;
  const s = env.state as Partial<DemoState>;
  if (s.schemaVersion !== SCHEMA_VERSION) return null;
  if (typeof s.seededAt !== "number" || !s.counters || typeof s.counters.order !== "number") return null;
  if (!s.account || !s.profile || typeof s.profile.locale !== "string") return null;
  for (const k of ARRAY_KEYS) if (!Array.isArray(s[k])) return null;
  if (s.batches!.some((b) => typeof b.onHand !== "number" || b.onHand < 0)) return null;
  return s as DemoState;
}

export function serialize(state: DemoState, now: number): string {
  const env: Envelope = { v: SCHEMA_VERSION, savedAt: now, state };
  return JSON.stringify(env);
}

export function readStorage(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function writeStorage(value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Private mode / quota: the demo keeps working in memory.
  }
}

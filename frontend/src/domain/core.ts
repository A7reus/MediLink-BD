import type { DemoState, Money } from "./types";

/** Result of a domain transition. Transitions never mutate their input. */
export type Result<T = DemoState> = { ok: true; state: T } | { ok: false; error: DomainError };

export type DomainErrorCode =
  | "not_found"
  | "invalid_quantity"
  | "insufficient_stock"
  | "invalid_transition"
  | "duplicate"
  | "validation"
  | "rx_required"
  | "not_eligible";

export interface DomainError {
  code: DomainErrorCode;
  message: string;
  /** Structured details for UI (e.g. available quantity at revalidation). */
  details?: Record<string, unknown>;
}

export const ok = <T>(state: T): Result<T> => ({ ok: true, state });
export const fail = (
  code: DomainErrorCode,
  message: string,
  details?: Record<string, unknown>,
): Result<never> => ({
  ok: false,
  error: { code, message, details },
});

/** Context injected into every transition so tests and screenshots are deterministic. */
export interface Ctx {
  now: number;
}

export const isPositiveInt = (n: unknown): n is number =>
  typeof n === "number" && Number.isInteger(n) && n > 0;

// ---------------------------------------------------------------- money

export const taka = (whole: number): Money => Math.round(whole * 100);

/** Format integer paisa as BDT the way Figma shows it: ৳1,240 or ৳1.50 or ৳1,79,640 (South-Asian grouping). */
export function formatBDT(value: Money, opts: { sign?: boolean } = {}): string {
  const neg = value < 0;
  const abs = Math.abs(value);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const s = groupIndian(whole) + (frac ? "." + String(frac).padStart(2, "0") : "");
  return `${neg ? "−" : opts.sign ? "+" : ""}৳${s}`;
}

export function groupIndian(n: number): string {
  const s = String(Math.trunc(n));
  if (s.length <= 3) return s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${last3}`;
}

/** Keep the idempotency log bounded. */
export function remember(state: DemoState, key: string): DemoState {
  const applied = [...state.applied, key];
  return { ...state, applied: applied.length > 500 ? applied.slice(-500) : applied };
}

export const pad = (n: number, width = 4) => String(n).padStart(width, "0");

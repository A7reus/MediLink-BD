/**
 * Pure helpers for U05 checkout: URL parsing, address validation and mapping MockApi results
 * to what the screen does next. Kept free of React so the rules are unit-tested directly.
 */
import type { Result } from "@/domain/core";
import type { Fulfilment } from "@/domain/types";
import type { MessageKey } from "@/i18n";

/** Bundled fictional sample prescriptions. Only the chosen file name is attached to the order. */
export const SAMPLE_PRESCRIPTIONS: { file: string; label: MessageKey }[] = [
  { file: "prescription-demo.jpg", label: "checkout.sampleHandwritten" },
  { file: "prescription-demo-2.png", label: "checkout.samplePrinted" },
];

export interface CheckoutParams {
  pharmacy: string | null;
  variant: string | null;
  qty: number | null;
  fulfilment: Fulfilment | null;
  demoStockChanged: boolean;
  /** `?demo=upload-fails`: the first prescription upload attempt fails so retry can be shown. */
  demoUploadFails: boolean;
}

export function parseCheckoutParams(params: { get(name: string): string | null }): CheckoutParams {
  const raw = params.get("qty");
  const qty = raw && /^\d+$/.test(raw) && Number(raw) >= 1 ? Number(raw) : null;
  const f = params.get("fulfilment");
  return {
    pharmacy: params.get("pharmacy"),
    variant: params.get("variant"),
    qty,
    fulfilment: f === "pickup" || f === "courier" ? f : null,
    demoStockChanged: params.get("demo") === "stock-changed",
    demoUploadFails: params.get("demo") === "upload-fails",
  };
}

/** `?demo=stock-changed` (35:1276): pretend only ~60 % is left (20 → 12), never more than real. */
export const demoAvailable = (qty: number, available: number) => Math.min(available, Math.floor(qty * 0.6));

export interface AddressForm {
  recipient: string;
  phone: string;
  line: string;
  area: string;
}

export type AddressErrors = Partial<Record<"recipient" | "phone" | "line", MessageKey>>;

/** Demo phone: digits (or masked X), spaces, dashes and an optional leading + — at least 6 symbols. */
const PHONE = /^\+?[0-9Xx][0-9Xx\s-]{4,}[0-9Xx]$/;

export function validateAddress(a: AddressForm): AddressErrors {
  const e: AddressErrors = {};
  if (!a.recipient.trim()) e.recipient = "checkout.errRecipient";
  if (!PHONE.test(a.phone.trim())) e.phone = "checkout.errPhone";
  if (a.line.trim().length < 4) e.line = "checkout.errAddress";
  return e;
}

export type SubmitOutcome =
  | { kind: "placed"; orderId: string }
  | { kind: "existing"; orderId: string }
  | { kind: "stock"; available: number }
  | { kind: "price"; unitPrice: number }
  | { kind: "rx" }
  | { kind: "error"; message: MessageKey };

/** Map a `createOrder` result to the next UI step (domain errors → friendly copy). */
export function submitOutcome(result: Result): SubmitOutcome {
  if (result.ok) return { kind: "placed", orderId: result.state.orders[0].id };
  const { code, details } = result.error;
  if (code === "duplicate" && typeof details?.orderId === "string")
    return { kind: "existing", orderId: details.orderId };
  if (code === "insufficient_stock") return { kind: "stock", available: Number(details?.available ?? 0) };
  if (code === "validation" && typeof details?.unitPrice === "number")
    return { kind: "price", unitPrice: details.unitPrice };
  if (code === "rx_required") return { kind: "rx" };
  if (code === "validation" && /pickup-only/i.test(result.error.message))
    return { kind: "error", message: "checkout.errNotEligible" };
  return { kind: "error", message: "checkout.errGeneric" };
}

/** Idempotency key for one checkout mount (repeat clicks / retries reuse it). */
export function newClientToken(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return `chk-${c.randomUUID()}`;
  return `chk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Simulated prescription upload (the demo never sends a real file). `uploading` is an explicit,
 * short simulated operation; `error` keeps the chosen file so "Try again" re-sends the same one.
 */
export type RxUpload =
  | { status: "idle" }
  | { status: "uploading"; file: string; attempt: number }
  | { status: "done"; file: string }
  | { status: "error"; file: string; attempt: number };

/** Length of the simulated upload. */
export const RX_UPLOAD_MS = 700;

/** Start (or retry) uploading `file`; a retry of the same file counts as the next attempt. */
export function startRxUpload(prev: RxUpload, file: string): RxUpload {
  const attempt = prev.status === "error" && prev.file === file ? prev.attempt + 1 : 1;
  return { status: "uploading", file, attempt };
}

/** Outcome of a finished simulated upload: with `failFirst`, only the first attempt fails. */
export function finishRxUpload(prev: RxUpload, failFirst: boolean): RxUpload {
  if (prev.status !== "uploading") return prev;
  return failFirst && prev.attempt === 1
    ? { status: "error", file: prev.file, attempt: prev.attempt }
    : { status: "done", file: prev.file };
}

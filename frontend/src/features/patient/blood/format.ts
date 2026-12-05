/**
 * Locale-aware labels for the blood screens (pure — no React). Figma EN: "6:08 pm", "today 9:00 pm";
 * BN (34:785): "আজ, রাত ৯:০০".
 */
import type { BloodComponent, BloodRequest, Locale } from "@/domain/types";
import { localizeDigits, translate } from "@/i18n/core";
import type { MessageKey } from "@/i18n";

function bnPeriod(h: number) {
  if (h >= 4 && h < 6) return "ভোর";
  if (h >= 6 && h < 12) return "সকাল";
  if (h >= 12 && h < 15) return "দুপুর";
  if (h >= 15 && h < 18) return "বিকাল";
  if (h >= 18 && h < 20) return "সন্ধ্যা";
  return "রাত";
}

/** "6:08 pm" / "সন্ধ্যা ৬:০৮". */
export function timeLabel(ts: number, locale: Locale): string {
  const d = new Date(ts);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const h12 = h % 12 === 0 ? 12 : h % 12;
  if (locale === "bn") return `${bnPeriod(h)} ${localizeDigits(`${h12}:${m}`, "bn")}`;
  return `${h12}:${m} ${h < 12 ? "am" : "pm"}`;
}

function dayDiff(ts: number, now: number) {
  const a = new Date(ts);
  const b = new Date(now);
  const da = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const db = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((da - db) / 86_400_000);
}

/** Day word: "today" / "tomorrow" / "5 Dec" (capitalised variant for field values). */
export function dayLabel(ts: number, now: number, locale: Locale, cap = false): string {
  const diff = dayDiff(ts, now);
  if (diff === 0) return translate(locale, cap ? "blood.todayCap" : "blood.today");
  if (diff === 1) return translate(locale, cap ? "blood.tomorrowCap" : "blood.tomorrow");
  const d = new Date(ts);
  const month = d.toLocaleString(locale === "bn" ? "bn-BD" : "en-GB", { month: "short" });
  return `${localizeDigits(d.getDate(), locale)} ${month}`;
}

/** "today 9:00 pm" (EN) / "আজ রাত ৯:০০" (BN). */
export function whenLabel(ts: number, now: number, locale: Locale): string {
  return `${dayLabel(ts, now, locale)} ${timeLabel(ts, locale)}`;
}

export const componentKey = (c: BloodComponent) => `blood.component.${c}` as MessageKey;

/** "Red cells · 2 units" */
export function requestWhat(r: Pick<BloodRequest, "component" | "units">, locale: Locale): string {
  const comp =
    r.component === "unknown"
      ? translate(locale, "blood.componentUnknownTitle")
      : translate(locale, componentKey(r.component));
  return `${comp} · ${translate(locale, r.units === 1 ? "blood.unit" : "blood.units", { n: r.units })}`;
}

/** Bangla-digit aware blood group (digits only; "+"/"-" use the typographic minus as in Figma). */
export const groupLabel = (g: string) => g.replace("-", "−");

const BN_PLACES: Record<string, string> = {
  "Savar Health Centre (demo)": "সাভার হেলথ সেন্টার (ডেমো)",
  "Savar Health Centre": "সাভার হেলথ সেন্টার",
};

/** Facility names as in the Bangla frame 34:785 ("সাভার হেলথ সেন্টার (ডেমো)"). */
export const placeName = (name: string, locale: Locale) =>
  locale === "bn" ? (BN_PLACES[name] ?? name) : name;

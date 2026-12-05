import type { Locale } from "@/domain/types";
import { localizeDigits, translate } from "@/i18n/core";
import { clockLabel } from "@/i18n/medicine";

const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EN_MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const BN_MONTHS = [
  "জানুয়ারি",
  "ফেব্রুয়ারি",
  "মার্চ",
  "এপ্রিল",
  "মে",
  "জুন",
  "জুলাই",
  "আগস্ট",
  "সেপ্টেম্বর",
  "অক্টোবর",
  "নভেম্বর",
  "ডিসেম্বর",
];

/** ISO date ("2026-07-14") or epoch ms → parts in local time (ISO dates are calendar dates). */
function parts(value: string | number) {
  if (typeof value === "string") {
    const [y, m, d] = value.slice(0, 10).split("-").map(Number);
    return { y, m: m - 1, d };
  }
  const dt = new Date(value);
  return { y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate() };
}

/** "14 Jul 2026" (EN) / "১৪ জুলাই ২০২৬" (BN). */
export function shortDate(value: string | number, locale: Locale): string {
  const { y, m, d } = parts(value);
  if (locale === "bn") return localizeDigits(`${d} ${BN_MONTHS[m]} ${y}`, "bn");
  return `${d} ${EN_MONTHS[m]} ${y}`;
}

/** "2 February 2026" (EN) / "২ ফেব্রুয়ারি ২০২৬" (BN). */
export function longDate(value: string | number, locale: Locale): string {
  const { y, m, d } = parts(value);
  if (locale === "bn") return localizeDigits(`${d} ${BN_MONTHS[m]} ${y}`, "bn");
  return `${d} ${EN_MONTHS_LONG[m]} ${y}`;
}

/** "9:00 pm" (EN) / "রাত ৯:০০" (BN). Minutes are always shown, as in 28:6212. */
export function clockTime(ts: number, locale: Locale): string {
  const dt = new Date(ts);
  const h24 = dt.getHours();
  const h = h24 % 12 || 12;
  const mm = String(dt.getMinutes()).padStart(2, "0");
  const text = `${h}:${mm} ${h24 < 12 ? "am" : "pm"}`;
  if (locale === "en") return text;
  // clockLabel drops ":00"; keep the minutes like the EN copy.
  return clockLabel(text, "bn")
    .replace(/(\d|[০-৯])টা$/, "$1")
    .replace(/ ([০-৯]+)$/, ` $1:০০`);
}

export type DayKind = "today" | "tomorrow" | "other";

export function dayKind(ts: number, now: number): DayKind {
  const a = new Date(ts);
  const b = new Date(now);
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(a) - day(b)) / 86_400_000);
  return diff === 0 ? "today" : diff === 1 ? "tomorrow" : "other";
}

/** "Needed by today, 9:00 pm". */
export function neededByLabel(ts: number, now: number, locale: Locale): string {
  const time = clockTime(ts, locale);
  const kind = dayKind(ts, now);
  if (kind === "today") return translate(locale, "donor.neededToday", { time });
  if (kind === "tomorrow") return translate(locale, "donor.neededTomorrow", { time });
  return translate(locale, "donor.neededOn", { date: shortDate(ts, locale), time });
}

/** "Today 8:15 pm". */
export function appointmentLabel(ts: number, now: number, locale: Locale): string {
  const time = clockTime(ts, locale);
  const kind = dayKind(ts, now);
  if (kind === "today") return translate(locale, "donor.today", { time });
  if (kind === "tomorrow") return translate(locale, "donor.tomorrow", { time });
  return translate(locale, "donor.onDate", { date: shortDate(ts, locale), time });
}

/** "Savar Health Centre (demo)" → "Savar Health Centre". */
export const withoutDemo = (name: string) => name.replace(/\s*\(demo\)\s*$/i, "");

export const pluralKey = (n: number): "one" | "other" => (n === 1 ? "one" : "other");

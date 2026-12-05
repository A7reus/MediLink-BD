import type { BloodComponent, Locale } from "@/domain/types";
import { localizeDigits, type TFunction } from "@/i18n";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EN_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function startOfDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** "6:08 pm" (Figma staff time style), Bangla digits in `bn`. */
export function clockTime(ts: number, locale: Locale, t: TFunction): string {
  const d = new Date(ts);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return localizeDigits(`${h12}:${m} ${t(h < 12 ? "inst.am" : "inst.pm")}`, locale);
}

/** "7 Dec" */
export function shortDate(ts: number, locale: Locale): string {
  const d = new Date(ts);
  if (locale === "bn") return new Intl.DateTimeFormat("bn-BD", { day: "numeric", month: "short" }).format(d);
  return `${d.getDate()} ${EN_MONTHS[d.getMonth()]}`;
}

/** "Friday 5 Dec 2026" */
export function longDate(ts: number, locale: Locale): string {
  const d = new Date(ts);
  if (locale === "bn")
    return new Intl.DateTimeFormat("bn-BD", {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(d);
  return `${EN_WEEKDAYS[d.getDay()]} ${d.getDate()} ${EN_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export type DayKind = "today" | "tomorrow" | "yesterday" | "date";

export function dayKind(ts: number, now: number): DayKind {
  const diff = Math.round((startOfDay(ts) - startOfDay(now)) / DAY);
  return diff === 0 ? "today" : diff === 1 ? "tomorrow" : diff === -1 ? "yesterday" : "date";
}

/** "Today 9:00 pm" · "Tomorrow 10:00 am" · "7 Dec, 11:00 am" */
export function dayTime(ts: number, now: number, locale: Locale, t: TFunction): string {
  const time = clockTime(ts, locale, t);
  const k = dayKind(ts, now);
  if (k === "today") return t("inst.todayAt", { time });
  if (k === "tomorrow") return t("inst.tomorrowAt", { time });
  return t("inst.dateAt", { date: shortDate(ts, locale), time });
}

/** "Today 7:40 pm" · "Yesterday" · "3 Dec" (I02 last-updated column). */
export function updatedLabel(ts: number, now: number, locale: Locale, t: TFunction): string {
  const k = dayKind(ts, now);
  if (k === "today") return t("inst.todayAt", { time: clockTime(ts, locale, t) });
  if (k === "yesterday") return t("inst.yesterday");
  return shortDate(ts, locale);
}

/** "in 2 h 48 m" · "in 15 h" · "in 2 d" · "overdue". */
export function relativeUntil(ts: number, now: number, t: TFunction): string {
  const ms = ts - now;
  if (ms <= 0) return t("inst.overdue");
  if (ms >= 2 * DAY) return t("inst.inDays", { n: Math.floor(ms / DAY) });
  const h = Math.floor(ms / HOUR);
  const m = Math.floor((ms % HOUR) / MIN);
  if (h >= 10) return t("inst.inHours", { n: Math.round(ms / HOUR) });
  if (h === 0) return t("inst.inMinutes", { n: m });
  return t("inst.inHoursMinutes", { h, m });
}

export function componentLabel(c: BloodComponent, t: TFunction): string {
  return t(`inst.component.${c}`);
}

export function unitsLabel(n: number, t: TFunction): string {
  return t(n === 1 ? "inst.unit" : "inst.units", { n });
}

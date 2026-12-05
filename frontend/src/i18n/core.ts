import type { Locale } from "@/domain/types";
import { bn } from "./bn";
import { en, type MessageKey, type Messages } from "./en";

/* Pure i18n helpers (no React / store) — safe in server components, tests and data builders. */

export const DICTIONARIES: Record<Locale, Messages> = { en, bn };
export const LOCALES: Locale[] = ["en", "bn"];

export type TranslateVars = Record<string, string | number>;
export type TFunction = (key: MessageKey, vars?: TranslateVars) => string;

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

/** Replace Western digits with Bangla digits when the locale is `bn` (Figma BN frames use them). */
export function localizeDigits(text: string | number, locale: Locale): string {
  const s = String(text);
  return locale === "bn" ? s.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]) : s;
}

/** Integer/decimal with Indian grouping (1,23,456) in the locale's digits. */
export function formatNumber(n: number, locale: Locale): string {
  const [int, frac] = String(Math.abs(n)).split(".");
  const last3 = int.slice(-3);
  const rest = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  const grouped = rest ? `${rest},${last3}` : last3;
  return localizeDigits(`${n < 0 ? "-" : ""}${grouped}${frac ? `.${frac}` : ""}`, locale);
}

/** Pure translate — usable outside React (tests, metadata). Numbers in vars are localised. */
export function translate(locale: Locale, key: MessageKey, vars?: TranslateVars): string {
  const template = DICTIONARIES[locale][key] ?? en[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => {
    const v = vars[name];
    if (v === undefined) return m;
    return typeof v === "number" ? formatNumber(v, locale) : v;
  });
}

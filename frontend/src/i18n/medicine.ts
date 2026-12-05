/**
 * Locale-aware labels for medicines, quantities, distances and areas (pure — no React).
 * Data in the store is English (as in the Figma EN frames); Bangla labels follow 34:615
 * ("প্যারাসিটামল ৫০০ মি.গ্রা. · ট্যাবলেট", "২০টি ট্যাবলেট", "৫ কিমি").
 */
import type { Locale, MedicineVariant } from "@/domain/types";
import type { MessageKey } from "./en";
import { localizeDigits, translate } from "./core";

type PackLabel = NonNullable<MedicineVariant["pack"]>["label"];
export type UnitName = MedicineVariant["unit"] | PackLabel;

const BN_GENERIC: Record<string, string> = {
  Paracetamol: "প্যারাসিটামল",
  "Oral rehydration salts": "খাবার স্যালাইন",
  Cetirizine: "সেটিরিজিন",
  Amlodipine: "অ্যামলোডিপিন",
  Omeprazole: "ওমিপ্রাজল",
  Metformin: "মেটফরমিন",
  Salbutamol: "সালবিউটামল",
  "Insulin glargine": "ইনসুলিন গ্লারজিন",
  Losartan: "লোসারটান",
  Montelukast: "মন্টেলুকাস্ট",
  Ibuprofen: "আইবুপ্রোফেন",
  Pantoprazole: "প্যান্টোপ্রাজল",
  Domperidone: "ডমপেরিডন",
  "Aluminium hydroxide + magnesium hydroxide": "অ্যালুমিনিয়াম হাইড্রক্সাইড + ম্যাগনেসিয়াম হাইড্রক্সাইড",
  Fexofenadine: "ফেক্সোফেনাডিন",
  Azithromycin: "অ্যাজিথ্রোমাইসিন",
  Amoxicillin: "অ্যামোক্সিসিলিন",
  Ciprofloxacin: "সিপ্রোফ্লক্সাসিন",
  Metronidazole: "মেট্রোনিডাজল",
  Atorvastatin: "অ্যাটরভাস্ট্যাটিন",
  Bisoprolol: "বিসোপ্রোলল",
  Gliclazide: "গ্লিক্লাজাইড",
  "Calcium carbonate + vitamin D3": "ক্যালসিয়াম কার্বোনেট + ভিটামিন ডি৩",
  Zinc: "জিংক",
};

/** Names that are not "<generic> <strength>". */
const BN_NAME: Record<string, string> = {
  "ORS sachet": "ওআরএস স্যাশে",
  "Antacid suspension 200 ml": "অ্যান্টাসিড সাসপেনশন ২০০ মি.লি.",
  "Calcium + vitamin D3 500 mg": "ক্যালসিয়াম + ভিটামিন ডি৩ ৫০০ মি.গ্রা.",
};

const BN_FORM: Record<string, string> = {
  Tablet: "ট্যাবলেট",
  "Extended-release tablet": "এক্সটেন্ডেড-রিলিজ",
  Syrup: "সিরাপ",
  Sachet: "স্যাশে",
  Capsule: "ক্যাপসুল",
  Inhaler: "ইনহেলার",
  Pen: "পেন",
  Suspension: "সাসপেনশন",
};

const BN_DESCRIPTOR: Record<string, string> = {
  "60 ml bottle": "৬০ মি.লি. বোতল",
  "Oral rehydration salts · 20.5 g": "খাবার স্যালাইন · ২০.৫ গ্রাম",
  "Tablet · antihistamine": "ট্যাবলেট · অ্যান্টিহিস্টামিন",
  "Inhaler · 200 doses": "ইনহেলার · ২০০ ডোজ",
  "Pen · cold-chain": "পেন · ঠান্ডায় সংরক্ষণ",
  "Suspension · 200 ml bottle": "সাসপেনশন · ২০০ মি.লি. বোতল",
  "100 ml bottle": "১০০ মি.লি. বোতল",
};

const BN_AREA: Record<string, string> = {
  Savar: "সাভার",
  Dhamrai: "ধামরাই",
  Ashulia: "আশুলিয়া",
  Hemayetpur: "হেমায়েতপুর",
  Nabinagar: "নবীনগর",
  Aminbazar: "আমিনবাজার",
  Baipail: "বাইপাইল",
  Zirabo: "জিরাবো",
  Dhaka: "ঢাকা",
};

/** "500 mg" → "৫০০ মি.গ্রা." (units and digits). */
function bnStrength(text: string): string {
  return localizeDigits(
    text
      .replace(/\bmcg\b/g, "মাইক্রোগ্রাম")
      .replace(/\bmg\b/g, "মি.গ্রা.")
      .replace(/\bml\b/g, "মি.লি.")
      .replace(/\bIU\b/g, "আইইউ")
      .replace(/\bg\b/g, "গ্রাম"),
    "bn",
  );
}

/** Display name incl. strength, e.g. "Paracetamol 500 mg". */
export function medicineName(v: Pick<MedicineVariant, "name" | "generic">, locale: Locale): string {
  if (locale === "en") return v.name;
  if (BN_NAME[v.name]) return BN_NAME[v.name];
  const generic = BN_GENERIC[v.generic];
  if (generic && v.name.startsWith(v.generic))
    return `${generic}${bnStrength(v.name.slice(v.generic.length))}`;
  return bnStrength(v.name);
}

/** Generic name in running text: "paracetamol" (EN lower-case as in 28:2808) / "প্যারাসিটামল". */
export function genericName(generic: string, locale: Locale): string {
  if (locale === "bn") return BN_GENERIC[generic] ?? generic;
  return generic.toLowerCase();
}

export function formLabel(form: string, locale: Locale): string {
  return locale === "bn" ? (BN_FORM[form] ?? form) : form;
}

export function descriptorLabel(descriptor: string, locale: Locale): string {
  return locale === "bn" ? (BN_DESCRIPTOR[descriptor] ?? bnStrength(descriptor)) : descriptor;
}

/** "tablet" / "tablets" (EN), "ট্যাবলেট" (BN). */
export function unitLabel(unit: UnitName, count: number, locale: Locale): string {
  const key = `unit.${unit}.${count === 1 ? "one" : "other"}` as MessageKey;
  return translate(locale, key);
}

/** "20 tablets" / "২০টি ট্যাবলেট". */
export function quantityLabel(n: number, unit: UnitName, locale: Locale): string {
  return translate(locale, "fmt.qty", { n, unit: unitLabel(unit, n, locale) });
}

/** "1.0 km" below 10 km, "12 km" from 10 km (as in 18:271); Bangla digits + "কিমি". */
export function distanceLabel(km: number, locale: Locale): string {
  const n = km < 10 ? km.toFixed(1) : String(Math.round(km));
  return translate(locale, "fmt.km", { n: localizeDigits(n, locale) });
}

/**
 * Approximate straight-line distance, labelled as such: "≈ 3.2 km aerial" / "≈ ৩.২ কিমি (সরলরেখায়)".
 * Never a road distance or travel time.
 */
export function aerialDistanceLabel(km: number, locale: Locale): string {
  const n = km < 10 ? km.toFixed(1) : String(Math.round(km));
  return translate(locale, "fmt.kmAerial", { n: localizeDigits(n, locale) });
}

export function kmLabel(km: number, locale: Locale): string {
  return translate(locale, "fmt.km", { n: km });
}

/** Age phrase for stock sync labels: "2 min ago", "26 h ago", "just now". */
export function ageLabel(minutes: number, locale: Locale): string {
  if (minutes < 1) return translate(locale, "fmt.justNow");
  if (minutes < 60) return translate(locale, "fmt.minAgo", { n: minutes });
  return translate(locale, "fmt.hAgo", { n: Math.floor(minutes / 60) });
}

/** "11:00 pm" → "11 pm" (EN) / "রাত ১১টা" (BN). */
export function clockLabel(time: string, locale: Locale): string {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i.exec(time.trim());
  if (!m) return localizeDigits(time, locale);
  const [, h, min, ap] = m;
  const minutes = min && min !== "00" ? `:${min}` : "";
  if (locale === "en") return `${h}${minutes} ${ap.toLowerCase()}`;
  const hour = Number(h);
  const pm = ap.toLowerCase() === "pm";
  const part = !pm
    ? "সকাল"
    : hour === 12 || hour < 4
      ? "দুপুর"
      : hour < 6
        ? "বিকাল"
        : hour < 8
          ? "সন্ধ্যা"
          : "রাত";
  return `${part} ${localizeDigits(`${h}${minutes}`, "bn")}${minutes ? "" : "টা"}`;
}

/** "Savar, Dhaka" → "সাভার, ঢাকা" in Bangla. */
export function areaLabel(area: string, locale: Locale): string {
  if (locale === "en") return area;
  return area
    .split(",")
    .map((part) => BN_AREA[part.trim()] ?? part.trim())
    .join(", ");
}

/** Locality only: "Savar" / "সাভার". */
export function areaShortLabel(area: string, locale: Locale): string {
  return areaLabel(area.split(",")[0].trim(), locale);
}

/** Money already formatted (e.g. "৳6") with Bangla digits when needed. */
export function localMoney(formatted: string, locale: Locale): string {
  return localizeDigits(formatted, locale);
}

/** "Paracetamol 500 mg · Tablet"; the form is dropped when the name already says it ("ORS sachet"). */
export function variantTitle(v: Pick<MedicineVariant, "name" | "generic" | "form">, locale: Locale): string {
  const name = medicineName(v, locale);
  const form = formLabel(v.form, locale);
  return name.toLowerCase().includes(form.toLowerCase()) ? name : `${name} · ${form}`;
}

/** "Riverside Pharmacy" → "Riverside" (map pins, compact hints). */
export const shortPharmacyName = (name: string) => name.replace(/\s+Pharmacy$/i, "");

/** Courier ETA from the seed ("Today, 2–4 h"); `lower` gives "today, 2–4 h" for running text. */
export function etaLabel(eta: string, locale: Locale, lower = false): string {
  // Keep "2–4 h" on one line (Figma wraps before the range, never inside it).
  eta = eta.replace(/(\d)–(\d)/g, "$1–\u2060$2").replace(/ h\b/, "\u00a0h");
  if (locale === "bn")
    return localizeDigits(eta.replace(/^Today,?\s*/i, "আজ, ").replace(/\bh\b/, "ঘণ্টা"), "bn");
  return lower ? eta.charAt(0).toLowerCase() + eta.slice(1) : eta;
}

/** Clock time of a timestamp in the device's zone: "11:31 am" (EN, Figma U06) / "সকাল ১১:৩১" (BN). */
export function timeLabel(ts: number, locale: Locale): string {
  const d = new Date(ts);
  const h24 = d.getHours();
  const h = h24 % 12 || 12;
  const mm = String(d.getMinutes()).padStart(2, "0");
  if (locale === "en") return `${h}:${mm} ${h24 < 12 ? "am" : "pm"}`;
  const part = h24 < 12 ? "সকাল" : h24 < 16 ? "দুপুর" : h24 < 18 ? "বিকাল" : h24 < 20 ? "সন্ধ্যা" : "রাত";
  return `${part} ${localizeDigits(`${h}:${mm}`, "bn")}`;
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Today 11:31 am", "Yesterday 4:10 pm" or "28 Nov, 11:31 am" relative to `now`. */
export function dayTimeLabel(ts: number, now: number, locale: Locale): string {
  const d = new Date(ts);
  const time = timeLabel(ts, locale);
  if (sameDay(d, new Date(now))) return translate(locale, "fmt.today", { time });
  if (sameDay(d, new Date(now - 86_400_000))) return translate(locale, "fmt.yesterday", { time });
  return translate(locale, "fmt.dateTime", { date: dateLabel(ts, locale), time });
}

const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const BN_MONTHS = [
  "জানু",
  "ফেব্রু",
  "মার্চ",
  "এপ্রিল",
  "মে",
  "জুন",
  "জুলাই",
  "আগস্ট",
  "সেপ্টে",
  "অক্টো",
  "নভে",
  "ডিসে",
];

/** "28 Nov" / "২৮ নভে". */
export function dateLabel(ts: number, locale: Locale): string {
  const d = new Date(ts);
  const month = (locale === "bn" ? BN_MONTHS : EN_MONTHS)[d.getMonth()];
  return `${localizeDigits(d.getDate(), locale)} ${month}`;
}

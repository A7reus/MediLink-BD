import type { DemoState, Fulfilment, Id, MedicineVariant, Pharmacy } from "../types";
import { stockLevel } from "./stock";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9ঀ-৿ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Classic Levenshtein distance (small strings only). */
export function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[n];
}

export interface MedicineMatch {
  variant: MedicineVariant;
  /** "exact" = typed text found in name/generic/alias; "spelling" = fuzzy suggestion only. */
  kind: "exact" | "spelling";
  /** The generic term the query was corrected to, when kind === "spelling". */
  correctedTo?: string;
}

export interface MedicineSearchResult {
  query: string;
  matches: MedicineMatch[];
  /** Set when the query looks misspelled: "Showing results for “paracetamol”". */
  correctedTo?: string;
  /** Did-you-mean term when there are no matches at all. */
  didYouMean?: string;
}

/**
 * Deterministic brand/generic search with typo tolerance (demo stand-in for the
 * planned AI-assisted matching). It only ever suggests the *same* medicine;
 * it never proposes a substitute or a dosage.
 */
export function searchMedicines(variants: MedicineVariant[], raw: string): MedicineSearchResult {
  const query = norm(raw);
  if (!query) return { query: raw, matches: [] };
  const words = query.split(" ");
  const nameWord = words.find((w) => /[a-zঀ-৿]/.test(w)) ?? words[0];
  const numbers = words.filter((w) => /^\d/.test(w));

  const haystack = (v: MedicineVariant) => norm([v.name, v.generic, v.form, ...v.aliases].join(" "));
  const strengthOk = (v: MedicineVariant) =>
    numbers.every((n) => norm(v.strength).includes(n) || norm(v.name).includes(n));

  // Strength numbers rank matches first; they never hide other strengths/forms of the same medicine.
  const byStrength = (a: MedicineVariant, b: MedicineVariant) =>
    Number(strengthOk(b)) - Number(strengthOk(a));

  const exact = variants.filter((v) => haystack(v).includes(nameWord)).sort(byStrength);
  if (exact.length) return { query: raw, matches: exact.map((variant) => ({ variant, kind: "exact" })) };

  // Fuzzy: compare the first word to generic names and aliases.
  const terms = new Map<string, string>(); // term -> generic
  for (const v of variants) {
    terms.set(norm(v.generic), v.generic);
    for (const a of v.aliases) terms.set(norm(a), v.generic);
  }
  let best: { generic: string; d: number } | null = null;
  for (const [term, generic] of terms) {
    if (!/^[a-z]/.test(term)) continue;
    const d = editDistance(nameWord, term.slice(0, Math.max(nameWord.length, term.length)));
    const limit = Math.max(1, Math.floor(term.length / 4));
    if (d <= limit && (!best || d < best.d)) best = { generic, d };
  }
  if (best) {
    const g = norm(best.generic);
    const list = variants.filter((v) => norm(v.generic) === g).sort(byStrength);
    return {
      query: raw,
      correctedTo: best.generic.toLowerCase(),
      matches: list.map((variant) => ({ variant, kind: "spelling", correctedTo: best!.generic })),
    };
  }

  // No match: offer the closest generic by prefix as "did you mean" (spelling only).
  let near: { generic: string; d: number } | null = null;
  for (const [term, generic] of terms) {
    const prefix = term.slice(0, 4);
    const d = editDistance(nameWord.slice(0, 4), prefix);
    if (d <= 1 && (!near || d < near.d)) near = { generic, d };
  }
  return { query: raw, matches: [], didYouMean: near?.generic };
}

// ---------------------------------------------------------------- pharmacy results

export interface StockQuery {
  variantId: Id;
  qty: number;
  radiusKm: number;
  filters?: { fullOnly?: boolean; pickup?: boolean; delivery?: boolean; openNow?: boolean };
  sort?: "availability" | "distance" | "price";
}

export type MatchLevel = "full" | "partial" | "none" | "stale";

export interface PharmacyResult {
  pharmacy: Pharmacy;
  available: number;
  price: number | null;
  level: MatchLevel;
  stale: boolean;
  fulfilment: Fulfilment[];
  courierEligible: boolean;
  updatedMinutesAgo: number;
}

export const STALE_MINUTES = 24 * 60;

/**
 * Pharmacies that list the variant within the radius, with availability derived
 * from the shared stock (the same numbers POS and inventory use).
 */
export function findStock(state: DemoState, q: StockQuery, now: number): PharmacyResult[] {
  const variant = state.variants.find((v) => v.id === q.variantId);
  if (!variant) return [];
  const out: PharmacyResult[] = [];
  for (const p of state.pharmacies) {
    if (p.distanceKm > q.radiusKm) continue;
    const hasListing = state.batches.some((b) => b.pharmacyId === p.id && b.variantId === q.variantId);
    if (!hasListing) continue;
    const level = stockLevel(state, p.id, q.variantId, now);
    const minutes = minutesSinceSync(state, p, level.updatedAt, now);
    const stale = minutes > STALE_MINUTES;
    const courierEligible = !!p.courier?.available && !variant.coldChain;
    const fulfilment: Fulfilment[] = courierEligible ? ["pickup", "courier"] : ["pickup"];
    const lvl: MatchLevel =
      stale && level.available === 0
        ? "stale"
        : level.available >= q.qty
          ? "full"
          : level.available > 0
            ? "partial"
            : "none";
    out.push({
      pharmacy: p,
      available: level.available,
      price: level.price,
      level: lvl,
      stale,
      fulfilment,
      courierEligible,
      updatedMinutesAgo: minutes,
    });
  }
  const f = q.filters ?? {};
  const filtered = out.filter(
    (r) =>
      (!f.fullOnly || r.level === "full") &&
      (!f.pickup || r.fulfilment.includes("pickup")) &&
      (!f.delivery || r.courierEligible) &&
      (!f.openNow || r.pharmacy.openNow),
  );
  const rank: Record<MatchLevel, number> = { full: 0, partial: 1, none: 2, stale: 3 };
  const sort = q.sort ?? "availability";
  return filtered.sort((a, b) => {
    if (sort === "distance") return a.pharmacy.distanceKm - b.pharmacy.distanceKm;
    if (sort === "price")
      return (a.price ?? Infinity) - (b.price ?? Infinity) || a.pharmacy.distanceKm - b.pharmacy.distanceKm;
    return rank[a.level] - rank[b.level] || a.pharmacy.distanceKm - b.pharmacy.distanceKm;
  });
}

/** Stock sync age: seeded age for untouched pharmacies, real age once stock changes in the demo. */
export function minutesSinceSync(state: DemoState, p: Pharmacy, lastUpdate: number, now: number): number {
  const seededSync = state.seededAt - p.syncAgeMinutes * 60_000;
  return Math.max(0, Math.round((now - Math.max(seededSync, lastUpdate)) / 60_000));
}

/** Smallest radius option (km) that contains at least one full match, for "Search 20 km" suggestions. */
export function suggestRadius(
  state: DemoState,
  q: StockQuery,
  now: number,
  options = [2, 5, 10, 20],
): number | null {
  for (const r of options) {
    if (r <= q.radiusKm) continue;
    if (findStock(state, { ...q, radiusKm: r, filters: {} }, now).some((x) => x.level === "full")) return r;
  }
  return null;
}

/** Number of pharmacies with any available stock of a variant (home shortcuts). */
export function pharmaciesWithStock(state: DemoState, variantId: Id, now: number): number {
  return state.pharmacies.filter((p) => stockLevel(state, p.id, variantId, now).available > 0).length;
}

// ---------------------------------------------------------------- patient home (U01) / search preview (U02)

export interface NearbyPharmacy {
  pharmacy: Pharmacy;
  /** Minutes since this pharmacy's stock last synced (seeded age, or real age after a demo change). */
  syncMinutes: number;
  stale: boolean;
}

/** Latest stock change of a pharmacy across all its listings. */
export function lastStockUpdate(state: DemoState, pharmacyId: Id): number {
  let at = 0;
  for (const b of state.batches) if (b.pharmacyId === pharmacyId) at = Math.max(at, b.updatedAt);
  return at;
}

/** Closest pharmacies with their live stock-sync age (U01 "Nearby pharmacies"). */
export function nearbyPharmacies(state: DemoState, now: number, limit = 3): NearbyPharmacy[] {
  return [...state.pharmacies]
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit)
    .map((pharmacy) => {
      const syncMinutes = minutesSinceSync(state, pharmacy, lastStockUpdate(state, pharmacy.id), now);
      return { pharmacy, syncMinutes, stale: syncMinutes > STALE_MINUTES };
    });
}

export interface StockShortcut {
  variant: MedicineVariant;
  /** Pharmacies with any available (unreserved, unexpired) stock. */
  pharmacies: number;
  /** Lowest price per sale unit among those pharmacies (paisa), or null if none. */
  fromPrice: number | null;
}

/** "In stock near you" shortcuts — counts and prices recomputed from shared stock. */
export function stockShortcuts(state: DemoState, variantIds: Id[], now: number): StockShortcut[] {
  const out: StockShortcut[] = [];
  for (const id of variantIds) {
    const variant = state.variants.find((v) => v.id === id);
    if (!variant) continue;
    let pharmacies = 0;
    let fromPrice: number | null = null;
    for (const p of state.pharmacies) {
      const level = stockLevel(state, p.id, id, now);
      if (level.available <= 0) continue;
      pharmacies++;
      if (level.price !== null)
        fromPrice = fromPrice === null ? level.price : Math.min(fromPrice, level.price);
    }
    out.push({ variant, pharmacies, fromPrice });
  }
  return out;
}

export interface StockPreview {
  /** Pharmacies with the full quantity inside the chosen radius. */
  fullInRadius: number;
  /** Pharmacies with the full quantity inside the widest radius. */
  fullWithinMax: number;
  /** Pharmacies with only part of the quantity inside the chosen radius. */
  partialInRadius: number;
  maxRadiusKm: number;
}

/** U02 web "Preview near Savar" line: how the results screen will look before searching. */
export function stockPreview(
  state: DemoState,
  q: Pick<StockQuery, "variantId" | "qty" | "radiusKm">,
  now: number,
  maxRadiusKm = 20,
): StockPreview {
  const near = findStock(state, { ...q, filters: {} }, now);
  const wide = findStock(state, { ...q, radiusKm: Math.max(maxRadiusKm, q.radiusKm), filters: {} }, now);
  return {
    fullInRadius: near.filter((r) => r.level === "full").length,
    fullWithinMax: wide.filter((r) => r.level === "full").length,
    partialInRadius: near.filter((r) => r.level === "partial").length,
    maxRadiusKm: Math.max(maxRadiusKm, q.radiusKm),
  };
}

// ---------------------------------------------------------------- U03 results / U04 pharmacy details

export interface ResultsOverview {
  /** Results inside the radius after filters and sort. */
  results: PharmacyResult[];
  /** Every listing inside the radius (no filters), availability order. */
  all: PharmacyResult[];
  /** Pharmacies inside the radius that have the full quantity. */
  fullCount: number;
  /** Partial match with the most stock inside the radius (the "Greenfield has 8" hint). */
  bestPartial: PharmacyResult | null;
  /**
   * Set to the base radius when the search reaches beyond it only because nothing within the base
   * radius had the full quantity ("Radius expanded from 5 km to 20 km", 20:436).
   */
  expandedFrom: number | null;
  /** Smallest wider radius with a full match when the current radius has none (20:607). */
  suggestedRadius: number | null;
}

/** Everything U03 needs to explain a result set (counts, expansion, wider-radius suggestion). */
export function resultsOverview(
  state: DemoState,
  q: StockQuery,
  now: number,
  baseRadiusKm = 5,
): ResultsOverview {
  const all = findStock(state, { ...q, filters: {}, sort: "availability" }, now);
  const results = findStock(state, q, now);
  const fullCount = all.filter((r) => r.level === "full").length;
  const partials = all.filter((r) => r.level === "partial");
  const bestPartial = partials.reduce<PharmacyResult | null>(
    (best, r) => (!best || r.available > best.available ? r : best),
    null,
  );
  let expandedFrom: number | null = null;
  if (q.radiusKm > baseRadiusKm && fullCount > 0) {
    const base = findStock(state, { ...q, radiusKm: baseRadiusKm, filters: {} }, now);
    if (!base.some((r) => r.level === "full")) expandedFrom = baseRadiusKm;
  }
  return {
    results,
    all,
    fullCount,
    bestPartial,
    expandedFrom,
    suggestedRadius: fullCount === 0 ? suggestRadius(state, q, now) : null,
  };
}

export interface PharmacyListing {
  variant: MedicineVariant;
  /** Unreserved, unexpired units (the only number patients may see). */
  available: number;
  /** Price per sale unit (paisa). */
  price: number | null;
}

/**
 * Products a pharmacy lists, with live availability (U04 "Also in stock here" / web table).
 * Over-the-counter products first, then prescription products, out-of-stock listings last.
 */
export function pharmacyListings(state: DemoState, pharmacyId: Id, now: number): PharmacyListing[] {
  const seen: Id[] = [];
  for (const b of state.batches)
    if (b.pharmacyId === pharmacyId && b.listed && !seen.includes(b.variantId)) seen.push(b.variantId);
  const rows: PharmacyListing[] = [];
  for (const id of seen) {
    const variant = state.variants.find((v) => v.id === id);
    if (!variant) continue;
    const level = stockLevel(state, pharmacyId, id, now);
    rows.push({ variant, available: level.available, price: level.price });
  }
  const rank = (r: PharmacyListing) => (r.available <= 0 ? 2 : r.variant.rx ? 1 : 0);
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i)
    .map(({ r }) => r);
}

/** One pharmacy's live result for a variant and quantity (U04), regardless of radius. */
export function pharmacyResult(
  state: DemoState,
  pharmacyId: Id,
  variantId: Id,
  qty: number,
  now: number,
): PharmacyResult | null {
  const p = state.pharmacies.find((x) => x.id === pharmacyId);
  if (!p) return null;
  return (
    findStock(state, { variantId, qty, radiusKm: Number.POSITIVE_INFINITY }, now).find(
      (r) => r.pharmacy.id === pharmacyId,
    ) ?? null
  );
}

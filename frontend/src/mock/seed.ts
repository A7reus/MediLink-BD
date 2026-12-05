/**
 * Deterministic seeded demo world. Every value comes from the Figma frames
 * (pages 04–08) unless noted; all businesses and people are fictional.
 * Times are relative to `now` so the demo always reads as "today".
 */
import { DONOR_AREAS } from "@/domain/areas";
import { taka } from "@/domain/core";
import { aerialKm, DEMO_ORIGIN, legacyMapPoint, quadrantOf } from "@/domain/geo";
import type {
  BloodRequest,
  BloodStock,
  CatalogItem,
  DemoState,
  Distributor,
  Donor,
  DonorResponse,
  Institution,
  InventoryBatch,
  MedicineVariant,
  Order,
  Pharmacy,
  Reservation,
} from "@/domain/types";

/** v2: geographic demo data (coordinates, 30 pharmacies, 7 facilities, 50 donors). */
export const SCHEMA_VERSION = 2;

export const ME_DONOR_ID = "D02";
export const MY_PHARMACY_ID = "ph-riverside";
export const MY_INSTITUTION_ID = "inst-savar";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Today at hh:mm local time, pushed to tomorrow if already past. */
function todayAt(now: number, h: number, m = 0, minLeadMs = HOUR) {
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  if (d.getTime() < now + minLeadMs) d.setTime(d.getTime() + DAY);
  return d.getTime();
}

/** Plain strip-of-tablets variant (expanded catalog). */
function tab(
  id: string,
  generic: string,
  strength: string,
  category: string,
  rx: boolean,
  aliases: string[],
  stripUnits = 10,
): MedicineVariant {
  return {
    id,
    name: `${generic} ${strength}`,
    generic,
    strength,
    form: "Tablet",
    unit: "tablet",
    pack: { label: "strip", units: stripUnits },
    category,
    rx,
    coldChain: false,
    aliases,
  };
}

export const VARIANTS: MedicineVariant[] = [
  {
    id: "paracetamol-500",
    name: "Paracetamol 500 mg",
    generic: "Paracetamol",
    strength: "500 mg",
    form: "Tablet",
    unit: "tablet",
    pack: { label: "strip", units: 10 },
    category: "Analgesics",
    rx: false,
    coldChain: false,
    aliases: ["paracetamol", "acetaminophen", "প্যারাসিটামল", "napa-style demo brand"],
  },
  {
    id: "paracetamol-665-er",
    name: "Paracetamol 665 mg",
    generic: "Paracetamol",
    strength: "665 mg",
    form: "Extended-release tablet",
    unit: "tablet",
    pack: { label: "strip", units: 8 },
    category: "Analgesics",
    rx: false,
    coldChain: false,
    aliases: ["paracetamol er"],
  },
  {
    id: "paracetamol-syrup-120",
    name: "Paracetamol 120 mg/5 ml",
    generic: "Paracetamol",
    strength: "120 mg/5 ml",
    form: "Syrup",
    unit: "bottle",
    descriptor: "60 ml bottle",
    category: "Analgesics",
    rx: false,
    coldChain: false,
    aliases: ["paracetamol syrup"],
  },
  {
    id: "ors-sachet",
    name: "ORS sachet",
    generic: "Oral rehydration salts",
    strength: "20.5 g",
    form: "Sachet",
    unit: "sachet",
    descriptor: "Oral rehydration salts · 20.5 g",
    category: "ORS & fluids",
    rx: false,
    coldChain: false,
    aliases: ["ors", "saline", "orsaline", "খাবার স্যালাইন"],
  },
  {
    id: "cetirizine-10",
    name: "Cetirizine 10 mg",
    generic: "Cetirizine",
    strength: "10 mg",
    form: "Tablet",
    unit: "tablet",
    pack: { label: "strip", units: 10 },
    descriptor: "Tablet · antihistamine",
    category: "Antihistamines",
    rx: false,
    coldChain: false,
    aliases: ["cetirizine", "cetrizine"],
  },
  {
    id: "amlodipine-5",
    name: "Amlodipine 5 mg",
    generic: "Amlodipine",
    strength: "5 mg",
    form: "Tablet",
    unit: "tablet",
    pack: { label: "strip", units: 10 },
    category: "Cardiovascular",
    rx: true,
    coldChain: false,
    aliases: ["amlodipine", "amlodipin"],
  },
  {
    id: "omeprazole-20",
    name: "Omeprazole 20 mg",
    generic: "Omeprazole",
    strength: "20 mg",
    form: "Capsule",
    unit: "capsule",
    pack: { label: "strip", units: 10 },
    category: "Gastro-intestinal",
    rx: false,
    coldChain: false,
    aliases: ["omeprazole", "omiprazole"],
  },
  {
    id: "metformin-500",
    name: "Metformin 500 mg",
    generic: "Metformin",
    strength: "500 mg",
    form: "Tablet",
    unit: "tablet",
    pack: { label: "strip", units: 10 },
    category: "Diabetes",
    rx: true,
    coldChain: false,
    aliases: ["metformin"],
  },
  {
    id: "salbutamol-100",
    name: "Salbutamol 100 mcg",
    generic: "Salbutamol",
    strength: "100 mcg",
    form: "Inhaler",
    unit: "inhaler",
    descriptor: "Inhaler · 200 doses",
    category: "Respiratory",
    rx: true,
    coldChain: false,
    aliases: ["salbutamol", "albuterol"],
  },
  {
    id: "insulin-glargine",
    name: "Insulin glargine 100 IU/ml",
    generic: "Insulin glargine",
    strength: "100 IU/ml",
    form: "Pen",
    unit: "pen",
    descriptor: "Pen · cold-chain",
    category: "Diabetes",
    rx: true,
    coldChain: true,
    aliases: ["insulin", "glargine"],
  },
  {
    id: "losartan-50",
    name: "Losartan 50 mg",
    generic: "Losartan",
    strength: "50 mg",
    form: "Tablet",
    unit: "tablet",
    pack: { label: "strip", units: 10 },
    category: "Cardiovascular",
    rx: true,
    coldChain: false,
    aliases: ["losartan"],
  },
  {
    id: "montelukast-10",
    name: "Montelukast 10 mg",
    generic: "Montelukast",
    strength: "10 mg",
    form: "Tablet",
    unit: "tablet",
    pack: { label: "strip", units: 10 },
    category: "Respiratory",
    rx: true,
    coldChain: false,
    aliases: ["montelukast"],
  },
  // ------------------------------------------------ expanded catalog (generic names; demo only)
  tab("ibuprofen-400", "Ibuprofen", "400 mg", "Analgesics", false, ["ibuprofen", "ibuprofin"]),
  tab("pantoprazole-40", "Pantoprazole", "40 mg", "Gastro-intestinal", false, [
    "pantoprazole",
    "pantoprazol",
  ]),
  tab("domperidone-10", "Domperidone", "10 mg", "Gastro-intestinal", false, ["domperidone"]),
  {
    id: "antacid-suspension",
    name: "Antacid suspension 200 ml",
    generic: "Aluminium hydroxide + magnesium hydroxide",
    strength: "200 ml",
    form: "Suspension",
    unit: "bottle",
    descriptor: "Suspension · 200 ml bottle",
    category: "Gastro-intestinal",
    rx: false,
    coldChain: false,
    aliases: ["antacid", "অ্যান্টাসিড"],
  },
  tab("fexofenadine-120", "Fexofenadine", "120 mg", "Antihistamines", false, [
    "fexofenadine",
    "fexo-style demo brand",
  ]),
  tab("azithromycin-500", "Azithromycin", "500 mg", "Antibiotics", true, ["azithromycin", "azithro"], 3),
  {
    id: "amoxicillin-500",
    name: "Amoxicillin 500 mg",
    generic: "Amoxicillin",
    strength: "500 mg",
    form: "Capsule",
    unit: "capsule",
    pack: { label: "strip", units: 10 },
    category: "Antibiotics",
    rx: true,
    coldChain: false,
    aliases: ["amoxicillin", "amoxycillin"],
  },
  tab("ciprofloxacin-500", "Ciprofloxacin", "500 mg", "Antibiotics", true, ["ciprofloxacin", "cipro"]),
  tab("metronidazole-400", "Metronidazole", "400 mg", "Antibiotics", true, [
    "metronidazole",
    "flagyl-style demo brand",
  ]),
  tab("atorvastatin-10", "Atorvastatin", "10 mg", "Cardiovascular", true, ["atorvastatin"]),
  tab("bisoprolol-5", "Bisoprolol", "5 mg", "Cardiovascular", true, ["bisoprolol"]),
  tab("gliclazide-80", "Gliclazide", "80 mg", "Diabetes", true, ["gliclazide"]),
  {
    id: "calcium-d3",
    name: "Calcium + vitamin D3 500 mg",
    generic: "Calcium carbonate + vitamin D3",
    strength: "500 mg + 200 IU",
    form: "Tablet",
    unit: "tablet",
    pack: { label: "strip", units: 15 },
    category: "Vitamins & minerals",
    rx: false,
    coldChain: false,
    aliases: ["calcium", "vitamin d", "ক্যালসিয়াম"],
  },
  {
    id: "zinc-syrup",
    name: "Zinc 10 mg/5 ml",
    generic: "Zinc",
    strength: "10 mg/5 ml",
    form: "Syrup",
    unit: "bottle",
    descriptor: "100 ml bottle",
    category: "Vitamins & minerals",
    rx: false,
    coldChain: false,
    aliases: ["zinc syrup", "জিংক"],
  },
];

type PharmacySpec = Omit<Pharmacy, "distanceKm" | "map"> & { map?: Pharmacy["map"] };

/** Distance is always computed from `geo` (aerial, from DEMO_ORIGIN); `map` is legacy-only. */
const place = ({ map, ...p }: PharmacySpec): Pharmacy => ({
  ...p,
  distanceKm: aerialKm(DEMO_ORIGIN, p.geo),
  map: map ?? legacyMapPoint(p.geo),
});

type Hours = [closesAt: string, openNow: boolean];
type Courier = [fee: number, eta: string] | null;

/** Compact factory for the expanded (fictional) pharmacy network. */
const ph = (
  id: string,
  name: string,
  area: string,
  address: string,
  geo: [number, number],
  [closesAt, openNow]: Hours,
  courier: Courier,
  extra: Partial<
    Pick<Pharmacy, "rating" | "verified" | "pickupHoldHours" | "syncAgeMinutes" | "shortAddress">
  > = {},
): Pharmacy =>
  place({
    id,
    name,
    area,
    address,
    geo: { lat: geo[0], lng: geo[1] },
    closesAt,
    openNow,
    rating: 4.2,
    verified: true,
    courier: courier ? { available: true, fee: taka(courier[0]), eta: courier[1] } : null,
    pickupHoldHours: 2,
    syncAgeMinutes: 15,
    ...extra,
  });

/**
 * 30 fictional pharmacies at real, plausible coordinates. The first six are the Figma scenario
 * pharmacies (ids, names and behaviour unchanged); their coordinates keep the Figma distance
 * bands (Greenfield ≈ 1 km, Central ≈ 3 km, Riverside ≈ 12 km so 5 km has no full paracetamol
 * match and 20 km is suggested).
 */
export const PHARMACIES: Pharmacy[] = [
  place({
    id: "ph-greenfield",
    name: "Greenfield Pharmacy",
    area: "Savar",
    address: "Savar Bazar Rd",
    geo: { lat: 23.8675, lng: 90.2625 },
    closesAt: "11:00 pm",
    openNow: true,
    rating: 4.6,
    verified: true,
    courier: null,
    pickupHoldHours: 2,
    syncAgeMinutes: 2,
    map: { x: 760, y: 1177 },
  }),
  place({
    id: "ph-central",
    name: "Central Care Pharmacy",
    area: "Savar",
    address: "Thana Rd, Savar",
    geo: { lat: 23.85, lng: 90.258 },
    closesAt: "10:00 pm",
    openNow: true,
    rating: 4.2,
    verified: true,
    courier: null,
    pickupHoldHours: 2,
    syncAgeMinutes: 26 * 60,
    map: { x: 631, y: 1308 },
  }),
  place({
    id: "ph-riverside",
    name: "Riverside Pharmacy",
    area: "Dhamrai",
    address: "Dhamrai Bazar Road, Dhamrai",
    shortAddress: "Dhamrai Bazar",
    geo: { lat: 23.915, lng: 90.159 },
    closesAt: "10:00 pm",
    openNow: true,
    rating: 4.6,
    verified: true,
    courier: { available: true, fee: taka(60), eta: "Today, 2–4 h" },
    pickupHoldHours: 2,
    syncAgeMinutes: 5,
    map: { x: 241, y: 389 },
  }),
  place({
    id: "ph-hemayetpur",
    name: "Hemayetpur Health Pharmacy",
    area: "Hemayetpur",
    address: "Hemayetpur Bus Stand",
    geo: { lat: 23.7932, lng: 90.2701 },
    closesAt: "10:00 pm",
    openNow: true,
    rating: 4.3,
    verified: true,
    courier: { available: true, fee: taka(70), eta: "Today, 3–5 h" },
    pickupHoldHours: 2,
    syncAgeMinutes: 9,
    map: { x: 1420, y: 1470 },
  }),
  place({
    id: "ph-ashulia",
    name: "Ashulia Care Pharmacy",
    area: "Ashulia",
    address: "Baipail Rd, Ashulia",
    geo: { lat: 23.9385, lng: 90.2905 },
    closesAt: "9:30 pm",
    openNow: false,
    rating: 4.1,
    verified: true,
    courier: null,
    pickupHoldHours: 2,
    syncAgeMinutes: 14,
    map: { x: 1460, y: 300 },
  }),
  place({
    id: "ph-dhamrai-model",
    name: "Dhamrai Model Pharmacy",
    area: "Dhamrai",
    address: "Kalampur Rd, Dhamrai",
    geo: { lat: 23.958, lng: 90.112 },
    closesAt: "10:30 pm",
    openNow: true,
    rating: 4.4,
    verified: true,
    courier: { available: true, fee: taka(80), eta: "Tomorrow" },
    pickupHoldHours: 2,
    syncAgeMinutes: 22,
    map: { x: 110, y: 210 },
  }),
  // ------------------------------------------------ expanded network (fictional names, real places)
  // Savar · Jahangirnagar University · Savar Cantonment
  ph(
    "ph-prantik",
    "Prantik Gate Pharmacy",
    "Savar",
    "Prantik Gate, JU",
    [23.8835, 90.2735],
    ["11:30 pm", true],
    [40, "Today, 1–2 h"],
    { rating: 4.5, syncAgeMinutes: 4 },
  ),
  ph(
    "ph-campus",
    "Campus Corner Medicine",
    "Savar",
    "Dairy Gate, JU",
    [23.8868, 90.2712],
    ["10:00 pm", true],
    null,
    { rating: 4.3, syncAgeMinutes: 26 * 60 },
  ),
  ph(
    "ph-cantonment",
    "Cantonment Road Pharmacy",
    "Savar",
    "Cantonment Rd, Savar",
    [23.8828, 90.2485],
    ["9:00 pm", true],
    [50, "Today, 1–2 h"],
    { rating: 4.4, syncAgeMinutes: 12 },
  ),
  ph(
    "ph-genda",
    "Genda Family Pharmacy",
    "Savar",
    "Genda Bus Stop, Savar",
    [23.8538, 90.2655],
    ["10:30 pm", true],
    null,
    { rating: 4.0, syncAgeMinutes: 48 },
  ),
  ph(
    "ph-radio-colony",
    "Radio Colony Drug House",
    "Savar",
    "Radio Colony, Savar",
    [23.8642, 90.2851],
    ["11:00 pm", true],
    [40, "Today, 1–3 h"],
    { rating: 4.5, syncAgeMinutes: 7 },
  ),
  ph(
    "ph-bank-town",
    "Bank Town Pharmacy",
    "Savar",
    "Bank Town, Savar",
    [23.8478, 90.2412],
    ["10:00 pm", true],
    null,
    { rating: 3.9, verified: false, syncAgeMinutes: 95 },
  ),
  ph(
    "ph-ulail",
    "Ulail Lifecare Pharmacy",
    "Savar",
    "Ulail Bus Stand, Savar",
    [23.8352, 90.2508],
    ["8:30 pm", false],
    null,
    { rating: 4.1, syncAgeMinutes: 20 },
  ),
  ph(
    "ph-majidpur",
    "Majidpur Medicine Mart",
    "Savar",
    "Majidpur, Savar",
    [23.8401, 90.2622],
    ["10:00 pm", true],
    [50, "Today, 2–3 h"],
    { rating: 4.2, syncAgeMinutes: 18 },
  ),
  ph(
    "ph-birulia",
    "Birulia Rural Pharmacy",
    "Savar",
    "Birulia Bazar",
    [23.8562, 90.3008],
    ["8:00 pm", true],
    null,
    { rating: 3.8, syncAgeMinutes: 30 * 60 },
  ),
  ph(
    "ph-tetuljhora",
    "Tetuljhora Health Point",
    "Savar",
    "Tetuljhora, Savar",
    [23.8619, 90.2253],
    ["9:00 pm", true],
    null,
    { rating: 4.0, verified: false, syncAgeMinutes: 60 },
  ),
  // Nabinagar · Baipail · Zirabo · Ashulia
  ph(
    "ph-nabinagar",
    "Smriti Soudho Pharmacy",
    "Nabinagar",
    "Nabinagar Bus Stand",
    [23.9096, 90.2563],
    ["11:00 pm", true],
    [60, "Today, 2–4 h"],
    { rating: 4.6, syncAgeMinutes: 6 },
  ),
  ph(
    "ph-memorial-rd",
    "Memorial Road Medicine",
    "Nabinagar",
    "Memorial Rd, Nabinagar",
    [23.9052, 90.2621],
    ["10:00 pm", true],
    null,
    { rating: 4.1, syncAgeMinutes: 40 },
  ),
  ph(
    "ph-baipail",
    "Baipail Junction Pharmacy",
    "Ashulia",
    "Baipail Bus Stand",
    [23.9452, 90.2812],
    ["10:30 pm", true],
    [70, "Today, 3–5 h"],
    { rating: 4.3, syncAgeMinutes: 11 },
  ),
  ph(
    "ph-epz-gate",
    "EPZ Gate Pharmacy",
    "Ashulia",
    "DEPZ Gate, Ashulia",
    [23.9418, 90.2726],
    ["11:45 pm", true],
    [60, "Today, 2–4 h"],
    { rating: 4.4, syncAgeMinutes: 3 },
  ),
  ph(
    "ph-zirabo",
    "Zirabo Care Pharmacy",
    "Ashulia",
    "Zirabo Bazar, Ashulia",
    [23.9183, 90.3062],
    ["10:00 pm", true],
    [70, "Today, 3–5 h"],
    { rating: 4.2, syncAgeMinutes: 25 },
  ),
  ph(
    "ph-ashulia-bazar",
    "Ashulia Bazar Drug Store",
    "Ashulia",
    "Ashulia Bazar",
    [23.8962, 90.3281],
    ["9:00 pm", false],
    null,
    { rating: 4.0, syncAgeMinutes: 70 },
  ),
  ph(
    "ph-palli-bidyut",
    "Palli Bidyut Pharmacy",
    "Ashulia",
    "Palli Bidyut Mor, Ashulia",
    [23.9301, 90.2786],
    ["11:00 pm", true],
    [60, "Today, 2–4 h"],
    { rating: 4.5, syncAgeMinutes: 9 },
  ),
  // Hemayetpur · Aminbazar
  ph(
    "ph-hemayetpur-square",
    "Hemayetpur Square Pharmacy",
    "Hemayetpur",
    "Hemayetpur Square",
    [23.7982, 90.2641],
    ["10:30 pm", true],
    [60, "Today, 2–4 h"],
    { rating: 4.2, syncAgeMinutes: 16 },
  ),
  ph(
    "ph-aminbazar",
    "Aminbazar Medicine Point",
    "Aminbazar",
    "Aminbazar Bridge Rd",
    [23.7881, 90.3196],
    ["11:30 pm", true],
    [80, "Today, 3–5 h"],
    { rating: 4.1, syncAgeMinutes: 28 },
  ),
  ph(
    "ph-aminbazar-north",
    "Turag Bank Pharmacy",
    "Aminbazar",
    "Salehpur, Aminbazar",
    [23.799, 90.3105],
    ["9:30 pm", true],
    null,
    { rating: 3.9, verified: false, syncAgeMinutes: 110 },
  ),
  // Dhamrai
  ph(
    "ph-dhamrai-rath",
    "Rath Khola Pharmacy",
    "Dhamrai",
    "Rath Khola, Dhamrai",
    [23.9105, 90.2131],
    ["10:00 pm", true],
    [70, "Today, 3–5 h"],
    { rating: 4.3, syncAgeMinutes: 13 },
  ),
  ph(
    "ph-islampur",
    "Islampur Health Pharmacy",
    "Dhamrai",
    "Islampur, Dhamrai",
    [23.9213, 90.1934],
    ["9:00 pm", true],
    null,
    { rating: 4.0, syncAgeMinutes: 55 },
  ),
  ph(
    "ph-kalampur",
    "Kalampur Highway Pharmacy",
    "Dhamrai",
    "Dhaka–Aricha Hwy, Kalampur",
    [23.9622, 90.1295],
    ["11:00 pm", true],
    [90, "Tomorrow"],
    { rating: 4.4, syncAgeMinutes: 8 },
  ),
  ph(
    "ph-sutipara",
    "Sutipara Village Pharmacy",
    "Dhamrai",
    "Sutipara, Dhamrai",
    [23.8738, 90.1302],
    ["7:30 pm", false],
    null,
    { rating: 3.8, syncAgeMinutes: 200 },
  ),
];

type B = [
  variantId: string,
  batchNo: string,
  onHand: number,
  price: number,
  expiry: string | null,
  reorder?: number,
];

const RIVERSIDE: B[] = [
  ["paracetamol-500", "B-2411", 40, 2, "2027-08", 20],
  ["ors-sachet", "B-ORS77", 130, 6, "2027-01", 40],
  ["cetirizine-10", "B-CTZ31", 60, 3, "2027-02", 30], // Figma "02/2026 · expires in 58 d" — year corrected
  ["cetirizine-10", "B-CTZ18", 12, 3, "2026-10", 30], // expired · hidden from search
  ["amlodipine-5", "B-AML09", 90, 8, "2027-11", 30],
  ["omeprazole-20", "B-OMP12", 45, 7, "2027-06", 20],
  ["metformin-500", "B-MTF40", 6, 4, "2027-09", 30],
  ["salbutamol-100", "—", 0, 260, null, 4],
  ["insulin-glargine", "B-INS02", 4, 1150, "2027-03", 2], // Figma "03/2026 · 96 d" — year corrected
  ["losartan-50", "B-LOS22", 120, 6, "2027-12", 30],
  ["montelukast-10", "B-MON05", 28, 12, "2027-07", 10],
];
const OTHERS: Record<string, B[]> = {
  "ph-greenfield": [
    ["paracetamol-500", "G-1180", 8, 2, "2027-05", 20],
    ["ors-sachet", "G-ORS12", 48, 6, "2027-03", 20],
    ["cetirizine-10", "G-CTZ04", 30, 3, "2027-04", 10],
    ["amlodipine-5", "G-AML02", 40, 8, "2027-09", 10],
    ["omeprazole-20", "G-OMP07", 28, 7, "2027-02", 10],
  ],
  "ph-central": [
    ["paracetamol-500", "C-0921", 0, 2, "2027-01", 20],
    ["ors-sachet", "C-ORS03", 30, 6, "2027-02", 20],
    ["omeprazole-20", "C-OMP02", 14, 8, "2027-05", 10],
  ],
  "ph-hemayetpur": [
    ["ors-sachet", "H-ORS21", 60, 6, "2027-04", 20],
    ["cetirizine-10", "H-CTZ09", 40, 3, "2027-06", 10],
    ["omeprazole-20", "H-OMP15", 30, 7, "2027-03", 10],
  ],
  "ph-ashulia": [
    ["ors-sachet", "A-ORS08", 25, 6, "2027-01", 10],
    ["cetirizine-10", "A-CTZ11", 20, 3, "2027-05", 10],
    ["amlodipine-5", "A-AML06", 60, 8, "2027-10", 10],
  ],
  "ph-dhamrai-model": [
    ["ors-sachet", "DM-ORS5", 40, 6, "2027-02", 10],
    ["omeprazole-20", "DM-OMP3", 22, 7, "2027-07", 10],
    ["amlodipine-5", "DM-AML1", 0, 8, "2027-08", 10],
  ],
};

/** FNV-1a hash — a deterministic stand-in for randomness when spreading demo stock. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** Base shelf price (taka per sale unit) for generated stock. */
const BASE_PRICE: Record<string, number> = {
  "paracetamol-665-er": 2,
  "paracetamol-syrup-120": 35,
  "ors-sachet": 6,
  "cetirizine-10": 3,
  "amlodipine-5": 8,
  "omeprazole-20": 7,
  "metformin-500": 4,
  "losartan-50": 6,
  "montelukast-10": 12,
  "ibuprofen-400": 3,
  "pantoprazole-40": 7,
  "domperidone-10": 3,
  "antacid-suspension": 95,
  "fexofenadine-120": 9,
  "azithromycin-500": 35,
  "amoxicillin-500": 6,
  "ciprofloxacin-500": 15,
  "metronidazole-400": 2,
  "atorvastatin-10": 12,
  "bisoprolol-5": 8,
  "gliclazide-80": 7,
  "calcium-d3": 8,
  "zinc-syrup": 40,
};
const STOCK_STEPS = [0, 4, 9, 16, 30, 45, 60, 90, 120];

/**
 * Deterministic assortment for the expanded network: each pharmacy lists roughly 60% of the
 * catalog, with stock from out-of-stock to plenty. Paracetamol 500 mg is placed by hand
 * (PARACETAMOL_500) so the Figma scenarios stay exact.
 */
function generatedRows(pharmacyId: string): B[] {
  const rows: B[] = [];
  const prefix = pharmacyId.replace(/^ph-/, "").slice(0, 3).toUpperCase();
  for (const variantId of Object.keys(BASE_PRICE)) {
    const h = hash(`${pharmacyId}|${variantId}`);
    if (h % 10 >= 6) continue;
    const onHand = STOCK_STEPS[(h >>> 4) % STOCK_STEPS.length];
    const base = BASE_PRICE[variantId];
    const price = base >= 20 ? base + ((h >>> 8) % 3) * 5 : base + ((h >>> 8) % 3 === 2 ? 1 : 0);
    const expiry = `2027-${String(1 + ((h >>> 12) % 12)).padStart(2, "0")}`;
    rows.push([variantId, `${prefix}-${((h >>> 16) % 900) + 100}`, onHand, price, expiry, 10]);
  }
  return rows;
}

/**
 * Paracetamol 500 mg in the expanded network (the core search, 20 tablets): partial stock nearby,
 * one out-of-stock listing, and the only other full match farther than Riverside (a distant
 * courier option), so Riverside stays the nearest full match and 5 km has none.
 */
const PARACETAMOL_500: Record<string, [onHand: number, price: number]> = {
  "ph-campus": [5, 2],
  "ph-genda": [0, 2],
  "ph-nabinagar": [6, 2],
  "ph-zirabo": [15, 2],
  "ph-hemayetpur-square": [12, 2],
  "ph-aminbazar": [10, 3],
  "ph-kalampur": [60, 2],
};

/** Cold-chain insulin only where a fridge is plausible (two larger branches). */
const INSULIN: Record<string, number> = { "ph-nabinagar": 6, "ph-epz-gate": 0 };

const SCENARIO_IDS = new Set([
  "ph-riverside",
  "ph-greenfield",
  "ph-central",
  "ph-hemayetpur",
  "ph-ashulia",
  "ph-dhamrai-model",
]);

function expandedRows(): Record<string, B[]> {
  const out: Record<string, B[]> = {};
  for (const p of PHARMACIES) {
    if (SCENARIO_IDS.has(p.id)) continue;
    const rows = generatedRows(p.id);
    const para = PARACETAMOL_500[p.id];
    if (para)
      rows.unshift(["paracetamol-500", `PX-${(hash(p.id) % 9000) + 1000}`, para[0], para[1], "2027-06", 20]);
    if (p.id in INSULIN)
      rows.push(["insulin-glargine", `IN-${(hash(p.id) % 90) + 10}`, INSULIN[p.id], 1150, "2027-03", 2]);
    out[p.id] = rows;
  }
  return out;
}

function batches(now: number): InventoryBatch[] {
  const make = (pharmacyId: string, rows: B[]) => {
    const p = PHARMACIES.find((x) => x.id === pharmacyId)!;
    return rows.map(([variantId, batchNo, onHand, price, expiry, reorder]) => ({
      id: `${pharmacyId}:${variantId}:${batchNo}`,
      pharmacyId,
      variantId,
      batchNo,
      onHand,
      price: taka(price),
      expiry,
      listed: true,
      reorderLevel: reorder ?? 10,
      updatedAt: now - p.syncAgeMinutes * MIN,
    }));
  };
  return [
    make("ph-riverside", RIVERSIDE),
    ...Object.entries(OTHERS).map(([id, rows]) => make(id, rows)),
    ...Object.entries(expandedRows()).map(([id, rows]) => make(id, rows)),
  ].flat();
}

function seededOrders(now: number): { orders: Order[]; reservations: Reservation[] } {
  const masked = (m: string) => ({ masked: m, contact: "Via app · 01X-XXXX-" + m.length * 1111 });
  const ev = (status: Order["status"], ago: number, by: "patient" | "pharmacy" | "system" = "pharmacy") => ({
    status,
    at: now - ago,
    by,
  });
  const orders: Order[] = [
    // Other customers' orders at Riverside (P04 queue)
    {
      id: "ML-ORD-1039",
      customer: masked("S*** K***"),
      pharmacyId: "ph-riverside",
      items: [{ variantId: "ors-sachet", qty: 10, unitPrice: taka(6) }],
      fulfilment: "pickup",
      courierFee: 0,
      serviceFee: 0,
      payment: "cod",
      rx: { required: false, status: "not_required" },
      status: "accepted",
      timeline: [ev("reserved", 48 * MIN, "patient"), ev("accepted", 40 * MIN)],
      placedAt: now - 48 * MIN,
      holdExpiresAt: now + 72 * MIN,
    },
    {
      id: "ML-ORD-1035",
      customer: masked("M*** H***"),
      pharmacyId: "ph-riverside",
      items: [{ variantId: "amlodipine-5", qty: 30, unitPrice: taka(8) }],
      fulfilment: "courier",
      courierFee: taka(60),
      serviceFee: 0,
      payment: "cod",
      address: { recipient: "M*** H***", phone: "01X-XXXX-5521", line: "Dhamrai (masked)" },
      rx: { required: true, status: "pending", document: "sample-prescription.pdf" },
      status: "rx_review",
      timeline: [ev("reserved", 65 * MIN, "patient"), ev("rx_review", 65 * MIN, "system")],
      placedAt: now - 65 * MIN,
    },
    {
      id: "ML-ORD-1031",
      customer: masked("T*** I***"),
      pharmacyId: "ph-riverside",
      items: [{ variantId: "omeprazole-20", qty: 14, unitPrice: taka(7) }],
      fulfilment: "pickup",
      courierFee: 0,
      serviceFee: 0,
      payment: "cod",
      rx: { required: false, status: "not_required" },
      status: "completed",
      timeline: [
        ev("reserved", 3 * HOUR, "patient"),
        ev("accepted", 175 * MIN),
        ev("ready", 170 * MIN),
        ev("completed", 150 * MIN),
      ],
      placedAt: now - 3 * HOUR,
    },
    {
      id: "ML-ORD-1027",
      customer: masked("N*** B***"),
      pharmacyId: "ph-riverside",
      items: [{ variantId: "cetirizine-10", qty: 10, unitPrice: taka(3) }],
      fulfilment: "pickup",
      courierFee: 0,
      serviceFee: 0,
      payment: "cod",
      rx: { required: false, status: "not_required" },
      status: "cancelled",
      timeline: [ev("reserved", 5 * HOUR, "patient"), ev("cancelled", 290 * MIN, "patient")],
      placedAt: now - 5 * HOUR,
    },
    // The demo patient's history (U06 "Earlier" / Completed tab: 28:4569, 28:5424)
    {
      id: "ML-ORD-0987",
      customer: "me",
      pharmacyId: "ph-greenfield",
      items: [{ variantId: "ors-sachet", qty: 10, unitPrice: taka(6) }],
      fulfilment: "pickup",
      courierFee: 0,
      serviceFee: 0,
      payment: "cod",
      rx: { required: false, status: "not_required" },
      status: "completed",
      timeline: [
        ev("reserved", 9 * DAY, "patient"),
        ev("accepted", 9 * DAY - 10 * MIN),
        ev("ready", 9 * DAY - 30 * MIN),
        ev("completed", 9 * DAY - 2 * HOUR),
      ],
      placedAt: now - 9 * DAY,
    },
    {
      // Figma 28:5424 lists it as "ML-ORD-0941 · Central Care · Cetirizine 10 mg × 10 · pickup".
      id: "ML-ORD-0941",
      customer: "me",
      pharmacyId: "ph-central",
      items: [{ variantId: "cetirizine-10", qty: 10, unitPrice: taka(3) }],
      fulfilment: "pickup",
      courierFee: 0,
      serviceFee: 0,
      payment: "cod",
      rx: { required: false, status: "not_required" },
      status: "completed",
      timeline: [
        ev("reserved", 24 * DAY, "patient"),
        ev("accepted", 24 * DAY - 12 * MIN),
        ev("ready", 24 * DAY - 40 * MIN),
        ev("completed", 24 * DAY - 3 * HOUR),
      ],
      placedAt: now - 24 * DAY,
    },
    {
      id: "ML-ORD-0874",
      customer: "me",
      pharmacyId: "ph-riverside",
      items: [{ variantId: "omeprazole-20", qty: 14, unitPrice: taka(7) }],
      fulfilment: "courier",
      courierFee: taka(60),
      serviceFee: 0,
      payment: "cod",
      rx: { required: false, status: "not_required" },
      courierRef: "SF-DEMO-88045",
      status: "completed",
      timeline: [
        ev("reserved", 41 * DAY, "patient"),
        ev("accepted", 41 * DAY - 15 * MIN),
        ev("dispatched", 41 * DAY - HOUR),
        ev("completed", 41 * DAY - 4 * HOUR),
      ],
      placedAt: now - 41 * DAY,
    },
  ];
  const reservations: Reservation[] = [
    {
      id: "RSV-ML-ORD-1039",
      orderId: "ML-ORD-1039",
      pharmacyId: "ph-riverside",
      variantId: "ors-sachet",
      qty: 10,
      status: "active",
      createdAt: now - 48 * MIN,
    },
    {
      id: "RSV-ML-ORD-1035",
      orderId: "ML-ORD-1035",
      pharmacyId: "ph-riverside",
      variantId: "amlodipine-5",
      qty: 30,
      status: "active",
      createdAt: now - 65 * MIN,
    },
    {
      id: "RSV-ML-ORD-1031",
      orderId: "ML-ORD-1031",
      pharmacyId: "ph-riverside",
      variantId: "omeprazole-20",
      qty: 14,
      status: "consumed",
      createdAt: now - 3 * HOUR,
      settledAt: now - 150 * MIN,
    },
    {
      id: "RSV-ML-ORD-1027",
      orderId: "ML-ORD-1027",
      pharmacyId: "ph-riverside",
      variantId: "cetirizine-10",
      qty: 10,
      status: "released",
      createdAt: now - 5 * HOUR,
      settledAt: now - 290 * MIN,
    },
  ];
  return { orders, reservations };
}

export const DISTRIBUTORS: Distributor[] = [
  {
    id: "dist-meridian",
    name: "Meridian Distributors",
    city: "Dhaka",
    leadDays: 1,
    leadLabel: "1-day delivery",
    minOrder: taka(500),
    freeDeliveryOver: taka(500),
    badge: "Authorized (demo)",
  },
  {
    id: "dist-delta",
    name: "Delta Pharma Supply",
    city: "Gazipur",
    leadDays: 2,
    leadLabel: "2-day delivery",
    minOrder: taka(1000),
    freeDeliveryOver: taka(1000),
    badge: "Authorized (demo)",
  },
  {
    id: "dist-northline",
    name: "Northline Wholesale",
    city: "Savar",
    leadDays: 1,
    leadLabel: "next-day",
    minOrder: taka(800),
    freeDeliveryOver: taka(800),
    badge: "Verified (demo)",
  },
];

const cat = (
  distributorId: string,
  variantId: string,
  packLabel: string,
  unitsPerPack: number,
  minPacks: number,
  price: number,
  availability: CatalogItem["availability"],
  leadLabel: string,
  note?: string,
): CatalogItem => ({
  id: `${distributorId}:${variantId}`,
  distributorId,
  variantId,
  packLabel,
  unitsPerPack,
  minPacks,
  pricePerPack: taka(price),
  availability,
  leadLabel,
  note,
});

export const CATALOG: CatalogItem[] = [
  cat(
    "dist-meridian",
    "paracetamol-500",
    "Box · 10 × 10 tablets",
    100,
    2,
    150,
    "In stock",
    "1 day",
    "Generic · tablet",
  ),
  cat(
    "dist-meridian",
    "metformin-500",
    "Box · 10 × 10 tablets",
    100,
    2,
    320,
    "In stock",
    "1 day",
    "Generic · tablet · Rx",
  ),
  cat(
    "dist-meridian",
    "salbutamol-100",
    "Pack · 6 inhalers",
    6,
    1,
    1380,
    "Limited",
    "2 days",
    "Inhaler · Rx",
  ),
  cat(
    "dist-meridian",
    "ors-sachet",
    "Carton · 100 sachets",
    100,
    1,
    480,
    "In stock",
    "1 day",
    "20.5 g sachet",
  ),
  cat(
    "dist-meridian",
    "cetirizine-10",
    "Box · 10 × 10 tablets",
    100,
    2,
    210,
    "In stock",
    "1 day",
    "Generic · tablet",
  ),
  cat(
    "dist-meridian",
    "omeprazole-20",
    "Box · 10 × 10 capsules",
    100,
    1,
    520,
    "In stock",
    "2 days",
    "Generic · capsule",
  ),
  cat(
    "dist-delta",
    "paracetamol-500",
    "Box · 10 × 10 tablets",
    100,
    4,
    142,
    "In stock",
    "2 days",
    "Generic · tablet",
  ),
  cat(
    "dist-delta",
    "amlodipine-5",
    "Box · 10 × 10 tablets",
    100,
    2,
    610,
    "In stock",
    "2 days",
    "Generic · tablet · Rx",
  ),
  cat(
    "dist-delta",
    "insulin-glargine",
    "Pack · 5 pens",
    5,
    1,
    5450,
    "Limited",
    "2 days",
    "Pen · cold-chain · Rx",
  ),
  cat(
    "dist-delta",
    "losartan-50",
    "Box · 10 × 10 tablets",
    100,
    2,
    480,
    "In stock",
    "2 days",
    "Generic · tablet · Rx",
  ),
  cat(
    "dist-northline",
    "ors-sachet",
    "Carton · 100 sachets",
    100,
    2,
    470,
    "In stock",
    "Next day",
    "20.5 g sachet",
  ),
  cat(
    "dist-northline",
    "montelukast-10",
    "Box · 10 × 10 tablets",
    100,
    1,
    860,
    "In stock",
    "Next day",
    "Generic · tablet · Rx",
  ),
  cat(
    "dist-northline",
    "metformin-500",
    "Box · 10 × 10 tablets",
    100,
    2,
    330,
    "Out of stock",
    "—",
    "Generic · tablet · Rx",
  ),
];

// ---------------------------------------------------------------- facilities & donors

type FacilitySpec = Omit<Institution, "map"> & { map?: Institution["map"] };
const facility = ({ map, ...f }: FacilitySpec): Institution => ({ ...f, map: map ?? legacyMapPoint(f.geo) });

/**
 * Fictional hospitals and blood collection points at real coordinates. `inst-savar` is the
 * institution portal's own facility; unverified facilities are hidden from the request picker.
 */
export const INSTITUTIONS: Institution[] = [
  facility({
    id: MY_INSTITUTION_ID,
    name: "Savar Health Centre (demo)",
    shortName: "Savar Health Centre",
    kind: "Blood bank",
    verified: true,
    officer: "Dr. Nasrin S.",
    area: "Savar",
    geo: { lat: 23.8605, lng: 90.261 },
    map: { x: 705, y: 1180 },
  }),
  facility({
    id: "inst-ju-medical",
    name: "Campus Medical Centre (demo)",
    shortName: "Campus Medical Centre",
    kind: "Medical centre",
    verified: true,
    officer: "Dr. Farhana K.",
    area: "Savar",
    geo: { lat: 23.8792, lng: 90.2716 },
  }),
  facility({
    id: "inst-dhamrai",
    name: "Dhamrai Community Hospital (demo)",
    shortName: "Dhamrai Community Hospital",
    kind: "Hospital",
    verified: true,
    officer: "Dr. Kamal H.",
    area: "Dhamrai",
    geo: { lat: 23.9128, lng: 90.2172 },
  }),
  facility({
    id: "inst-ashulia",
    name: "Ashulia General Hospital (demo)",
    shortName: "Ashulia General Hospital",
    kind: "Hospital",
    verified: true,
    officer: "Dr. Shamima R.",
    area: "Ashulia",
    geo: { lat: 23.9334, lng: 90.2861 },
  }),
  facility({
    id: "inst-hemayetpur",
    name: "Hemayetpur Blood Collection Point (demo)",
    shortName: "Hemayetpur Collection Point",
    kind: "Blood collection point",
    verified: true,
    officer: "M. Rahman",
    area: "Hemayetpur",
    geo: { lat: 23.7957, lng: 90.2688 },
  }),
  facility({
    id: "inst-aminbazar",
    name: "Aminbazar Diagnostic & Blood Centre (demo)",
    shortName: "Aminbazar Blood Centre",
    kind: "Blood collection point",
    verified: true,
    officer: "Dr. Imran A.",
    area: "Aminbazar",
    geo: { lat: 23.7918, lng: 90.3163 },
  }),
  facility({
    id: "inst-nabinagar",
    name: "Nabinagar Maternity Clinic (demo)",
    shortName: "Nabinagar Clinic",
    kind: "Clinic",
    verified: false,
    officer: "Dr. Selina P.",
    area: "Nabinagar",
    geo: { lat: 23.9071, lng: 90.2594 },
  }),
];

const HOME_FACILITY = INSTITUTIONS[0];

/** ISO date `days` before `now` (relative, so eligibility reads the same on every demo day). */
const isoDaysAgo = (now: number, days: number) => new Date(now - days * DAY).toISOString().slice(0, 10);

function donors(now: number): Donor[] {
  const d = (id: string, group: Donor["group"], areaId: string, extra: Partial<Donor> = {}): Donor => {
    const area = DONOR_AREAS.find((a) => a.id === areaId)!;
    return {
      id,
      isMe: false,
      group,
      optedIn: true,
      available: true,
      areaId,
      // Aggregate geography only: the area cell's centre, never the donor's home.
      distanceKm: aerialKm(area.geo, HOME_FACILITY.geo),
      zone: quadrantOf(HOME_FACILITY.geo, area.geo),
      history: [],
      recognition: { points: 0, credited: [] },
      ...extra,
    };
  };
  const ago = (days: number) => ({ lastDonation: isoDaysAgo(now, days) });
  const off = { optedIn: false };
  const away = { available: false };
  return [
    // Figma scenario volunteers (ids, groups, bands and simulated behaviour unchanged).
    d("D01", "B+", "area-ju", { sim: { response: "accept", afterMs: 8_000 } }),
    d("D02", "B+", "area-aukpara", {
      isMe: true,
      lastDonation: "2026-07-14",
      history: [
        { date: "2026-07-14", facility: "Dhaka Medical blood bank (demo)" },
        { date: "2026-02-02", facility: "Savar Health Centre (demo)" },
      ],
      recognition: { points: 120, credited: ["seed-2026-02-02", "seed-2026-07-14"] },
    }),
    d("D03", "B+", "area-birulia", { sim: { response: "decline", afterMs: 14_000 } }),
    d("D05", "B+", "area-savar-cantonment", { sim: { response: "none", afterMs: 0 } }),
    d("D06", "B+", "area-radio-colony", { sim: { response: "none", afterMs: 0 } }),
    d("D07", "B+", "area-ulail", { sim: { response: "none", afterMs: 0 } }),
    d("D08", "B+", "area-dhamrai", { sim: { response: "accept", afterMs: 10_000 } }),
    d("D09", "B+", "area-savar-bazar", { available: false }),
    d("D04", "O+", "area-genda"),
    d("D10", "A+", "area-ju"),
    d("D11", "AB+", "area-birulia"),
    d("D12", "AB+", "area-bank-town"),
    d("D13", "B-", "area-ulail"),
    d("D14", "O-", "area-savar-cantonment"),
    // Expanded synthetic pool (no simulated responses; they only change aggregate counts).
    // B+
    d("D15", "B+", "area-genda", ago(200)),
    d("D16", "B+", "area-tetuljhora"),
    d("D17", "B+", "area-savar-bazar", ago(40)), // donated recently → not eligible yet
    d("D18", "B+", "area-bank-town", off),
    d("D19", "B+", "area-nabinagar"),
    d("D20", "B+", "area-hemayetpur", ago(150)),
    d("D21", "B+", "area-zirabo"),
    d("D22", "B+", "area-aminbazar", away),
    // O+
    d("D23", "O+", "area-ju", ago(300)),
    d("D24", "O+", "area-savar-cantonment"),
    d("D25", "O+", "area-aukpara", ago(60)),
    d("D26", "O+", "area-radio-colony"),
    d("D27", "O+", "area-ulail", off),
    d("D28", "O+", "area-tetuljhora"),
    d("D29", "O+", "area-nabinagar", ago(130)),
    d("D30", "O+", "area-hemayetpur"),
    d("D31", "O+", "area-dhamrai"),
    d("D32", "O+", "area-zirabo", away),
    d("D33", "O+", "area-baipail"),
    d("D34", "O+", "area-aminbazar"),
    d("D35", "O+", "area-birulia", ago(20)),
    // A+
    d("D36", "A+", "area-genda"),
    d("D37", "A+", "area-savar-bazar", ago(180)),
    d("D38", "A+", "area-bank-town"),
    d("D39", "A+", "area-aukpara", away),
    d("D40", "A+", "area-nabinagar"),
    d("D41", "A+", "area-hemayetpur", ago(45)),
    d("D42", "A+", "area-dhamrai"),
    d("D43", "A+", "area-baipail", off),
    d("D44", "A+", "area-zirabo"),
    d("D45", "A+", "area-aminbazar"),
    // AB+ · negatives (rare groups, as in the Bangladesh donor population)
    d("D46", "AB+", "area-savar-cantonment"),
    d("D47", "AB+", "area-hemayetpur", ago(90)),
    d("D48", "A-", "area-radio-colony"),
    d("D49", "O-", "area-dhamrai"),
    d("D50", "AB-", "area-nabinagar"),
  ];
}

function bloodRequests(now: number): { requests: BloodRequest[]; responses: DonorResponse[] } {
  const base = {
    mine: false,
    requester: "Masked",
    relation: "Family member",
    institutionId: MY_INSTITUTION_ID,
    urgency: "within_24h" as const,
    radiusKm: 5,
    contact: "facility" as const,
  };
  const requests: BloodRequest[] = [
    {
      ...base,
      id: "REQ-2409",
      group: "O-",
      component: "platelets",
      units: 1,
      neededBy: now + 15 * HOUR,
      status: "searching",
      createdAt: now - 3 * HOUR,
      verifiedAt: now - 170 * MIN,
      verifiedBy: "N. Akter",
      notified: 4,
      events: [
        { at: now - 3 * HOUR, kind: "submitted", text: "Request submitted" },
        { at: now - 170 * MIN, kind: "verified", text: "Verified by N. Akter · broadcast to ~4 donors" },
      ],
    },
    {
      ...base,
      id: "REQ-2405",
      group: "A+",
      component: "whole_blood",
      units: 3,
      neededBy: now + 19 * HOUR,
      status: "searching",
      createdAt: now - 6 * HOUR,
      verifiedAt: now - 5 * HOUR,
      verifiedBy: "N. Akter",
      notified: 5,
      events: [
        { at: now - 6 * HOUR, kind: "submitted", text: "Request submitted" },
        { at: now - 5 * HOUR, kind: "verified", text: "Verified by N. Akter · broadcast to ~5 donors" },
        { at: now - 2 * HOUR, kind: "accept", text: "Volunteer #D10 accepted" },
      ],
    },
    {
      ...base,
      id: "REQ-2398",
      group: "AB+",
      component: "plasma",
      units: 2,
      urgency: "planned",
      neededBy: now + 2 * DAY,
      status: "searching",
      createdAt: now - DAY,
      verifiedAt: now - 23 * HOUR,
      verifiedBy: "N. Akter",
      notified: 3,
      events: [
        { at: now - DAY, kind: "submitted", text: "Request submitted" },
        { at: now - 23 * HOUR, kind: "verified", text: "Verified · broadcast to ~3 donors" },
      ],
    },
    {
      ...base,
      id: "REQ-2391",
      group: "B-",
      component: "red_cells",
      units: 1,
      urgency: "urgent",
      neededBy: now - 20 * HOUR,
      status: "fulfilled",
      createdAt: now - 30 * HOUR,
      verifiedAt: now - 29 * HOUR,
      notified: 2,
      closedAt: now - 22 * HOUR,
      events: [
        { at: now - 30 * HOUR, kind: "submitted", text: "Request submitted" },
        { at: now - 22 * HOUR, kind: "fulfilled", text: "1 of 1 units confirmed · request closed" },
      ],
    },
    {
      ...base,
      id: "REQ-2388",
      group: "O+",
      component: "red_cells",
      units: 2,
      urgency: "urgent",
      neededBy: now - 23 * HOUR,
      status: "rejected",
      reason: "Duplicate request",
      createdAt: now - 27 * HOUR,
      notified: 0,
      closedAt: now - 26 * HOUR,
      events: [
        { at: now - 27 * HOUR, kind: "submitted", text: "Request submitted" },
        { at: now - 26 * HOUR, kind: "rejected", text: "Rejected · duplicate request" },
      ],
    },
    // U09 donor mode (28:6212 / 28:6558): the verified B+ request shown to "me" (D02, ~3 km).
    {
      ...base,
      id: "REQ-2410",
      group: "B+",
      component: "red_cells",
      units: 2,
      urgency: "urgent",
      neededBy: todayAt(now, 21, 0),
      status: "searching",
      createdAt: now - 50 * MIN,
      verifiedAt: now - 40 * MIN,
      verifiedBy: "N. Akter",
      notified: 6,
      events: [
        { at: now - 50 * MIN, kind: "submitted", text: "Request submitted" },
        { at: now - 40 * MIN, kind: "verified", text: "Verified by N. Akter · broadcast to ~6 donors" },
        { at: now - 35 * MIN, kind: "decline", text: "Volunteer #D01 declined · no penalty" },
        { at: now - 30 * MIN, kind: "decline", text: "Volunteer #D03 declined · no penalty" },
      ],
    },
  ];
  const responses: DonorResponse[] = [
    {
      id: "RSP-REQ-2405-D10",
      requestId: "REQ-2405",
      donorId: "D10",
      status: "accepted",
      respondedAt: now - 2 * HOUR,
      updatedAt: now - 2 * HOUR,
    },
    {
      id: "RSP-REQ-2398-D11",
      requestId: "REQ-2398",
      donorId: "D11",
      status: "scheduled",
      respondedAt: now - 20 * HOUR,
      appointmentAt: now + 40 * HOUR,
      updatedAt: now - 19 * HOUR,
    },
    {
      id: "RSP-REQ-2398-D12",
      requestId: "REQ-2398",
      donorId: "D12",
      status: "scheduled",
      respondedAt: now - 18 * HOUR,
      appointmentAt: now + 41 * HOUR,
      updatedAt: now - 17 * HOUR,
    },
    {
      id: "RSP-REQ-2391-D13",
      requestId: "REQ-2391",
      donorId: "D13",
      status: "donated",
      respondedAt: now - 28 * HOUR,
      donatedAt: now - 22 * HOUR,
      updatedAt: now - 22 * HOUR,
    },
    // REQ-2410: the simulated volunteers already answered, so the ticker leaves it alone and
    // D01 stays free to accept the patient's own B+ request (U08).
    {
      id: "RSP-REQ-2410-D01",
      requestId: "REQ-2410",
      donorId: "D01",
      status: "declined",
      respondedAt: now - 35 * MIN,
      updatedAt: now - 35 * MIN,
    },
    {
      id: "RSP-REQ-2410-D03",
      requestId: "REQ-2410",
      donorId: "D03",
      status: "declined",
      respondedAt: now - 30 * MIN,
      updatedAt: now - 30 * MIN,
    },
  ];
  return { requests, responses };
}

function bloodStock(now: number): BloodStock[] {
  const rows: [BloodStock["group"], BloodStock["component"], number, number, number, number, number][] = [
    // group, component, available, reserved, pending screening, expiring ≤ 7 d, updated (hours ago)
    ["B+", "red_cells", 4, 2, 1, 1, 0.5],
    ["B+", "platelets", 2, 0, 0, 2, 4],
    ["O+", "red_cells", 12, 2, 1, 0, 1],
    ["O+", "plasma", 6, 1, 0, 0, 24],
    ["O-", "red_cells", 2, 0, 0, 0, 26],
    ["A+", "red_cells", 10, 2, 1, 1, 7],
    ["A-", "red_cells", 3, 0, 0, 0, 50],
    ["AB+", "plasma", 5, 1, 0, 0, 74],
    ["B-", "red_cells", 1, 0, 0, 0, 74],
    ["AB-", "red_cells", 0, 0, 0, 0, 98],
  ];
  return rows.map(([group, component, available, reserved, pendingScreening, expiringSoon, h]) => ({
    id: `BS-${MY_INSTITUTION_ID}-${group}-${component}`,
    institutionId: MY_INSTITUTION_ID,
    group,
    component,
    available,
    reserved,
    pendingScreening,
    expiringSoon,
    updatedAt: now - h * HOUR,
  }));
}

export function createSeed(now: number): DemoState {
  const { orders, reservations } = seededOrders(now);
  const { requests, responses } = bloodRequests(now);
  return {
    schemaVersion: SCHEMA_VERSION,
    seededAt: now,
    counters: { order: 1042, invoice: 391, po: 418, request: 2412, seq: 1 },
    variants: VARIANTS,
    pharmacies: PHARMACIES,
    batches: batches(now),
    reservations,
    orders,
    sales: [],
    adjustments: [],
    distributors: DISTRIBUTORS,
    catalog: CATALOG,
    purchaseOrders: [],
    account: {
      pharmacyId: MY_PHARMACY_ID,
      owner: "Rahim Ahmed",
      branch: "Dhamrai · Branch 1",
      plan: "free",
      // Seeded aggregates beyond the modelled demo SKUs (Figma: 214 listings, 52 sales · ৳6,420 today, 12 completed).
      baseline: { listings: 214, salesTodayCount: 52, salesToday: taka(6420), completedOrders: 12 },
    },
    institutions: INSTITUTIONS,
    donors: donors(now),
    requests,
    responses,
    bloodStock: bloodStock(now),
    bloodAdjustments: [],
    profile: {
      name: "Rahim A.",
      initials: "RA",
      area: "Savar, Dhaka",
      phone: "01X-XXXX-1234",
      address: "House 12, Road 3, Savar Cantonment",
      locale: "en",
      donorId: ME_DONOR_ID,
      privacy: { volunteer: true, publicRecognition: false, shareArea: true },
      // U01 web chips (19:312) and the U02 web recent panel (28:2808).
      recentSearches: ["Paracetamol 500 mg", "ORS sachet", "Cetirizine 10 mg", "Omeprazole 20 mg"],
      recentDetails: {
        "paracetamol 500 mg": { variantId: "paracetamol-500", qty: 20, area: "Savar, Dhaka" },
        "ors sachet": { variantId: "ors-sachet", qty: 10, area: "Savar, Dhaka" },
        "cetirizine 10 mg": { variantId: "cetirizine-10", qty: 10, area: "Ashulia, Dhaka" },
        "omeprazole 20 mg": { variantId: "omeprazole-20", qty: 14, area: "Savar, Dhaka" },
      },
    },
    applied: [],
  };
}

export const DEFAULT_NEEDED_BY = (now: number) => todayAt(now, 21, 0);

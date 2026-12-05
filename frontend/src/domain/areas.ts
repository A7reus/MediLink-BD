import type { DonorArea } from "./types";

/**
 * Demo search areas offered by the patient location picker (U01/U02). The profile stores the
 * English label; `areaShort` gives the locality used in headings ("In stock near Savar").
 * Distances in the demo are approximate straight-line values measured from Savar.
 */
export const AREAS = ["Savar, Dhaka", "Dhamrai, Dhaka", "Ashulia, Dhaka", "Hemayetpur, Dhaka"] as const;
export type Area = (typeof AREAS)[number];

/** Area used when the patient taps "Use my current location" (simulated GPS). */
export const SIMULATED_GPS_AREA: Area = "Savar, Dhaka";

export const areaShort = (area: string) => area.split(",")[0].trim();

// ---------------------------------------------------------------- donor availability cells

/**
 * Coarse synthetic donor availability cells: real locality centres around Savar, JU, Dhamrai,
 * Ashulia, Hemayetpur and Aminbazar. Donors reference a cell id only — never a home location —
 * and every map or list shows them as per-cell aggregates.
 */
export const DONOR_AREAS: DonorArea[] = [
  { id: "area-genda", name: "Genda, Savar", geo: { lat: 23.854, lng: 90.266 } },
  { id: "area-savar-bazar", name: "Savar Bazar", geo: { lat: 23.846, lng: 90.256 } },
  { id: "area-ju", name: "Jahangirnagar University", geo: { lat: 23.881, lng: 90.268 } },
  { id: "area-savar-cantonment", name: "Savar Cantonment", geo: { lat: 23.879, lng: 90.247 } },
  { id: "area-bank-town", name: "Bank Town, Savar", geo: { lat: 23.848, lng: 90.24 } },
  { id: "area-aukpara", name: "Aukpara, Ashulia Rd", geo: { lat: 23.87, lng: 90.288 } },
  { id: "area-radio-colony", name: "Radio Colony, Savar", geo: { lat: 23.864, lng: 90.286 } },
  { id: "area-ulail", name: "Ulail, Savar", geo: { lat: 23.835, lng: 90.25 } },
  { id: "area-birulia", name: "Birulia", geo: { lat: 23.856, lng: 90.3 } },
  { id: "area-tetuljhora", name: "Tetuljhora", geo: { lat: 23.862, lng: 90.225 } },
  { id: "area-nabinagar", name: "Nabinagar", geo: { lat: 23.908, lng: 90.256 } },
  { id: "area-hemayetpur", name: "Hemayetpur", geo: { lat: 23.796, lng: 90.269 } },
  { id: "area-dhamrai", name: "Dhamrai", geo: { lat: 23.895, lng: 90.19 } },
  { id: "area-zirabo", name: "Zirabo", geo: { lat: 23.918, lng: 90.306 } },
  { id: "area-baipail", name: "Baipail", geo: { lat: 23.94, lng: 90.285 } },
  { id: "area-aminbazar", name: "Aminbazar", geo: { lat: 23.79, lng: 90.318 } },
];

export const donorArea = (id: string) => DONOR_AREAS.find((a) => a.id === id);

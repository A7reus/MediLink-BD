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

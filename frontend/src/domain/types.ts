/**
 * Shared, API-shaped domain model for the MediLink BD prototype.
 * The same types are the contract for a future backend (see docs/architecture.md).
 * All money is integer BDT minor units (paisa: ৳1 = 100). All times are epoch ms.
 */

import type { LatLng } from "./geo";

export type { LatLng };
export type Id = string;
export type Money = number; // paisa
export type Timestamp = number; // epoch ms

// ---------------------------------------------------------------- medicine

export type SaleUnit = "tablet" | "capsule" | "sachet" | "bottle" | "inhaler" | "pen";

export interface MedicineVariant {
  id: Id;
  /** Display name incl. strength, e.g. "Paracetamol 500 mg". */
  name: string;
  generic: string;
  strength: string;
  /** Dosage form label, e.g. "Tablet", "Extended-release tablet". */
  form: string;
  unit: SaleUnit;
  /** Units per pack the patient may also count in, e.g. strip of 10. */
  pack?: { label: "strip" | "box" | "bottle" | "carton" | "pack"; units: number };
  /** Secondary descriptor shown under the name, e.g. "Oral rehydration salts · 20.5 g". */
  descriptor?: string;
  category: string;
  rx: boolean;
  coldChain: boolean;
  /** Extra search terms (misspellings, local names). Spelling matches are suggestions only. */
  aliases: string[];
}

export interface Pharmacy {
  id: Id;
  name: string;
  area: string;
  address: string;
  /** Short locality shown in compact rows (Figma "Dhamrai Bazar"); falls back to `address`. */
  shortAddress?: string;
  /** Real coordinates of this fictional pharmacy (demo data). */
  geo: LatLng;
  /**
   * Approximate aerial (straight-line) distance from the demo patient location (DEMO_ORIGIN), km,
   * computed from `geo` with haversine at seed time — never a road distance.
   */
  distanceKm: number;
  closesAt: string; // "11:00 pm"
  openNow: boolean;
  rating: number;
  verified: boolean;
  courier: { available: boolean; fee: Money; eta: string } | null;
  pickupHoldHours: number;
  /** Minutes since last stock sync at seed time; > 24h is shown as stale. */
  syncAgeMinutes: number;
  /** Position on the legacy bundled OSM reference image (1536² px); derived from `geo` for new records. */
  map: { x: number; y: number };
}

export interface InventoryBatch {
  id: Id;
  pharmacyId: Id;
  variantId: Id;
  batchNo: string; // "B-2411" or "—"
  onHand: number;
  price: Money; // per sale unit
  expiry: string | null; // "2027-08"
  listed: boolean;
  reorderLevel: number;
  updatedAt: Timestamp;
}

export type ReservationStatus = "active" | "consumed" | "released";

export interface Reservation {
  id: Id;
  orderId: Id;
  pharmacyId: Id;
  variantId: Id;
  qty: number;
  status: ReservationStatus;
  createdAt: Timestamp;
  settledAt?: Timestamp;
}

export type OrderStatus =
  | "rx_review"
  | "reserved"
  | "accepted"
  | "ready"
  | "dispatched"
  | "completed"
  | "rejected"
  | "cancelled"
  | "expired";

export type Fulfilment = "pickup" | "courier";
export type PaymentMethod = "cod" | "wallet";

export interface OrderEvent {
  status: OrderStatus;
  at: Timestamp;
  note?: string;
  by: "patient" | "pharmacy" | "system";
}

export interface OrderItem {
  variantId: Id;
  qty: number;
  unitPrice: Money;
}

export interface OrderAddress {
  recipient: string;
  phone: string;
  line: string;
  /** Demo area label ("Savar, Dhaka"); optional for older payloads. */
  area?: string;
}

export interface Order {
  id: Id; // "ML-ORD-1042"
  /** "me" for the demo patient; other customers are masked. */
  customer: "me" | { masked: string; contact: string };
  pharmacyId: Id;
  items: OrderItem[];
  fulfilment: Fulfilment;
  courierFee: Money;
  serviceFee: Money;
  payment: PaymentMethod;
  address?: OrderAddress;
  rx: { required: boolean; status: "not_required" | "pending" | "approved" | "rejected"; document?: string };
  status: OrderStatus;
  timeline: OrderEvent[];
  reason?: string;
  courierRef?: string;
  placedAt: Timestamp;
  holdExpiresAt?: Timestamp;
  /** Idempotency key of the checkout that created it (lets a repeated submit find the order). */
  clientToken?: string;
}

export interface SaleLine {
  variantId: Id;
  qty: number;
  unitPrice: Money;
  batchNos: string[];
}

export interface Sale {
  id: Id; // "INV-DEMO-0391"
  pharmacyId: Id;
  lines: SaleLine[];
  subtotal: Money;
  discountPct: number;
  total: Money;
  payment: "cash" | "wallet";
  cashReceived?: Money;
  change?: Money;
  at: Timestamp;
  clientToken: string;
}

export interface StockAdjustment {
  id: Id;
  pharmacyId: Id;
  batchId: Id;
  variantId: Id;
  delta: number;
  reason: string;
  at: Timestamp;
  source: "manual" | "pos" | "order" | "procurement";
}

export interface Distributor {
  id: Id;
  name: string;
  city: string;
  leadDays: number;
  leadLabel: string;
  minOrder: Money;
  freeDeliveryOver: Money;
  badge: "Authorized (demo)" | "Verified (demo)";
}

export interface CatalogItem {
  id: Id;
  distributorId: Id;
  variantId: Id;
  packLabel: string; // "Box · 10 × 10 tablets"
  unitsPerPack: number;
  minPacks: number;
  pricePerPack: Money;
  availability: "In stock" | "Limited" | "Out of stock";
  leadLabel: string;
  note?: string;
}

export type PurchaseOrderStatus = "placed" | "received";

export interface PurchaseOrder {
  id: Id; // "PO-DEMO-0418"
  pharmacyId: Id;
  distributorId: Id;
  lines: { catalogItemId: Id; packs: number }[];
  subtotal: Money;
  deliveryFee: Money;
  total: Money;
  status: PurchaseOrderStatus;
  placedAt: Timestamp;
  receivedAt?: Timestamp;
}

export type Plan = "free" | "pro";

export interface PharmacyAccount {
  pharmacyId: Id;
  owner: string;
  branch: string;
  plan: Plan;
  planChangedAt?: Timestamp;
  /** Seeded aggregates for rows outside the modelled demo SKUs (shown as seeded data). */
  baseline: {
    listings: number;
    salesTodayCount: number;
    salesToday: Money;
    completedOrders: number;
  };
}

// ---------------------------------------------------------------- blood

export type BloodGroup = "A+" | "A-" | "B+" | "B-" | "O+" | "O-" | "AB+" | "AB-";
export type BloodComponent = "red_cells" | "whole_blood" | "platelets" | "plasma" | "unknown";
export type Urgency = "urgent" | "within_24h" | "planned";

export interface Institution {
  id: Id;
  name: string;
  shortName: string;
  kind: string;
  verified: boolean;
  officer: string;
  /** Locality label ("Savar", "Dhamrai"…). */
  area: string;
  /** Real coordinates of this fictional facility (demo data); the meeting point for donors. */
  geo: LatLng;
  /** Position on the legacy static map image. */
  map: { x: number; y: number };
}

/**
 * Coarse synthetic donor availability cell (a named locality with a centre point). Donors only
 * ever reference a cell — never a home location — and are shown as aggregates per cell.
 */
export interface DonorArea {
  id: Id;
  name: string;
  /** Centre of the cell (a locality centre, not anyone's address). */
  geo: LatLng;
}

export interface Donor {
  id: Id; // "D01"
  isMe: boolean;
  group: BloodGroup;
  optedIn: boolean;
  available: boolean;
  /** Coarse availability cell (see DONOR_AREAS); never an exact location. */
  areaId: Id;
  /**
   * Approximate aerial distance (km) from the donor's area cell centre to the home facility
   * (MY_INSTITUTION_ID), computed at seed time. Use `donorDistanceKm` for other facilities.
   */
  distanceKm: number;
  /** Compass quadrant of the area cell as seen from the home facility (aggregate zones only). */
  zone: "north" | "east" | "south" | "west";
  lastDonation?: string; // ISO date
  history: { date: string; facility: string }[];
  recognition: { points: number; credited: Id[] };
  /** Simulated behaviour for non-user volunteers after a broadcast. */
  sim?: { response: "accept" | "decline" | "none"; afterMs: number };
}

export type BloodRequestStatus =
  "pending_verification" | "searching" | "fulfilled" | "rejected" | "cancelled" | "expired";

export interface BloodRequestEvent {
  at: Timestamp;
  kind: string;
  text: string;
}

export interface BloodRequest {
  id: Id; // "REQ-2412"
  mine: boolean;
  requester: string; // masked
  relation: string;
  group: BloodGroup;
  component: BloodComponent;
  units: number;
  institutionId: Id;
  ward?: string;
  neededBy: Timestamp;
  urgency: Urgency;
  radiusKm: number;
  contact: "facility" | "app";
  notes?: string;
  status: BloodRequestStatus;
  createdAt: Timestamp;
  verifiedAt?: Timestamp;
  verifiedBy?: string;
  notified: number;
  reason?: string;
  closedAt?: Timestamp;
  events: BloodRequestEvent[];
}

export type DonorResponseStatus =
  "accepted" | "scheduled" | "donated" | "deferred" | "declined" | "withdrawn" | "released";

export interface DonorResponse {
  id: Id;
  requestId: Id;
  donorId: Id;
  status: DonorResponseStatus;
  respondedAt: Timestamp;
  appointmentAt?: Timestamp;
  donatedAt?: Timestamp;
  updatedAt: Timestamp;
}

export interface BloodStock {
  id: Id;
  institutionId: Id;
  group: BloodGroup;
  component: Exclude<BloodComponent, "unknown">;
  available: number;
  reserved: number;
  pendingScreening: number;
  expiringSoon: number;
  updatedAt: Timestamp;
}

export interface BloodStockAdjustment {
  id: Id;
  stockId: Id;
  kind: "add" | "approve" | "remove";
  units: number;
  reason: string;
  expiry?: string;
  at: Timestamp;
}

// ---------------------------------------------------------------- patient

export type Locale = "en" | "bn";

export interface PatientProfile {
  name: string;
  initials: string;
  area: string;
  phone: string;
  address: string;
  locale: Locale;
  donorId: Id;
  privacy: { volunteer: boolean; publicRecognition: boolean; shareArea: boolean };
  recentSearches: string[];
  /**
   * What was searched for each recent term (keyed by lower-case term): product, quantity in sale
   * units and area, so a recent chip can reopen the same search. Optional for older payloads.
   */
  recentDetails?: Record<string, RecentSearchDetail>;
}

export interface RecentSearchDetail {
  variantId: Id;
  qty: number;
  area: string;
}

// ---------------------------------------------------------------- world

export interface Counters {
  order: number;
  invoice: number;
  po: number;
  request: number;
  seq: number;
}

export interface DemoState {
  schemaVersion: number;
  seededAt: Timestamp;
  counters: Counters;
  variants: MedicineVariant[];
  pharmacies: Pharmacy[];
  batches: InventoryBatch[];
  reservations: Reservation[];
  orders: Order[];
  sales: Sale[];
  adjustments: StockAdjustment[];
  distributors: Distributor[];
  catalog: CatalogItem[];
  purchaseOrders: PurchaseOrder[];
  account: PharmacyAccount;
  institutions: Institution[];
  donors: Donor[];
  requests: BloodRequest[];
  responses: DonorResponse[];
  bloodStock: BloodStock[];
  bloodAdjustments: BloodStockAdjustment[];
  profile: PatientProfile;
  /** Idempotency keys of already-applied client actions. */
  applied: string[];
}

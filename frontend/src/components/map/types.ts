import type { Ref } from "react";
import type { MapPinType } from "@/components/ui/MapPin";
import type { GeoBounds, Insets, LatLng, LocateStatus } from "./geo";

export type { GeoBounds, Insets, LatLng, LocateStatus };

/** A pin. Rendered with the Figma `MapPin` (silhouette + icon + text, never colour alone). */
export type GeoMarker = {
  id: string;
  position: LatLng;
  /** Figma pin type when not selected: full | partial | unavailable | hospital | user. */
  pin: Exclude<MapPinType, "selected">;
  /** Tag text, e.g. the quantity ("40"). */
  label?: string;
  /** Tag text while selected, e.g. "Riverside · 40". Defaults to `label`. */
  selectedLabel?: string;
  /** Accessible name, e.g. "Riverside Pharmacy, 40 tablets in stock". */
  accessibleName: string;
  /** De-emphasised (filtered out / not matching) but still selectable. */
  muted?: boolean;
  /** Set false to keep this pin out of clusters (e.g. the facility). Default true. */
  clusterable?: boolean;
};

/** A radius ring in metres (e.g. search radius around the patient or a facility). */
export type GeoCircle = {
  id: string;
  center: LatLng;
  radiusM: number;
  /** Label on the ring's top edge, e.g. "5 km". */
  label?: string;
  /** Calm expanding pulse inside the ring (active search). Static under reduced motion. */
  pulse?: boolean;
};

/**
 * A coarse aggregate area (donor zones). Never a precise individual location: give either a
 * circle (`center` + `radiusM`) or a polygon of a few vertices.
 */
export type GeoZone = {
  id: string;
  label: string;
  center: LatLng;
  radiusM?: number;
  polygon?: LatLng[];
};

export type GeoCamera = { center: LatLng; zoom: number };

export type GeoMoveEvent = GeoCamera & {
  bounds: GeoBounds;
  /** True when the user panned/zoomed (drag, wheel, pinch, keys, zoom buttons, cluster tap). */
  userInitiated: boolean;
};

export type GeoUnavailableReason = "offline" | "load-failed" | "disabled";

export type GeoLocateResult = { status: LocateStatus; position: LatLng; source: "demo" | "device" };

/** Imperative camera. Moves are animated unless reduced motion; any user input stops them. */
export type GeoMapHandle = {
  flyTo(center: LatLng, zoom?: number): void;
  /** Fit points inside the visible area (map padding + `padding`). */
  fitBounds(points: readonly LatLng[], padding?: Partial<Insets> | number): void;
  /** Back to the current location (demo, or the device fix after "Use my location"). */
  recenter(): void;
  getBounds(): GeoBounds | null;
  getCamera(): GeoCamera | null;
  invalidateSize(): void;
};

export type GeoMapControls = {
  zoom?: boolean;
  fit?: boolean;
  recenter?: boolean;
  locate?: boolean;
};

export type GeoMapProps = {
  /** Accessible name for the map region. */
  label?: string;
  /** Initial camera (uncontrolled after mount; move it with the handle). */
  center?: LatLng;
  zoom?: number;
  markers?: readonly GeoMarker[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Cluster clusterable markers at low zoom. Default true. */
  cluster?: boolean;
  circles?: readonly GeoCircle[];
  zones?: readonly GeoZone[];
  /** Pixels hidden by overlays / bottom sheets; camera moves keep content clear of them. */
  padding?: Partial<Insets>;
  /** Extra bottom offset for the attribution (e.g. a sheet's peek height). */
  attributionOffset?: number;
  /** Which built-in controls to show (default: all). `false` hides them all. */
  controls?: GeoMapControls | false;
  /** "Search this area" pill — the consumer decides when it is visible. */
  searchArea?: { visible: boolean; onClick: () => void };
  /** Show the current-location pin (demo or device). Default true. */
  showLocation?: boolean;
  onMoveEnd?: (e: GeoMoveEvent) => void;
  onReady?: (handle: GeoMapHandle) => void;
  onUnavailable?: (reason: GeoUnavailableReason) => void;
  onAvailable?: () => void;
  onLocate?: (r: GeoLocateResult) => void;
  /** Force the unavailable (list-only) state, e.g. a disabled map or a showcase demo. */
  forceUnavailable?: GeoUnavailableReason | null;
  /** When unavailable, show the explicitly labelled static image instead of a blank panel. */
  staticFallback?: boolean;
  /** Remember the camera under this key across unmount/remount (e.g. list ⇄ map switch). */
  persistKey?: string;
  /** Size the map with a class (it fills it); the layout is reserved before the map loads. */
  className?: string;
  ref?: Ref<GeoMapHandle>;
};

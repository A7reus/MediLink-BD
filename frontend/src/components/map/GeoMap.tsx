"use client";

/**
 * GeoMap — reusable live OpenStreetMap map (Leaflet raster tiles + supercluster).
 *
 *   <GeoMap
 *     className="h-[420px]"                    // reserve the layout; the map fills it
 *     ref={mapRef}                             // GeoMapHandle: flyTo, fitBounds, recenter, getBounds…
 *     center={DEMO_LOCATION} zoom={14}         // initial camera only (uncontrolled afterwards)
 *     markers={markers} selectedId={id} onSelect={setId}
 *     circles={[{ id, center, radiusM: 5000, label: "5 km" }]}
 *     zones={[{ id, center, radiusM: 900, label: "12 donors" }]}   // aggregates only
 *     padding={{ bottom: sheetHeight }} attributionOffset={sheetPeek}
 *     onMoveEnd={(e) => e.userInitiated && setShowSearchArea(true)}
 *     searchArea={{ visible: showSearchArea, onClick: searchHere }}
 *     onUnavailable={() => setView("list")}
 *   />
 *
 * - All map code (Leaflet, its CSS, clustering) loads lazily, client-only; SSR renders the
 *   reserved box with a loading state. One Leaflet instance per mount; Strict Mode safe.
 * - Camera moves happen only on intent (handle calls, controls, cluster taps) and any user
 *   drag/wheel/pinch/key stops them. Reduced motion → no animation.
 * - Tiles: `NEXT_PUBLIC_MAP_TILE_URL` / `NEXT_PUBLIC_MAP_TILE_ATTRIBUTION` (optional, default
 *   OSM). Linked "© OpenStreetMap contributors" attribution is always visible.
 * - Offline or a failed map chunk → "Map unavailable — showing list" + `onUnavailable`; the
 *   static image appears only with `staticFallback`, explicitly labelled as not live.
 * - The wrapper is `isolate`d so Leaflet's z-indexes never rise above app sheets/headers;
 *   use `padding` / `attributionOffset` to keep content clear of a sheet over the map.
 */
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/icons/Icon";
import { useT } from "@/i18n";
import { cx } from "@/lib/cx";
import type { GeoMapClientProps } from "./GeoMapClient";
import type { GeoMapProps, GeoUnavailableReason } from "./types";

function MapLoading() {
  const t = useT();
  return (
    <div role="status" className="absolute inset-0 flex items-center justify-center bg-(--ml-bg-muted)">
      <span className="absolute inset-0 bg-(--ml-bg-subtle) motion-safe:animate-pulse" aria-hidden />
      <span className="shadow-ml-1 t-m-caption relative rounded-(--ml-radius-full) bg-(--ml-bg-base) px-(--ml-space-12) py-(--ml-space-4) text-(--ml-text-secondary)">
        {t("geoMap.loading")}
      </span>
    </div>
  );
}

function LoadFailed({ onLoadFailed }: GeoMapClientProps) {
  useEffect(() => onLoadFailed?.(), [onLoadFailed]);
  return null;
}

const LazyGeoMapClient = dynamic<GeoMapClientProps>(
  () => import("./GeoMapClient").then((m) => m.GeoMapClient).catch(() => LoadFailed),
  { ssr: false, loading: () => <MapLoading /> },
);

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function GeoMap({
  ref,
  className,
  label,
  staticFallback,
  forceUnavailable,
  onUnavailable,
  onAvailable,
  ...rest
}: GeoMapProps) {
  const t = useT();
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const [loadFailed, setLoadFailed] = useState(false);
  // The labelled static image is shown only if it actually loads (offline it may not be cached).
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = !!staticFallback && !imageFailed;
  const reason: GeoUnavailableReason | null =
    forceUnavailable ?? (loadFailed ? "load-failed" : online ? null : "offline");

  const callbacks = useRef({ onUnavailable, onAvailable });
  useEffect(() => {
    callbacks.current = { onUnavailable, onAvailable };
  });
  const lastReason = useRef<GeoUnavailableReason | null>(null);
  useEffect(() => {
    if (reason === lastReason.current) return;
    const was = lastReason.current;
    lastReason.current = reason;
    if (reason) callbacks.current.onUnavailable?.(reason);
    else if (was) callbacks.current.onAvailable?.();
  }, [reason]);

  return (
    <div
      role="region"
      aria-label={label ?? t("geoMap.region")}
      data-geo-map
      data-geo-state={reason ?? "live"}
      className={cx("relative isolate overflow-hidden bg-(--ml-bg-muted)", className)}
    >
      {!loadFailed && <LazyGeoMapClient {...rest} handleRef={ref} onLoadFailed={() => setLoadFailed(true)} />}
      {reason && (
        <div className="absolute inset-0 z-[1150] flex items-center justify-center bg-(--ml-bg-subtle) p-(--ml-space-16)">
          {showImage && (
            // eslint-disable-next-line @next/next/no-img-element -- static export, decorative fallback
            <img
              src="/maps/osm-savar-dhamrai-muted.png"
              alt=""
              onError={() => setImageFailed(true)}
              className="absolute inset-0 size-full object-cover opacity-60 grayscale"
            />
          )}
          <div
            role="status"
            className="shadow-ml-2 relative flex max-w-[360px] flex-col items-center gap-(--ml-space-8) rounded-(--ml-radius-md) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-16) text-center"
          >
            <Icon name="list" size={24} className="text-(--ml-icon-secondary)" />
            <p className="t-m-label-strong text-(--ml-text-primary)">{t("geoMap.unavailable")}</p>
            <p className="t-m-caption text-(--ml-text-secondary)">
              {reason === "offline"
                ? t("geoMap.unavailableOffline")
                : reason === "disabled"
                  ? t("geoMap.unavailableDisabled")
                  : t("geoMap.unavailableFailed")}
            </p>
          </div>
          {showImage && (
            <span className="t-m-caption-strong absolute top-(--ml-space-8) left-(--ml-space-8) rounded-(--ml-radius-xs) bg-(--ml-bg-inverse) px-(--ml-space-8) py-(--ml-space-4) text-(--ml-text-on-brand)">
              {t("geoMap.staticFallback")}
            </span>
          )}
          {loadFailed && (
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="t-m-caption absolute bottom-(--ml-space-4) left-(--ml-space-8) rounded-(--ml-radius-xs) bg-(--ml-bg-base) px-[6px] text-(--ml-text-secondary)"
            >
              © OpenStreetMap contributors
            </a>
          )}
        </div>
      )}
    </div>
  );
}

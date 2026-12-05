"use client";

/* eslint-disable @next/next/no-img-element -- bundled OSM reference image, cropped/scaled in CSS */
import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Icon } from "@/components/icons/Icon";
import { MapAttribution, MapControls } from "@/components/ui/MapOverlays";
import { MapPin, type MapPinType } from "@/components/ui/MapPin";
import { useT } from "@/i18n";
import { cx } from "@/lib/cx";
import {
  centerOn,
  clampView,
  fitPoints,
  isVisible,
  MAP_SRC,
  ringDiameter,
  toScreen,
  YOU,
  zoomAt,
  type Point,
  type Size,
  type View,
} from "./map-geo";

export interface MapPinData {
  id: string;
  point: Point;
  type: Exclude<MapPinType, "selected" | "hospital" | "user">;
  /** Tag text when not selected (stock quantity, e.g. "40"). */
  label: string;
  /** Tag text when selected ("Riverside · 40"). */
  selectedLabel: string;
  accessibleName: string;
  selectedAccessibleName: string;
}

export type MapInsets = { t: number; r: number; b: number; l: number };

const PAN_STEP = 48;
const ZOOM_STEP = 1.25;

/**
 * U03 interactive map (20:609 mobile, 21:553 web): the bundled OSM-derived image with DOM pins,
 * radius rings, zoom/locate controls, bounded drag/keyboard pan and the mandatory OSM credit.
 * Pins are buttons: the first press selects (syncs the list), a second press on the selected pin
 * opens the pharmacy. Off-screen pins are summarised in an edge chip that pans to them.
 */
export function ResultsMap({
  pins,
  selectedId,
  onSelect,
  onOpen,
  radiusKm,
  expandedFromKm,
  youLabel,
  label,
  initial,
  insets = { t: 0, r: 0, b: 0, l: 0 },
  edgeCluster = false,
  edgeLabel,
  edgeAccessibleName,
  overlay,
  bottomOverlay,
  attributionClassName,
  controlsClassName,
  onUnavailable,
  className,
}: {
  pins: MapPinData[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
  radiusKm: number;
  expandedFromKm: number | null;
  youLabel: string;
  label: string;
  /** "fit": all pins + you (web 21:553); "selected": centre the selected pin at 0.75 (20:609). */
  initial: "fit" | "selected";
  /** Area covered by overlays (top bar, bottom sheet) in display px. */
  insets?: MapInsets;
  edgeCluster?: boolean;
  edgeLabel?: (pins: MapPinData[]) => string;
  edgeAccessibleName?: (pins: MapPinData[]) => string;
  overlay?: ReactNode;
  /** Rendered at the bottom; the attribution sits just above it, never covered. */
  bottomOverlay?: ReactNode;
  attributionClassName?: string;
  controlsClassName?: string;
  onUnavailable?: () => void;
  className?: string;
}) {
  const t = useT();
  const helpId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [view, setView] = useState<View | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const { t: it, r: ir, b: ib, l: il } = insets;

  // Measure the viewport.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((s) => (s && s.w === r.width && s.h === r.height ? s : { w: r.width, h: r.height }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const selected = pins.find((p) => p.id === selectedId) ?? null;
  /** Centre of the area left visible between the overlays. */
  const focusPoint = useCallback(
    (s: Size): Point => ({ x: (il + s.w - ir) / 2, y: (it + s.h - ib) / 2 }),
    [it, ir, ib, il],
  );

  // First framing (and re-framing when the result set changes); keep the view inside bounds on resize.
  const framed = useRef<string | null>(null);
  const frameKey = `${initial}|${pins.map((p) => p.id).join(",")}`;
  useLayoutEffect(() => {
    if (!size || size.w === 0 || size.h === 0) return;
    const first = () =>
      initial === "selected" && selected
        ? centerOn(selected.point, 0.75, size, focusPoint(size))
        : fitPoints([...pins.map((p) => p.point), YOU], size, 90, 1);
    if (framed.current !== frameKey) {
      framed.current = frameKey;
      setView(first());
    } else setView((v) => (v ? clampView(v, size) : first()));
    // Only the pin set and mode decide the first framing; later selection changes pan instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, frameKey]);

  // Selecting a card elsewhere (web list) pans the map so its pin is visible (once per selection).
  const [panned, setPanned] = useState<string | null>(null);
  if (selected && size && view && panned !== selected.id) {
    setPanned(selected.id);
    const pad = 40;
    if (!isVisible(selected.point, view, size, { t: it + pad, r: ir + pad, b: ib + pad, l: il + pad }))
      setView(centerOn(selected.point, view.scale, size, focusPoint(size)));
  }

  const zoom = (factor: number) =>
    size && setView((v) => (v ? zoomAt(v, factor, focusPoint(size), size) : v));
  const recenter = () => size && setView((v) => centerOn(YOU, v?.scale ?? 0.75, size, focusPoint(size)));
  const pan = (dx: number, dy: number) =>
    size && setView((v) => (v ? clampView({ ...v, x: v.x + dx, y: v.y + dy }, size) : v));

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => pan(PAN_STEP, 0),
      ArrowRight: () => pan(-PAN_STEP, 0),
      ArrowUp: () => pan(0, PAN_STEP),
      ArrowDown: () => pan(0, -PAN_STEP),
      "+": () => zoom(ZOOM_STEP),
      "=": () => zoom(ZOOM_STEP),
      "-": () => zoom(1 / ZOOM_STEP),
      "0": recenter,
    };
    const fn = keys[e.key];
    if (fn) {
      e.preventDefault();
      fn();
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, a")) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    d.moved = true;
    d.x = e.clientX;
    d.y = e.clientY;
    pan(dx, dy);
  };
  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  // Pins outside the visible area (between the overlays) for the edge chip.
  const hidden =
    edgeCluster && view && size
      ? pins.filter(
          (p) =>
            p.id !== selectedId &&
            !isVisible(p.point, view, size, { t: insets.t, r: insets.r, b: insets.b, l: insets.l }),
        )
      : [];
  const edge = (() => {
    if (!hidden.length || !view || !size) return null;
    const c = hidden.reduce((a, p) => ({ x: a.x + p.point.x, y: a.y + p.point.y }), { x: 0, y: 0 });
    const centroid = { x: c.x / hidden.length, y: c.y / hidden.length };
    const s = toScreen(centroid, view);
    const right = s.x > size.w / 2;
    const top = Math.min(Math.max(s.y, insets.t + 56), size.h - insets.b - 76);
    return { centroid, right, top, x: Math.min(Math.max(s.x, 12), size.w - 6) };
  })();

  const ring = (km: number, expanded: boolean, dim = false) => {
    if (!view) return null;
    const d = ringDiameter(km, view);
    const c = toScreen(YOU, view);
    return (
      <div
        key={`${km}-${expanded}`}
        aria-hidden
        style={{ width: d, height: d, left: c.x - d / 2, top: c.y - d / 2 }}
        className={cx(
          "pointer-events-none absolute flex flex-col items-center rounded-(--ml-radius-full) border-[1.5px] border-dashed border-(--ml-border-brand) bg-(--ml-bg-brand)/6",
          dim && "opacity-80",
        )}
      >
        <span className="t-m-caption-strong -translate-y-1/2 rounded-(--ml-radius-xs) border border-(--ml-border-brand) bg-(--ml-bg-base) px-[6px] py-(--ml-space-2) whitespace-nowrap text-(--ml-text-brand-strong)">
          {expanded ? t("results.ringExpanded", { km }) : t("results.ring", { km })}
        </span>
      </div>
    );
  };

  return (
    <div
      className={cx("relative isolate overflow-hidden bg-(--ml-bg-subtle)", className)}
      data-testid="results-map"
    >
      <div
        ref={ref}
        role="region"
        aria-roledescription="map"
        aria-label={label}
        aria-describedby={helpId}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="absolute inset-0 cursor-grab touch-none outline-none select-none focus-visible:shadow-[inset_0_0_0_3px_var(--ml-border-focus)] active:cursor-grabbing"
        data-view={view ? `${view.scale.toFixed(3)},${Math.round(view.x)},${Math.round(view.y)}` : ""}
      >
        <p id={helpId} className="sr-only">
          {t("results.mapHelp")}
        </p>
        {view && (
          <>
            <img
              src={MAP_SRC}
              alt=""
              draggable={false}
              onError={onUnavailable}
              className="pointer-events-none absolute top-0 left-0 max-w-none"
              style={{
                width: 1536 * view.scale,
                height: 1536 * view.scale,
                transform: `translate(${view.x}px, ${view.y}px)`,
              }}
            />
            {expandedFromKm !== null && ring(radiusKm, true)}
            {expandedFromKm !== null && ring(expandedFromKm, false, true)}
            {expandedFromKm === null && ring(radiusKm, false)}
            {(() => {
              const s = toScreen(YOU, view);
              return (
                <MapPin
                  type="user"
                  accessibleName={youLabel}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ left: s.x, top: s.y }}
                />
              );
            })()}
            {[...pins]
              .sort((a, b) => Number(a.id === selectedId) - Number(b.id === selectedId))
              .map((p) => {
                const s = toScreen(p.point, view);
                const isSel = p.id === selectedId;
                return (
                  <MapPin
                    key={p.id}
                    type={isSel ? "selected" : p.type}
                    label={isSel ? p.selectedLabel : p.label}
                    accessibleName={isSel ? p.selectedAccessibleName : p.accessibleName}
                    aria-pressed={isSel}
                    data-testid={`pin-${p.id}`}
                    onClick={() => (isSel ? onOpen(p.id) : onSelect(p.id))}
                    className={cx(
                      "absolute -translate-x-1/2 -translate-y-full focus-visible:z-[3]",
                      isSel ? "z-[2]" : "z-[1]",
                    )}
                    style={{ left: s.x, top: s.y }}
                  />
                );
              })}
          </>
        )}
      </div>

      {overlay}

      {edge && size && (
        <button
          type="button"
          data-testid="map-edge-cluster"
          aria-label={edgeAccessibleName?.(hidden)}
          onClick={() => setView((v) => (v ? centerOn(edge.centroid, v.scale, size, focusPoint(size)) : v))}
          className={cx(
            "shadow-ml-2 t-m-caption-strong absolute z-[4] flex min-h-[32px] cursor-pointer items-center gap-[6px] rounded-(--ml-radius-sm) border border-(--ml-border-default) bg-(--ml-bg-base) px-[10px] py-[6px] whitespace-nowrap text-(--ml-text-primary) hover:bg-(--ml-bg-subtle)",
            edge.right && "-translate-x-full",
          )}
          style={{ left: edge.right ? edge.x : Math.max(edge.x, 12), top: edge.top }}
        >
          {edgeLabel?.(hidden)}
          <Icon name="arrow-right" size={14} className="text-(--ml-icon-primary)" />
        </button>
      )}

      <MapControls
        className={cx("absolute z-[4]", controlsClassName)}
        onZoomIn={() => zoom(ZOOM_STEP)}
        onZoomOut={() => zoom(1 / ZOOM_STEP)}
        onRecenter={recenter}
        labels={{
          group: t("results.mapControls"),
          zoomIn: t("results.zoomIn"),
          zoomOut: t("results.zoomOut"),
          recenter: t("results.recenter"),
        }}
      />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] flex flex-col">
        <MapAttribution
          className={cx(
            "pointer-events-auto mb-(--ml-space-8) ml-(--ml-space-8) self-start",
            attributionClassName,
          )}
        />
        {bottomOverlay && <div className="pointer-events-auto">{bottomOverlay}</div>}
      </div>
    </div>
  );
}

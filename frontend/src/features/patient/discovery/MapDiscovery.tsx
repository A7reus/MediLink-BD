"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { useT } from "@/i18n";
import { cx } from "@/lib/cx";
import { nextSnap, sheetHeights, snapFor, type SheetSnap } from "./results-map-helpers";

const LEVEL: Record<"full" | "partial" | "none", { icon: IconName; fg: string; box: string }> = {
  full: { icon: "check", fg: "text-(--ml-status-success-fg)", box: "bg-(--ml-status-success-bg)" },
  partial: { icon: "alert", fg: "text-(--ml-status-warning-fg)", box: "bg-(--ml-status-warning-bg)" },
  none: { icon: "close", fg: "text-(--ml-text-secondary)", box: "bg-(--ml-bg-muted)" },
};

export type PinPreviewData = {
  id: string;
  name: string;
  level: "full" | "partial" | "none";
  /** "Requested 20 tablets · 40 available". */
  requested: string;
  /** Shortfall sentence when the quantity is insufficient. */
  shortfall: string | null;
  price: string;
  distance: string;
  updated: string;
  fulfilment: string;
  href: string;
  canReserve: boolean;
};

/**
 * Compact preview of the pin selected on the map (U03): what the patient needs to decide
 * without leaving the map. Navigation only happens through the explicit CTAs.
 */
export function PinPreview({
  data,
  onClose,
  className,
}: {
  data: PinPreviewData;
  onClose?: () => void;
  className?: string;
}) {
  const t = useT();
  const s = LEVEL[data.level];
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      data-testid="pin-preview"
      data-pharmacy={data.id}
      data-motion="card"
      className={cx(
        "flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-12)",
        className,
      )}
    >
      <div className="flex items-start gap-(--ml-space-8)">
        <h3 id={titleId} className="t-m-label-strong m-0 min-w-0 flex-1 text-(--ml-text-primary)">
          <span className="sr-only">{t("pmap.previewLabel", { name: "" })}</span>
          {data.name}
        </h3>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t("results.clearSelection")}
            className="ml-press -m-(--ml-space-8) flex size-[44px] shrink-0 cursor-pointer items-center justify-center rounded-(--ml-radius-sm) text-(--ml-icon-secondary) hover:bg-(--ml-bg-subtle)"
          >
            <Icon name="close" size={18} />
          </button>
        )}
      </div>
      <p className={cx("t-m-caption-strong m-0 flex items-center gap-(--ml-space-8)", s.fg)}>
        <span
          className={cx(
            "flex size-[20px] shrink-0 items-center justify-center rounded-(--ml-radius-xs)",
            s.box,
          )}
        >
          <Icon name={s.icon} size={14} />
        </span>
        {data.requested}
      </p>
      {data.shortfall && (
        <p className="t-m-caption m-0 text-(--ml-status-warning-fg)" data-testid="pin-preview-shortfall">
          {data.shortfall}
        </p>
      )}
      <p className="t-m-caption m-0 flex flex-wrap gap-x-(--ml-space-12) gap-y-(--ml-space-2) text-(--ml-text-secondary)">
        <span className="t-m-caption-strong text-(--ml-text-primary)">{data.price}</span>
        <span>{data.distance}</span>
        <span>{data.updated}</span>
        <span>{data.fulfilment}</span>
      </p>
      <div className="flex gap-(--ml-space-8)">
        <Link
          href={data.href}
          className={cx(
            buttonClasses({ variant: "secondary", size: "compact" }),
            "ml-press min-h-[44px] flex-1",
          )}
        >
          {t("pmap.viewPharmacy")}
        </Link>
        {data.canReserve && (
          <Link
            href={data.href}
            className={cx(
              buttonClasses({ variant: "primary", size: "compact" }),
              "ml-press min-h-[44px] flex-1",
            )}
          >
            {t("pmap.reserve")}
          </Link>
        )}
      </div>
    </section>
  );
}

/**
 * Mobile map bottom sheet with peek / half / full snap points. Drag the handle (pointer events,
 * a quick flick moves one step) or press it (Enter / Space cycles). The current height is
 * reported through `onHeight` so the map keeps the selected pin, controls and credit clear.
 */
export function MapSheet({
  containerH,
  snap,
  onSnap,
  onHeight,
  title,
  children,
}: {
  containerH: number;
  snap: SheetSnap;
  onSnap: (s: SheetSnap) => void;
  onHeight?: (px: number) => void;
  title: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const contentId = useId();
  const heights = sheetHeights(containerH);
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{
    y: number;
    h: number;
    t: number;
    lastY: number;
    lastT: number;
    moved: boolean;
  } | null>(null);
  const height = drag ?? heights[snap];
  const settled = heights[snap];
  const suppressClick = useRef(false);
  useEffect(() => {
    onHeight?.(settled);
  }, [settled, onHeight]);

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    start.current = {
      y: e.clientY,
      h: heights[snap],
      t: e.timeStamp,
      lastY: e.clientY,
      lastT: e.timeStamp,
      moved: false,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const s = start.current;
    if (!s) return;
    const dy = s.y - e.clientY;
    if (!s.moved && Math.abs(dy) < 4) return;
    s.moved = true;
    s.lastY = e.clientY;
    s.lastT = e.timeStamp;
    setDrag(Math.min(heights.full, Math.max(heights.peek, s.h + dy)));
  };
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    const s = start.current;
    start.current = null;
    if (!s?.moved) return;
    const dt = Math.max(1, e.timeStamp - s.t);
    const velocity = (s.y - e.clientY) / dt;
    const h = Math.min(heights.full, Math.max(heights.peek, s.h + (s.y - e.clientY)));
    setDrag(null);
    suppressClick.current = true;
    onSnap(snapFor(h, heights, velocity));
  };

  return (
    <section
      aria-label={t("pmap.sheetLabel")}
      data-testid="map-sheet"
      data-snap={snap}
      className="shadow-ml-3 absolute inset-x-0 bottom-0 z-[1200] flex flex-col rounded-t-[16px] bg-(--ml-bg-base) pb-[env(safe-area-inset-bottom)]"
      style={{
        height: `calc(${Math.round(height)}px + env(safe-area-inset-bottom))`,
        transition:
          drag === null ? "height var(--ml-dur-sheet, 0ms) var(--ml-ease-out, ease-out)" : undefined,
      }}
    >
      <button
        type="button"
        data-testid="map-sheet-handle"
        aria-expanded={snap !== "peek"}
        aria-controls={contentId}
        aria-label={t("pmap.sheetHandle", { state: t(`pmap.sheet.${snap}`) })}
        onClick={(e) => {
          // A drag ends with a click on the handle; only plain presses / keys cycle.
          if (suppressClick.current && e.detail > 0) {
            suppressClick.current = false;
            return;
          }
          suppressClick.current = false;
          onSnap(nextSnap(snap));
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          start.current = null;
          setDrag(null);
        }}
        className="flex h-[28px] w-full shrink-0 cursor-grab touch-none items-center justify-center rounded-t-[16px] outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--ml-border-focus)] active:cursor-grabbing"
      >
        <span aria-hidden className="h-[4px] w-[40px] rounded-(--ml-radius-full) bg-(--ml-border-strong)" />
      </button>
      <div className="shrink-0 px-(--ml-space-16) pb-(--ml-space-8)">{title}</div>
      <div
        id={contentId}
        inert={snap === "peek" && drag === null}
        className={cx(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain px-(--ml-space-16) pb-(--ml-space-16)",
          snap === "peek" && drag === null && "invisible",
        )}
      >
        {children}
      </div>
    </section>
  );
}

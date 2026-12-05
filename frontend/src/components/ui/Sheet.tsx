"use client";

import { useId, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/lib/cx";
import { DURATION, usePresence } from "@/lib/motion";
import { IconButton } from "./IconButton";
import { useModal } from "./useModal";

/**
 * Figma 17:1417 "Sheet Header" — grabber + title + close. Top corners 16, Elevation/3.
 * `showGrabber` is hidden on desktop drawers.
 */
export type SheetHeaderProps = {
  title: ReactNode;
  titleId?: string;
  onClose?: () => void;
  closeLabel?: string;
  showGrabber?: boolean;
  className?: string;
};

export function SheetHeader({
  title,
  titleId,
  onClose,
  closeLabel = "Close",
  showGrabber = true,
  className,
}: SheetHeaderProps) {
  return (
    <div
      className={cx(
        "flex w-full flex-col items-center gap-(--ml-space-8) rounded-t-(--ml-radius-xl) bg-(--ml-bg-base) px-(--ml-space-20) pt-(--ml-space-8) pb-(--ml-space-12)",
        className,
      )}
    >
      {showGrabber && (
        <span aria-hidden className="h-[4px] w-[40px] rounded-(--ml-radius-xs) bg-(--ml-border-strong)" />
      )}
      <div className="flex w-full items-center justify-between gap-(--ml-space-12)">
        <h2 id={titleId} className="t-m-h3 m-0 text-(--ml-text-primary)">
          {title}
        </h2>
        {onClose && (
          <IconButton icon="close" label={closeLabel} variant="ghost" size="compact" onClick={onClose} />
        )}
      </div>
    </div>
  );
}

/**
 * Sheet / Drawer — modal panel. `side="responsive"` (default) is a bottom sheet below 1024px and
 * a 400px right drawer from 1024px. `left` is used for navigation drawers.
 * Same modal behaviour as Dialog (focus trap, Escape, focus restore, aria-modal, scroll lock).
 */
export type SheetSide = "responsive" | "bottom" | "right" | "left";

export type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** Visually hide the header (title stays as the accessible name). */
  hideHeader?: boolean;
  side?: SheetSide;
  initialFocusRef?: RefObject<HTMLElement | null>;
  className?: string;
  children: ReactNode;
};

const PANEL: Record<SheetSide, string> = {
  responsive:
    "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-(--ml-radius-xl) shadow-ml-3 lg:inset-x-auto lg:top-0 lg:right-0 lg:max-h-none lg:w-[400px] lg:rounded-none lg:shadow-ml-2",
  bottom: "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-(--ml-radius-xl) shadow-ml-3",
  right: "top-0 right-0 bottom-0 w-[400px] max-w-full shadow-ml-2",
  left: "top-0 bottom-0 left-0 max-w-full shadow-ml-2",
};

export function Sheet({
  open,
  onClose,
  title,
  hideHeader,
  side = "responsive",
  initialFocusRef,
  className,
  children,
}: SheetProps) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useModal(open, onClose, ref, initialFocusRef);
  // Stays mounted (inert, non-interactive) while the exit animation plays; focus has already
  // returned to the opener and the scroll lock is released when `open` turns false.
  const presence = usePresence(open, DURATION.sheetExit);
  if (!presence.present || typeof document === "undefined") return null;
  const closing = presence.state === "closed";
  const grabber = side === "bottom" || side === "responsive";
  return createPortal(
    <div
      className={cx("fixed inset-0 z-50", closing && "pointer-events-none")}
      data-state={presence.state}
      inert={closing}
      aria-hidden={closing || undefined}
    >
      <div
        className="absolute inset-0 bg-(--ml-bg-inverse)/40"
        aria-hidden
        data-motion="scrim"
        data-state={presence.state}
        onClick={closing ? undefined : onClose}
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        data-motion={`sheet-${side}`}
        data-state={presence.state}
        className={cx("absolute flex flex-col bg-(--ml-bg-base) outline-none", PANEL[side], className)}
      >
        {hideHeader ? (
          <h2 id={`${id}-title`} className="sr-only">
            {title}
          </h2>
        ) : (
          <SheetHeader
            title={title}
            titleId={`${id}-title`}
            onClose={onClose}
            showGrabber={grabber}
            className={cx(
              side === "responsive" && "lg:rounded-none lg:pt-(--ml-space-16) lg:[&>span]:hidden",
            )}
          />
        )}
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

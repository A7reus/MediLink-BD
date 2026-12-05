"use client";

import { cloneElement, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { cx } from "@/lib/cx";

/** Figma 17:1329 "Tooltip" bubble — inverse surface, 240px, 7px arrow below. */
export function TooltipBubble({
  children,
  id,
  className,
}: {
  children: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <span role="tooltip" id={id} className={cx("flex flex-col items-center", className)}>
      <span className="t-m-caption w-[240px] rounded-(--ml-radius-sm) bg-(--ml-bg-inverse) px-[10px] py-[6px] text-(--ml-text-on-brand)">
        {children}
      </span>
      <span aria-hidden className="flex h-[7px] w-[14px] justify-center overflow-hidden">
        <span className="size-[10px] -translate-y-[5px] rotate-45 bg-(--ml-bg-inverse)" />
      </span>
    </span>
  );
}

/**
 * Tooltip on hover / focus (desktop) and long-press (touch). The trigger gets
 * `aria-describedby`; Escape dismisses.
 */
export function Tooltip({
  content,
  children,
  className,
}: {
  content: ReactNode;
  children: ReactElement<Record<string, unknown>>;
  className?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const pressTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const trigger = cloneElement(children, { "aria-describedby": open ? id : undefined });
  return (
    <span
      className={cx("relative inline-flex", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
      onTouchStart={() => {
        pressTimer.current = setTimeout(() => setOpen(true), 450);
      }}
      onTouchEnd={() => clearTimeout(pressTimer.current)}
    >
      {trigger}
      {open && (
        <TooltipBubble
          id={id}
          className="absolute bottom-full left-1/2 z-30 mb-(--ml-space-4) -translate-x-1/2"
        >
          {content}
        </TooltipBubble>
      )}
    </span>
  );
}

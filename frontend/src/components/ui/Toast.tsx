"use client";

import { Children, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";
import { DURATION, usePresence } from "@/lib/motion";

/** Figma 17:1288 "Toast" — dark surface, icon + text + one action. Tone Success | Info | Critical. */
export type ToastTone = "success" | "info" | "critical";

const TONE: Record<ToastTone, { icon: IconName; color: string }> = {
  success: { icon: "check", color: "text-(--ml-teal-200)" },
  info: { icon: "info", color: "text-(--ml-status-info-border)" },
  critical: { icon: "alert", color: "text-(--ml-status-critical-border)" },
};

export type ToastProps = {
  tone?: ToastTone;
  children: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
};

export function Toast({ tone = "success", children, actionLabel, onAction, className }: ToastProps) {
  const t = TONE[tone];
  return (
    <div
      role={tone === "critical" ? "alert" : "status"}
      data-motion="toast"
      className={cx(
        "shadow-ml-2 flex w-[358px] max-w-full items-center gap-(--ml-space-12) rounded-(--ml-radius-md) bg-(--ml-bg-inverse) px-[14px] py-(--ml-space-12)",
        className,
      )}
    >
      <Icon name={t.icon} size={18} className={t.color} />
      <p className="t-m-label m-0 min-w-0 flex-1 text-(--ml-text-on-brand)">{children}</p>
      {actionLabel && (
        <button
          type="button"
          onClick={onAction}
          className="t-m-label-strong shrink-0 cursor-pointer whitespace-nowrap text-(--ml-teal-200) hover:underline"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/**
 * Fixed live region where toasts stack (bottom centre on mobile, bottom right on desktop).
 * A toast enters with a short rise; when the region's children become empty the last toast
 * plays its exit (inert, hidden from assistive tech) before it is removed.
 */
export function ToastRegion({ children, className }: { children: ReactNode; className?: string }) {
  const hasToast = Children.toArray(children).length > 0;
  const presence = usePresence(hasToast ? children : null, DURATION.toastExit);
  const closing = presence.state === "closed" && presence.present;
  return (
    <div
      aria-live="polite"
      className={cx(
        "pointer-events-none fixed inset-x-0 bottom-[calc(88px+var(--ml-safe-area-bottom))] z-40 flex flex-col items-center gap-(--ml-space-8) px-(--ml-space-16) sm:bottom-(--ml-space-24) lg:right-(--ml-space-24) lg:left-auto lg:items-end [&>*]:pointer-events-auto",
        className,
      )}
    >
      {closing ? (
        <div data-state="closed" inert aria-hidden className="contents">
          {presence.value}
        </div>
      ) : (
        children
      )}
    </div>
  );
}

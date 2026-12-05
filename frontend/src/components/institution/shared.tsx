"use client";

import { useEffect, useState, type ReactNode, type SelectHTMLAttributes } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { bloodGroupName } from "@/components/ui/BloodGroup";
import { Toast, ToastRegion } from "@/components/ui/Toast";
import { progress, type StockFlag } from "@/domain/blood/blood";
import type { BloodRequest, DemoState } from "@/domain/types";
import { formatNumber, translate, type Locale, type MessageKey, type TFunction } from "@/i18n";
import { cx } from "@/lib/cx";
import { AnimatedNumber, useFlashOnChange } from "@/components/ui/motion";
import { useHydrated } from "@/store/demo-store";

/**
 * Operational count that changes in place: tabular digits (no width jump), a short roll and a
 * subtle highlight when the value changes after hydration (another tab, an action elsewhere).
 */
export function LiveCount({
  value,
  locale,
  className,
}: {
  value: number;
  locale: Locale;
  className?: string;
}) {
  const hydrated = useHydrated();
  const flash = useFlashOnChange(value, { enabled: hydrated });
  return (
    <span {...flash} data-live-count={value} className={cx("inline-block tabular-nums", className)}>
      <AnimatedNumber value={value} enabled={hydrated} format={(n) => formatNumber(n, locale)} />
    </span>
  );
}

/** Figma uses the true minus sign in group labels ("O−"). */
export const displayGroup = (g: string) => g.replace("-", "−");

/** Dark group tile (Figma "Blood group mini", 28px ink square). */
export function GroupTile({
  group,
  size = 28,
  className,
}: {
  group: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      role="img"
      aria-label={bloodGroupName(group)}
      style={{ width: size, height: size }}
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-(--ml-radius-xs) bg-(--ml-bg-inverse) text-(--ml-text-on-brand)",
        size > 32 ? "t-s-section" : "t-s-label",
        className,
      )}
    >
      {displayGroup(group)}
    </span>
  );
}

export const REJECT_REASONS = ["duplicate", "notUnderCare", "groupMismatch", "needUnconfirmed"] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];

/** Short label for a stored rejection reason ("Duplicate request" → "duplicate"). */
export function rejectShort(reason: string | undefined, t: TFunction): string | null {
  if (!reason) return null;
  const hit = REJECT_REASONS.find((k) => translate("en", `inst.reason.${k}`) === reason);
  return hit ? t(`inst.reasonShort.${hit}`) : reason;
}

export function requestStatus(
  state: DemoState,
  r: BloodRequest,
  t: TFunction,
  opts: { short?: boolean } = {},
): { tone: BadgeTone; label: string } {
  switch (r.status) {
    case "pending_verification":
      return { tone: "info", label: t("inst.status.pending") };
    case "fulfilled":
      return { tone: "success", label: t("inst.status.fulfilled") };
    case "cancelled":
      return { tone: "neutral", label: t("inst.status.cancelled") };
    case "expired":
      return { tone: "neutral", label: t("inst.status.expired") };
    case "rejected": {
      const why = rejectShort(r.reason, t);
      return {
        tone: "neutral",
        label: why ? t("inst.status.rejectedWhy", { reason: why }) : t("inst.status.rejected"),
      };
    }
    case "searching": {
      const p = progress(state, r.id);
      if (p.confirmed > 0)
        return { tone: "warning", label: t("inst.status.partial", { n: p.confirmed, total: r.units }) };
      if (p.scheduled > 0) return { tone: "neutral", label: t("inst.status.scheduled", { n: p.scheduled }) };
      if (p.committed > 0) return { tone: "neutral", label: t("inst.status.accepted", { n: p.committed }) };
      return {
        tone: "neutral",
        label: opts.short
          ? t("inst.status.searching")
          : t("inst.status.searchingNotified", { n: r.notified }),
      };
    }
  }
}

export function StatusBadge({
  tone,
  children,
  className,
}: {
  tone: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Badge tone={tone} showIcon={false} className={cx("t-s-caption", className)}>
      {children}
    </Badge>
  );
}

const FLAG_TONE: Record<StockFlag, BadgeTone | null> = {
  ok: null,
  low: "warning",
  expiring: "warning",
  shortage: "critical",
  none: "critical",
};

export function FlagBadge({ flag, t, short }: { flag: StockFlag; t: TFunction; short?: boolean }) {
  // Dashboard summary pills (short) are all amber in Figma 32:5656, incl. "None".
  const tone = short && FLAG_TONE[flag] ? "warning" : FLAG_TONE[flag];
  const key: MessageKey =
    flag === "none" && short
      ? "inst.flag.noneShort"
      : flag === "shortage" && short
        ? "inst.flag.low"
        : `inst.flag.${flag}`;
  if (!tone) return <span className="t-s-table text-(--ml-text-secondary)">{t(key)}</span>;
  return <StatusBadge tone={tone}>{t(key)}</StatusBadge>;
}

/** Bordered compact filter control: "⏷ Group: all" with a native select inside. */
export function FilterSelect({
  label,
  icon = "filter",
  className,
  children,
  ...select
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; icon?: IconName; children: ReactNode }) {
  return (
    <label
      className={cx(
        "t-s-table relative inline-flex h-[44px] shrink-0 cursor-pointer items-center gap-[4px] rounded-(--ml-radius-sm) border border-(--ml-border-strong) bg-(--ml-bg-base) pl-[10px] text-(--ml-text-primary) focus-within:outline-2 focus-within:outline-(--ml-border-focus) hover:bg-(--ml-bg-subtle) sm:h-[36px]",
        className,
      )}
    >
      <Icon name={icon} size={16} className="mr-[2px] text-(--ml-icon-secondary)" />
      <span>{label}:</span>
      <select
        {...select}
        className="t-s-table [field-sizing:content] h-full cursor-pointer appearance-none bg-transparent py-0 pr-[10px] pl-0 text-(--ml-text-primary) outline-none"
      >
        {children}
      </select>
    </label>
  );
}

/** Transient confirmation toast (polite live region). */
export function useToast() {
  const [toast, setToast] = useState<{
    text: string;
    tone: "success" | "info" | "critical";
    n: number;
  } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(id);
  }, [toast]);
  const show = (text: string, tone: "success" | "info" | "critical" = "success") =>
    setToast((p) => ({ text, tone, n: (p?.n ?? 0) + 1 }));
  const node = (
    <ToastRegion>
      {toast && (
        <Toast key={toast.n} tone={toast.tone}>
          {toast.text}
        </Toast>
      )}
    </ToastRegion>
  );
  return { show, node };
}

/** Section card used across I01–I03 (white, staff border, radius md). */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={cx(
        "flex flex-col rounded-(--ml-radius-md) border border-(--ml-border-staff) bg-(--ml-bg-base)",
        className,
      )}
    >
      {children}
    </section>
  );
}

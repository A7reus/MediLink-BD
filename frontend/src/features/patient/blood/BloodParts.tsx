"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { formatNumber, useLocale, useT } from "@/i18n";
import { cx } from "@/lib/cx";
import { groupLabel } from "./format";

/** 999 disclaimer (28:5690 top, 28:5740, 23:749 left panel). */
export function EmergencyNote({ className }: { className?: string }) {
  const t = useT();
  return (
    <div
      data-testid="blood-emergency"
      className={cx(
        "flex w-full items-start gap-(--ml-space-12) rounded-(--ml-radius-md) border border-(--ml-status-critical-border) bg-(--ml-status-critical-bg) px-(--ml-space-16) py-[14px]",
        className,
      )}
    >
      <Icon name="alert" size={22} className="mt-[1px] text-(--ml-status-critical-fg)" />
      <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-4)">
        <p className="t-m-body m-0 text-(--ml-text-primary)">{t("blood.emergencyTitle")}</p>
        <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("blood.emergencyBody")}</p>
      </div>
    </div>
  );
}

/** Ink blood-group tile (48 / 56 px) used in summaries and the U08 header card. */
export function GroupTile({
  group,
  size = 48,
  className,
}: {
  group: string;
  size?: number;
  className?: string;
}) {
  const t = useT();
  return (
    <span
      role="img"
      aria-label={t("blood.groupTile", { group })}
      style={{ width: size, height: size }}
      className={cx(
        "flex shrink-0 items-center justify-center rounded-(--ml-radius-md) bg-(--ml-bg-inverse) text-(--ml-text-on-brand)",
        size >= 48 ? "t-m-h2" : "t-m-label-strong",
        className,
      )}
    >
      <span aria-hidden>{groupLabel(group)}</span>
    </span>
  );
}

/** Label / value rows with hairline separators (28:5740, 28:6007 summary). */
export function SummaryRows({
  rows,
  labelWidth = "w-[132px]",
}: {
  rows: Array<{ label: string; value: ReactNode }>;
  labelWidth?: string;
}) {
  return (
    <dl className="m-0 flex w-full flex-col">
      {rows.map((r) => (
        <div
          key={r.label}
          className="flex items-start gap-(--ml-space-12) border-b border-(--ml-border-default) py-[10px]"
        >
          <dt className={cx("t-m-label shrink-0 text-(--ml-text-secondary)", labelWidth)}>{r.label}</dt>
          <dd className="t-m-label-strong m-0 min-w-0 flex-1 text-(--ml-text-primary)">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Muted stat tile ("~6 · donors notified (approx.)"). */
export function StatTile({ value, label, testId }: { value: ReactNode; label: string; testId?: string }) {
  return (
    <div
      data-testid={testId}
      className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2) rounded-(--ml-radius-md) bg-(--ml-bg-muted) px-(--ml-space-12) py-(--ml-space-12)"
    >
      <span className="t-m-h3 text-(--ml-text-primary)">{value}</span>
      <span className="t-m-caption text-(--ml-text-secondary)">{label}</span>
    </div>
  );
}

/** Masked volunteer card (Figma 17:1155) — never names, contacts or exact location. */
export function MaskedDonorCard({
  code,
  meta,
  badge,
  tone,
  badgeIcon,
}: {
  code: string;
  meta: string;
  badge: string;
  tone: BadgeTone;
  badgeIcon?: "check" | "info" | "shield";
}) {
  const t = useT();
  return (
    <article
      data-testid={`donor-${code}`}
      className="flex w-full items-start gap-(--ml-space-12) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-[14px]"
    >
      <Avatar type="masked" initials={code} label={t("blood.donor.avatar", { code })} />
      <div className="flex min-w-0 flex-1 flex-col items-start">
        <h3 className="t-m-body m-0 text-(--ml-text-primary)">{t("blood.donor.title", { code })}</h3>
        <p className="t-m-caption m-0 text-(--ml-text-secondary)">{meta}</p>
        <Badge tone={tone} icon={badgeIcon}>
          {badge}
        </Badge>
      </div>
    </article>
  );
}

/** Units progress (Figma 17:1183) with localised copy. Only facility confirmation advances it. */
export function UnitsBar({
  done,
  total,
  committed = 0,
  className,
}: {
  done: number;
  total: number;
  /** Accepted commitments not yet collected: drawn as outlined segments, never as confirmed. */
  committed?: number;
  className?: string;
}) {
  const t = useT();
  const locale = useLocale();
  const complete = done >= total;
  const caption = complete
    ? t("blood.progress.done")
    : done === 0
      ? t("blood.progress.none")
      : t("blood.progress.some", { done, n: total - done });
  return (
    <div className={cx("flex w-full flex-col gap-(--ml-space-8)", className)}>
      <div className="flex justify-between whitespace-nowrap text-(--ml-text-primary)">
        <span className="t-m-label">{t("blood.progress.label")}</span>
        <span
          className={cx("t-m-label-strong", complete && "text-(--ml-status-success-fg)")}
          data-testid="units-progress-value"
        >
          {formatNumber(done, locale)} / {formatNumber(total, locale)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={t("blood.progress.label")}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={t("blood.progress.valueText", { done, total })}
        className="flex w-full gap-(--ml-space-4)"
      >
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            data-unit={i < done ? "confirmed" : i < done + committed ? "committed" : "open"}
            className={cx(
              "h-[8px] min-w-px flex-1 rounded-[2px] transition-colors duration-(--ml-dur-data,240ms) motion-reduce:transition-none",
              i < done
                ? "bg-(--ml-status-success-fg)"
                : i < done + committed
                  ? "border border-dashed border-(--ml-border-brand) bg-(--ml-bg-brand)/15"
                  : "bg-(--ml-border-default)",
            )}
          />
        ))}
      </div>
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">{caption}</p>
    </div>
  );
}

/** "Contact facility (demo)" — calling is disabled in the demo. */
export function ContactDemoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("blood.contactDemoTitle")}
      tone="info"
      actions={
        <Button size="compact" onClick={onClose}>
          {t("blood.close")}
        </Button>
      }
    >
      {t("blood.contactDemoBody")}
    </Dialog>
  );
}

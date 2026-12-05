"use client";

import { useId, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";
import { Avatar } from "./Avatar";
import { Badge, type BadgeTone } from "./Badge";
import { bloodGroupName } from "./BloodGroup";
import { Button } from "./Button";

/**
 * Figma 17:1093 "Blood Request Card" — verified request as shown to opted-in donors.
 * State Incoming (Decline / Accept, no penalty) | Accepted (2px brand outline + note).
 */
export type BloodRequestCardProps = {
  state: "incoming" | "accepted";
  group: string;
  /** e.g. "Red cells · 2 units" */
  title: ReactNode;
  /** e.g. "Savar Health Centre (demo) · ~3 km" */
  facility: ReactNode;
  /** e.g. "Needed by today, 6:00 pm" */
  deadline: ReactNode;
  verifiedLabel?: string;
  urgent?: boolean;
  urgentLabel?: string;
  acceptedNote?: ReactNode;
  onAccept?: () => void;
  onDecline?: () => void;
  accepting?: boolean;
  declining?: boolean;
  acceptLabel?: string;
  declineLabel?: string;
  /** Accessible name for the group tile (defaults to "Blood group …"). */
  groupLabel?: string;
  /** Optional in-place disclosure (request id, facility, distance…), toggled by `detailsLabel`. */
  details?: ReactNode;
  detailsLabel?: string;
  /** Accessible name of the disclosure button (defaults to `detailsLabel`). */
  detailsAriaLabel?: string;
  className?: string;
};

export function BloodRequestCard({
  state,
  group,
  title,
  facility,
  deadline,
  verifiedLabel = "Verified by facility",
  urgent = true,
  urgentLabel = "Urgent",
  acceptedNote = "Accepted · facility will schedule screening. You can withdraw anytime.",
  onAccept,
  onDecline,
  accepting,
  declining,
  acceptLabel = "Accept",
  declineLabel = "Decline",
  groupLabel,
  details,
  detailsLabel = "Details",
  detailsAriaLabel,
  className,
}: BloodRequestCardProps) {
  const accepted = state === "accepted";
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  return (
    <article
      className={cx(
        "flex w-full flex-col items-start gap-[14px] rounded-(--ml-radius-lg) bg-(--ml-bg-base)",
        accepted
          ? "border-2 border-(--ml-border-brand) p-[15px]"
          : "border border-(--ml-border-default) p-(--ml-space-16)",
        className,
      )}
    >
      <div className="flex w-full items-start gap-(--ml-space-12)">
        <span
          role="img"
          aria-label={groupLabel ?? `Blood group ${bloodGroupName(group)}`}
          className="t-m-h2 flex size-[56px] shrink-0 items-center justify-center rounded-(--ml-radius-md) bg-(--ml-bg-inverse) text-(--ml-text-on-brand)"
        >
          <span aria-hidden>{group}</span>
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
          <h3 className="t-m-h3 m-0 text-(--ml-text-primary)">{title}</h3>
          <p className="t-m-caption m-0 text-(--ml-text-secondary)">{facility}</p>
          <p className="t-m-caption-strong m-0 flex items-center gap-[6px] text-(--ml-status-critical-fg)">
            <Icon name="clock" size={14} />
            {deadline}
          </p>
        </div>
      </div>
      <div className="flex w-full flex-wrap items-center gap-(--ml-space-8)">
        <Badge tone="brand">{verifiedLabel}</Badge>
        {urgent && <Badge tone="critical">{urgentLabel}</Badge>}
        {details && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailsId}
            aria-label={detailsAriaLabel}
            onClick={() => setOpen((o) => !o)}
            className="ml-press t-m-label-strong ml-auto flex min-h-[44px] cursor-pointer items-center gap-(--ml-space-4) rounded-(--ml-radius-sm) px-(--ml-space-8) text-(--ml-text-brand-strong) hover:bg-(--ml-bg-subtle)"
          >
            {detailsLabel}
            <Icon
              name="chevron-down"
              size={16}
              className={cx(
                "transition-transform duration-(--ml-dur-select) ease-(--ml-ease-out)",
                open && "rotate-180",
              )}
            />
          </button>
        )}
      </div>
      {details && open && (
        <div id={detailsId} data-motion="card" className="w-full">
          {details}
        </div>
      )}
      {accepted ? (
        <p
          role="status"
          className="t-m-caption m-0 flex w-full items-center gap-(--ml-space-8) rounded-(--ml-radius-md) bg-(--ml-bg-brand-faint) px-(--ml-space-12) py-[10px] text-(--ml-text-brand-strong)"
        >
          <Icon name="calendar" size={18} className="text-(--ml-icon-brand)" />
          <span className="min-w-0 flex-1">{acceptedNote}</span>
        </p>
      ) : (
        <div className="flex w-full items-start gap-(--ml-space-8)">
          <Button
            variant="secondary"
            className="min-w-0 flex-1"
            onClick={onDecline}
            loading={declining}
            disabled={accepting}
          >
            {declineLabel}
          </Button>
          <Button
            icon="check"
            className="min-w-0 flex-1"
            onClick={onAccept}
            loading={accepting}
            disabled={declining}
          >
            {acceptLabel}
          </Button>
        </div>
      )}
    </article>
  );
}

/**
 * Figma 17:1155 "Donor Response Card" — masked volunteer response. Never shows names, exact
 * location or contact. Acceptance ≠ confirmed unit.
 */
export type DonorResponseStatus = "accepted" | "scheduled" | "screening" | "confirmed" | "withdrawn";

const STATUS: Record<DonorResponseStatus, { tone: BadgeTone; label: string }> = {
  accepted: { tone: "brand", label: "Accepted · not yet screened" },
  scheduled: { tone: "info", label: "Scheduled · 4:30 pm at facility" },
  screening: { tone: "warning", label: "Screening pending" },
  confirmed: { tone: "success", label: "Donation confirmed by facility" },
  withdrawn: { tone: "neutral", label: "Withdrew · no penalty" },
};

export function DonorResponseCard({
  status,
  donorCode,
  group,
  zone,
  statusLabel,
  className,
}: {
  status: DonorResponseStatus;
  /** Masked code, e.g. "D01". */
  donorCode: string;
  group: string;
  /** e.g. "approx. 2–4 km zone" */
  zone: string;
  /** Override the default status text (e.g. the scheduled time). */
  statusLabel?: string;
  className?: string;
}) {
  const s = STATUS[status];
  return (
    <article
      className={cx(
        "flex w-full items-start gap-(--ml-space-12) rounded-[10px] border border-(--ml-border-default) bg-(--ml-bg-base) px-[14px] py-(--ml-space-12)",
        className,
      )}
    >
      <Avatar type="masked" initials={donorCode} label={`Masked volunteer ${donorCode}`} />
      <div className="flex min-w-0 flex-1 flex-col items-start">
        <h3 className="t-m-body-strong m-0 text-(--ml-text-primary)">Volunteer #{donorCode} (masked)</h3>
        <p className="t-m-caption m-0 text-(--ml-text-secondary)">
          {group} · {zone}
        </p>
        <Badge tone={s.tone}>{statusLabel ?? s.label}</Badge>
      </div>
    </article>
  );
}

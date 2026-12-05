import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/** Figma 16:1349 "Timeline Step" — order / request status step with square markers. */
export type TimelineStatus = "done" | "current" | "upcoming" | "failed";

const MARKER: Record<
  TimelineStatus,
  { box: string; icon?: IconName; iconColor?: string; title: string; sr: string }
> = {
  done: {
    box: "bg-(--ml-bg-brand)",
    icon: "check",
    iconColor: "text-(--ml-icon-on-brand)",
    title: "text-(--ml-text-primary)",
    sr: "Done",
  },
  current: {
    box: "bg-(--ml-bg-base) border-2 border-(--ml-border-brand)",
    icon: "clock",
    iconColor: "text-(--ml-icon-brand)",
    title: "text-(--ml-text-primary)",
    sr: "In progress",
  },
  upcoming: {
    box: "bg-(--ml-bg-base) border-2 border-(--ml-border-strong)",
    title: "text-(--ml-text-tertiary)",
    sr: "Upcoming",
  },
  failed: {
    box: "bg-(--ml-status-critical-fg)",
    icon: "close",
    iconColor: "text-(--ml-icon-on-brand)",
    title: "text-(--ml-status-critical-fg)",
    sr: "Failed",
  },
};

export type TimelineStepProps = {
  status: TimelineStatus;
  title: ReactNode;
  time?: ReactNode;
  showConnector?: boolean;
  className?: string;
};

export function TimelineStep({ status, title, time, showConnector = true, className }: TimelineStepProps) {
  const m = MARKER[status];
  return (
    <li
      aria-current={status === "current" ? "step" : undefined}
      className={cx("flex items-start gap-(--ml-space-12)", className)}
    >
      <span className="flex w-[20px] shrink-0 flex-col items-center self-stretch">
        <span className={cx("flex size-[20px] items-center justify-center rounded-(--ml-radius-xs)", m.box)}>
          {m.icon && <Icon name={m.icon} size={14} className={m.iconColor} />}
        </span>
        {showConnector && (
          <span
            aria-hidden
            className={cx(
              "min-h-[32px] w-[2px] flex-1",
              status === "done" ? "bg-(--ml-bg-brand)" : "bg-(--ml-border-default)",
            )}
          />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col pb-(--ml-space-8)">
        <span className={cx("t-m-body-strong", m.title)}>
          <span className="sr-only">{m.sr}: </span>
          {title}
        </span>
        {time && <span className="t-m-caption text-(--ml-text-secondary)">{time}</span>}
      </span>
    </li>
  );
}

/** Ordered list of TimelineSteps; the last step has no connector. */
export function Timeline({
  steps,
  label,
  className,
}: {
  steps: Array<{ status: TimelineStatus; title: ReactNode; time?: ReactNode }>;
  label?: string;
  className?: string;
}) {
  return (
    <ol aria-label={label} className={cx("m-0 flex list-none flex-col p-0", className)}>
      {steps.map((s, i) => (
        <TimelineStep key={i} {...s} showConnector={i < steps.length - 1} />
      ))}
    </ol>
  );
}

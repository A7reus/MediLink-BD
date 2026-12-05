"use client";

import { useId, type ReactNode } from "react";
import { cx } from "@/lib/cx";

/**
 * Figma 14:645 "Toggle" — switch with the label always visible (label left, 44×26 track right).
 * `role="switch"` + `aria-checked`; Space/Enter toggle (native button).
 */
export type ToggleProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  /** Optional state text, e.g. "Available · visible to verified requests". */
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
};

export function Toggle({ checked, onChange, label, description, disabled, className }: ToggleProps) {
  const id = useId();
  const descId = `${id}-desc`;
  return (
    <div className={cx("flex items-center gap-(--ml-space-12) py-[9px]", className)}>
      <span className="flex min-w-0 flex-1 flex-col">
        <label
          htmlFor={id}
          className={cx(
            "t-m-body",
            disabled
              ? "cursor-not-allowed text-(--ml-text-disabled)"
              : "cursor-pointer text-(--ml-text-primary)",
          )}
        >
          {label}
        </label>
        {description && (
          <span id={descId} className="t-m-caption text-(--ml-text-secondary)">
            {description}
          </span>
        )}
      </span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? descId : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative h-[26px] w-[44px] shrink-0 cursor-pointer rounded-(--ml-radius-full) transition-colors disabled:cursor-not-allowed",
          checked
            ? disabled
              ? "bg-(--ml-teal-200)"
              : "bg-(--ml-bg-brand)"
            : disabled
              ? "bg-(--ml-bg-muted)"
              : "bg-(--ml-border-strong)",
        )}
      >
        <span
          aria-hidden
          className={cx(
            "absolute top-[3px] left-[3px] size-[20px] rounded-(--ml-radius-full) bg-(--ml-white) transition-transform",
            checked && "translate-x-[18px]",
          )}
        />
      </button>
    </div>
  );
}

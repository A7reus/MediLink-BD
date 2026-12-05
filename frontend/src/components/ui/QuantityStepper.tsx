"use client";

import { useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/**
 * Figma 14:586 "Quantity Stepper" — quantity + explicit sale unit. State Invalid = 0, negative
 * or non-integer input. The value never leaves [min, max]; typed text that is not a positive
 * integer shows the Invalid state and is not committed.
 */
export type QuantityStepperProps = {
  value: number;
  onChange: (value: number) => void;
  /** Sale unit shown under the value, e.g. "tablets", "strips". */
  unit: string;
  min?: number;
  max?: number;
  /** Accessible name, e.g. "Quantity of Napa 500". */
  label?: string;
  disabled?: boolean;
  className?: string;
};

export function clampQuantity(n: number, min = 1, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

export function QuantityStepper({
  value,
  onChange,
  unit,
  min = 1,
  max = 999,
  label = "Quantity",
  disabled,
  className,
}: QuantityStepperProps) {
  const lo = Math.max(1, min);
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(value);
  const invalid = draft !== null && !(/^\d+$/.test(draft) && Number(draft) >= lo && Number(draft) <= max);

  const commit = (n: number) => {
    setDraft(null);
    const next = clampQuantity(n, lo, max);
    if (next !== value) onChange(next);
  };

  const stepBtn =
    "flex size-[48px] shrink-0 cursor-pointer items-center justify-center border-(--ml-border-default) text-(--ml-icon-primary) hover:bg-(--ml-bg-subtle) disabled:cursor-not-allowed disabled:text-(--ml-icon-disabled) disabled:hover:bg-transparent";

  return (
    <div
      role="group"
      aria-label={label}
      className={cx(
        "inline-flex h-[48px] items-center overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-strong) bg-(--ml-bg-base)",
        invalid && "outline-2 -outline-offset-2 outline-(--ml-status-critical-fg)",
        className,
      )}
    >
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={disabled || value <= lo}
        onClick={() => commit(value - 1)}
        className={cx(stepBtn, "border-r")}
      >
        <Icon name="minus" size={20} />
      </button>
      <label className="flex w-[96px] flex-col items-center whitespace-nowrap">
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          role="spinbutton"
          aria-label={`${label} (${unit})`}
          aria-valuenow={value}
          aria-valuemin={lo}
          aria-valuemax={max}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          value={shown}
          onChange={(e) => {
            const raw = e.target.value.trim();
            setDraft(raw);
            if (/^\d+$/.test(raw) && Number(raw) >= lo && Number(raw) <= max) onChange(Number(raw));
          }}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") {
              e.preventDefault();
              commit(value + 1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              commit(value - 1);
            }
          }}
          className={cx(
            "t-m-h3 w-full bg-transparent text-center outline-none focus-visible:shadow-none",
            invalid ? "text-(--ml-status-critical-fg)" : "text-(--ml-text-primary)",
          )}
        />
        <span className="t-m-caption text-(--ml-text-secondary)">{unit}</span>
      </label>
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={disabled || value >= max}
        onClick={() => commit(value + 1)}
        className={cx(stepBtn, "border-l")}
      >
        <Icon name="plus" size={20} />
      </button>
    </div>
  );
}

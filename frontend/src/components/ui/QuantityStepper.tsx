"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { localizeDigits } from "@/i18n/core";
import type { Locale } from "@/domain/types";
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
  decreaseLabel?: string;
  increaseLabel?: string;
  /** Digits shown in the field (Bangla frames use Bangla digits; both are accepted as input). */
  locale?: Locale;
  /**
   * Reports whether the typed text is a valid quantity. When given, an invalid entry stays on
   * screen after blur (Figma 28:1386) so the screen can show its error and block continue.
   */
  onValidityChange?: (valid: boolean) => void;
  /** Initial text (e.g. "0" from a deep link) — shown as typed, validated like user input. */
  defaultDraft?: string;
  /** id of the element that describes the field (error / helper). */
  describedBy?: string;
  disabled?: boolean;
  className?: string;
};

const toLatin = (s: string) => s.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));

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
  decreaseLabel = "Decrease quantity",
  increaseLabel = "Increase quantity",
  locale = "en",
  onValidityChange,
  defaultDraft,
  describedBy,
  disabled,
  className,
}: QuantityStepperProps) {
  const lo = Math.max(1, min);
  const [draft, setDraft] = useState<string | null>(defaultDraft ?? null);
  const shown = draft ?? localizeDigits(value, locale);
  const latin = draft === null ? null : toLatin(draft);
  const invalid = latin !== null && !(/^\d+$/.test(latin) && Number(latin) >= lo && Number(latin) <= max);
  const report = useRef(onValidityChange);
  useEffect(() => {
    report.current = onValidityChange;
  });
  useEffect(() => {
    report.current?.(!invalid);
  }, [invalid]);

  const commit = (n: number) => {
    setDraft(null);
    const next = clampQuantity(n, lo, max);
    if (next !== value) onChange(next);
  };

  const stepBtn =
    "ml-press flex size-[48px] shrink-0 cursor-pointer items-center justify-center border-(--ml-border-default) text-(--ml-icon-primary) hover:bg-(--ml-bg-subtle) disabled:cursor-not-allowed disabled:text-(--ml-icon-disabled) disabled:hover:bg-transparent";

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
        aria-label={decreaseLabel}
        disabled={disabled || (!invalid && value <= lo)}
        onClick={() => commit(invalid ? lo : value - 1)}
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
          aria-describedby={describedBy}
          disabled={disabled}
          value={shown}
          onChange={(e) => {
            const raw = e.target.value.trim();
            setDraft(raw);
            const n = toLatin(raw);
            if (/^\d+$/.test(n) && Number(n) >= lo && Number(n) <= max) onChange(Number(n));
          }}
          onBlur={() => {
            if (!(invalid && onValidityChange)) setDraft(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") {
              e.preventDefault();
              commit(invalid ? lo : value + 1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              commit(invalid ? lo : value - 1);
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
        aria-label={increaseLabel}
        disabled={disabled || (!invalid && value >= max)}
        onClick={() => commit(invalid ? lo : value + 1)}
        className={cx(stepBtn, "border-l")}
      >
        <Icon name="plus" size={20} />
      </button>
    </div>
  );
}

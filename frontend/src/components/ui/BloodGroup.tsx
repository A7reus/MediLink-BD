"use client";

import { useRef } from "react";
import { cx } from "@/lib/cx";
import { nextRovingIndex } from "./roving";

/**
 * Figma 14:696 "Blood Group" — selector cell (72×56, 8 per grid). Selected = ink fill, never red
 * (red is reserved for urgency). `BloodGroupPicker` is a radiogroup with arrow-key navigation.
 */
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"] as const;
export type BloodGroupValue = (typeof BLOOD_GROUPS)[number];

/** Screen-reader friendly name ("B positive"). */
export function bloodGroupName(g: string) {
  return g.replace(/\+$/, " positive").replace(/-$/, " negative");
}

type CellProps = {
  group: string;
  selected?: boolean;
  tabIndex?: number;
  onSelect?: () => void;
  onKeyDown?: React.KeyboardEventHandler<HTMLButtonElement>;
  buttonRef?: (el: HTMLButtonElement | null) => void;
  className?: string;
};

export function BloodGroupCell({
  group,
  selected = false,
  tabIndex,
  onSelect,
  onKeyDown,
  buttonRef,
  className,
}: CellProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={bloodGroupName(group)}
      tabIndex={tabIndex}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={cx(
        "t-m-h2 flex h-[56px] w-[72px] cursor-pointer items-center justify-center rounded-(--ml-radius-md)",
        selected
          ? "bg-(--ml-bg-inverse) text-(--ml-text-on-brand)"
          : "border border-(--ml-border-strong) bg-(--ml-bg-base) text-(--ml-text-primary) hover:bg-(--ml-bg-subtle)",
        className,
      )}
    >
      {/* Figma sets negatives with a typographic minus ("A−"); the value stays "A-". */}
      {group.replace(/-$/, "\u2212")}
    </button>
  );
}

export type BloodGroupPickerProps = {
  value: BloodGroupValue | null;
  onChange: (g: BloodGroupValue) => void;
  "aria-label"?: string;
  className?: string;
};

export function BloodGroupPicker({ value, onChange, className, ...aria }: BloodGroupPickerProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const focusIndex = value ? BLOOD_GROUPS.indexOf(value) : 0;
  return (
    <div
      role="radiogroup"
      aria-label={aria["aria-label"] ?? "Blood group"}
      className={cx("grid grid-cols-4 gap-(--ml-space-8)", className)}
    >
      {BLOOD_GROUPS.map((g, i) => (
        <BloodGroupCell
          key={g}
          group={g}
          selected={g === value}
          tabIndex={i === focusIndex ? 0 : -1}
          buttonRef={(el) => {
            refs.current[i] = el;
          }}
          onSelect={() => onChange(g)}
          onKeyDown={(e) => {
            const next = nextRovingIndex(e, i, BLOOD_GROUPS.length, undefined, "both");
            if (next === null) return;
            refs.current[next]?.focus();
            onChange(BLOOD_GROUPS[next]);
          }}
          className="w-full"
        />
      ))}
    </div>
  );
}

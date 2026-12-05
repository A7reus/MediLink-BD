"use client";

import { useRef } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";
import { nextRovingIndex } from "./roving";
import { useSlidingIndicator } from "./useSlidingIndicator";

/**
 * Figma 12:355 "Segment" items inside the bg/muted 2px-padded track (radius 8).
 * A single-choice group: role="radiogroup", arrow keys move + select (roving tabindex).
 */
export type SegmentOption<V extends string = string> = {
  value: V;
  label: string;
  icon?: IconName;
  disabled?: boolean;
};

type SegmentProps = {
  label: string;
  icon?: IconName;
  selected?: boolean;
  disabled?: boolean;
  /** "compact" trims the horizontal padding for tight rows (U02 unit switch, 28:1220). */
  size?: "default" | "compact";
  tabIndex?: number;
  onSelect?: () => void;
  onKeyDown?: React.KeyboardEventHandler<HTMLButtonElement>;
  buttonRef?: (el: HTMLButtonElement | null) => void;
  /** Position inside a `SegmentedControl` (hook for its sliding indicator). */
  index?: number;
};

/** One Figma "Segment" (36px). Usually rendered through `SegmentedControl`. */
export function Segment({
  label,
  icon,
  selected = false,
  disabled,
  size = "default",
  tabIndex,
  onSelect,
  onKeyDown,
  buttonRef,
  index,
}: SegmentProps) {
  return (
    <button
      ref={buttonRef}
      data-segment={index}
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      tabIndex={tabIndex}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={cx(
        "t-m-label-strong ml-select relative inline-flex h-[36px] flex-1 cursor-pointer items-center justify-center rounded-(--ml-radius-sm) whitespace-nowrap",
        size === "compact" ? "gap-(--ml-space-4) px-(--ml-space-4)" : "gap-[6px] px-[14px]",
        "disabled:cursor-not-allowed disabled:text-(--ml-text-disabled)",
        // Inside a SegmentedControl the sliding indicator draws the selected fill once placed.
        selected
          ? "shadow-ml-1 bg-(--ml-bg-base) text-(--ml-text-primary) group-data-[indicator=ready]/seg:bg-transparent group-data-[indicator=ready]/seg:shadow-none"
          : "text-(--ml-text-secondary) hover:text-(--ml-text-primary)",
      )}
    >
      {icon && (
        <Icon
          name={icon}
          size={16}
          className={selected ? "text-(--ml-icon-primary)" : "text-(--ml-icon-secondary)"}
        />
      )}
      {label}
    </button>
  );
}

export type SegmentedControlProps<V extends string> = {
  options: SegmentOption<V>[];
  value: V;
  onChange: (value: V) => void;
  /** Accessible name of the group. */
  "aria-label": string;
  size?: "default" | "compact";
  className?: string;
};

export function SegmentedControl<V extends string>({
  options,
  value,
  onChange,
  size,
  className,
  ...aria
}: SegmentedControlProps<V>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const trackRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const found = options.findIndex((o) => o.value === value);
  const selectedIndex = Math.max(0, found);
  useSlidingIndicator(trackRef, indicatorRef, found < 0 ? null : `[data-segment="${found}"]`);
  return (
    <div
      ref={trackRef}
      role="radiogroup"
      aria-label={aria["aria-label"]}
      className={cx(
        "group/seg relative inline-flex rounded-(--ml-radius-md) bg-(--ml-bg-muted) p-(--ml-space-2)",
        className,
      )}
    >
      <span
        ref={indicatorRef}
        aria-hidden
        className="ml-indicator shadow-ml-1 pointer-events-none absolute top-0 left-0 rounded-(--ml-radius-sm) bg-(--ml-bg-base) opacity-0"
      />
      {options.map((o, i) => (
        <Segment
          key={o.value}
          index={i}
          label={o.label}
          icon={o.icon}
          disabled={o.disabled}
          size={size}
          selected={o.value === value}
          tabIndex={i === selectedIndex ? 0 : -1}
          buttonRef={(el) => {
            refs.current[i] = el;
          }}
          onSelect={() => onChange(o.value)}
          onKeyDown={(e) => {
            const next = nextRovingIndex(e, i, options.length, (j) => !!options[j].disabled, "both");
            if (next === null) return;
            refs.current[next]?.focus();
            onChange(options[next].value);
          }}
        />
      ))}
    </div>
  );
}

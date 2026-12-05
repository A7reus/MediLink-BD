"use client";

import { useRef } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";
import { nextRovingIndex } from "./roving";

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
}: SegmentProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      tabIndex={tabIndex}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={cx(
        "t-m-label-strong inline-flex h-[36px] flex-1 cursor-pointer items-center justify-center rounded-(--ml-radius-sm) whitespace-nowrap",
        size === "compact" ? "gap-(--ml-space-4) px-(--ml-space-4)" : "gap-[6px] px-[14px]",
        "disabled:cursor-not-allowed disabled:text-(--ml-text-disabled)",
        selected
          ? "shadow-ml-1 bg-(--ml-bg-base) text-(--ml-text-primary)"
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
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  return (
    <div
      role="radiogroup"
      aria-label={aria["aria-label"]}
      className={cx("inline-flex rounded-(--ml-radius-md) bg-(--ml-bg-muted) p-(--ml-space-2)", className)}
    >
      {options.map((o, i) => (
        <Segment
          key={o.value}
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

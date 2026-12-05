"use client";

import { useId } from "react";
import { cx } from "@/lib/cx";

/**
 * Figma 14:739 "Radius Slider" — discrete 2 / 5 / 10 / 20 km stops. A native range input
 * (opacity 0) provides keyboard + screen-reader semantics over the Figma track and knob.
 */
export const RADIUS_STOPS = [2, 5, 10, 20] as const;
export type RadiusKm = (typeof RADIUS_STOPS)[number];

export type RadiusSliderProps = {
  value: RadiusKm;
  onChange: (km: RadiusKm) => void;
  label?: string;
  /** Value label, e.g. "5 km" / "৫ কিমি". */
  formatKm?: (km: number) => string;
  /** Bare stop number, e.g. "5" / "৫". */
  formatNumber?: (n: number) => string;
  className?: string;
};

export function RadiusSlider({
  value,
  onChange,
  label = "Search radius",
  formatKm = (km) => `${km} km`,
  formatNumber = String,
  className,
}: RadiusSliderProps) {
  const id = useId();
  const index = Math.max(0, RADIUS_STOPS.indexOf(value));
  const pct = (index / (RADIUS_STOPS.length - 1)) * 100;
  return (
    <div className={cx("flex w-full flex-col gap-[10px]", className)}>
      <div className="flex justify-between whitespace-nowrap">
        <label htmlFor={id} className="t-m-label text-(--ml-text-primary)">
          {label}
        </label>
        <span className="t-m-label-strong text-(--ml-text-brand)" aria-hidden>
          {formatKm(value)}
        </span>
      </div>
      <div className="relative h-[24px] w-full">
        <input
          id={id}
          type="range"
          min={0}
          max={RADIUS_STOPS.length - 1}
          step={1}
          value={index}
          aria-valuetext={formatKm(value)}
          onChange={(e) => onChange(RADIUS_STOPS[Number(e.target.value)] ?? value)}
          className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer appearance-none opacity-0"
        />
        <span
          aria-hidden
          className="absolute inset-x-0 top-[10px] h-[4px] rounded-(--ml-radius-xs) bg-(--ml-border-default)"
        />
        <span
          aria-hidden
          className="absolute top-[10px] left-0 h-[4px] rounded-(--ml-radius-xs) bg-(--ml-bg-brand)"
          style={{ width: `${pct}%` }}
        />
        <span
          aria-hidden
          className="shadow-ml-1 peer-focus-visible:shadow-ml-focus absolute top-[1px] size-[22px] rounded-(--ml-radius-full) border-2 border-(--ml-border-brand) bg-(--ml-bg-base)"
          style={{ left: `calc(${pct}% - ${(pct / 100) * 22}px)` }}
        />
      </div>
      <div
        className="t-m-caption flex justify-between whitespace-nowrap text-(--ml-text-secondary)"
        aria-hidden
      >
        {RADIUS_STOPS.map((km, i) => (
          <span key={km}>{i === RADIUS_STOPS.length - 1 ? formatKm(km) : formatNumber(km)}</span>
        ))}
      </div>
    </div>
  );
}

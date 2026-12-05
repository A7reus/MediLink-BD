import type { ButtonHTMLAttributes } from "react";
import { Icon } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/** Figma 12:395 "Location Picker" — opens the area chooser (manual area or simulated GPS). */
export type LocationPickerProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  area: string;
  caption?: string;
};

export function LocationPicker({
  area,
  caption = "Deliver / search near",
  type = "button",
  className,
  ...rest
}: LocationPickerProps) {
  return (
    <button
      type={type}
      aria-haspopup="dialog"
      className={cx("inline-flex cursor-pointer items-center gap-[6px] py-[6px] text-left", className)}
      {...rest}
    >
      <Icon name="location" size={18} className="text-(--ml-icon-brand)" />
      <span className="flex flex-col whitespace-nowrap">
        <span className="t-m-caption text-(--ml-text-secondary)">{caption}</span>{" "}
        <span className="t-m-label-strong text-(--ml-text-primary)">{area}</span>
      </span>
      <Icon name="chevron-down" size={16} className="text-(--ml-icon-secondary)" />
    </button>
  );
}

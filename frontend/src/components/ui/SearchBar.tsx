"use client";

import type { FormEvent, InputHTMLAttributes, Ref } from "react";
import { Icon } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/** Figma 14:563 "Search Bar" — prominent 56px patient medicine search. Typing = focus stroke. */
export type SearchBarProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onSubmit" | "type"> & {
  /** Accessible name of the input. */
  label?: string;
  onSubmit?: (value: string) => void;
  /** Demo barcode entry. Omit to hide the scan button. */
  onScan?: () => void;
  scanLabel?: string;
  /** Shows a clear (×) button while the controlled `value` is not empty. */
  onClear?: () => void;
  clearLabel?: string;
  className?: string;
  /** Forwarded to the <input> (e.g. to focus it from "Change" / "Edit search"). */
  ref?: Ref<HTMLInputElement>;
};

export function SearchBar({
  label = "Search medicines",
  placeholder = "Brand or generic, e.g. paracetamol",
  onSubmit,
  onScan,
  scanLabel = "Scan barcode (demo)",
  onClear,
  clearLabel = "Clear search",
  className,
  ...input
}: SearchBarProps) {
  const canClear = !!onClear && typeof input.value === "string" && input.value.length > 0;
  return (
    <form
      role="search"
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const value = new FormData(e.currentTarget).get("q");
        onSubmit?.(typeof value === "string" ? value : "");
      }}
      className={cx(
        "shadow-ml-1 flex h-[56px] w-full items-center gap-(--ml-space-12) rounded-(--ml-radius-lg) border border-(--ml-border-strong) bg-(--ml-bg-base) px-(--ml-space-16) transition-[box-shadow,border-color] duration-(--ml-dur-press) ease-(--ml-ease-out)",
        "focus-within:shadow-ml-focus focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-(--ml-border-focus)",
        className,
      )}
    >
      <Icon name="search" size={22} className="text-(--ml-icon-primary)" />
      <input
        name="q"
        type="search"
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        className="t-m-body min-w-0 flex-1 appearance-none bg-transparent text-(--ml-text-primary) outline-none placeholder:text-(--ml-text-tertiary) focus-visible:[box-shadow:none] [&::-webkit-search-cancel-button]:hidden"
        {...input}
      />
      {canClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label={clearLabel}
          title={clearLabel}
          className="ml-press flex size-[36px] shrink-0 cursor-pointer items-center justify-center rounded-(--ml-radius-sm) text-(--ml-icon-secondary) hover:bg-(--ml-bg-subtle)"
        >
          <Icon name="close" size={18} />
        </button>
      )}
      {onScan && (
        <button
          type="button"
          onClick={onScan}
          aria-label={scanLabel}
          title={scanLabel}
          className="ml-press flex size-[36px] shrink-0 cursor-pointer items-center justify-center rounded-(--ml-radius-sm) bg-(--ml-bg-subtle) text-(--ml-icon-primary) hover:bg-(--ml-bg-muted)"
        >
          <Icon name="barcode" size={18} />
        </button>
      )}
    </form>
  );
}

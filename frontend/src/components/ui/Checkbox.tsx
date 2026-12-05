import type { InputHTMLAttributes, ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/** Figma 14:607 "Checkbox" — native checkbox, 20px box, 44px row target. */
export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: ReactNode;
  className?: string;
};

export function Checkbox({ label, className, ...input }: CheckboxProps) {
  return (
    <label
      className={cx(
        "t-m-body flex cursor-pointer items-center gap-[10px] py-(--ml-space-12) text-(--ml-text-primary) has-disabled:cursor-not-allowed has-disabled:text-(--ml-text-disabled)",
        className,
      )}
    >
      <span className="relative flex size-[20px] shrink-0">
        <input
          type="checkbox"
          className="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          {...input}
        />
        <span
          aria-hidden
          className={cx(
            "pointer-events-none flex size-full items-center justify-center rounded-(--ml-radius-xs) border-[1.5px] border-(--ml-border-strong) bg-(--ml-bg-base) text-(--ml-icon-on-brand)",
            "peer-checked:border-0 peer-checked:bg-(--ml-bg-brand) [&>svg]:invisible peer-checked:[&>svg]:visible",
            "peer-disabled:border-(--ml-border-default) peer-checked:peer-disabled:bg-(--ml-bg-muted) peer-checked:peer-disabled:text-(--ml-icon-disabled)",
            "peer-focus-visible:shadow-ml-focus",
          )}
        >
          <Icon name="check" size={16} />
        </span>
      </span>
      <span>{label}</span>
    </label>
  );
}

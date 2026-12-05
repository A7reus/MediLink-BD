import type { InputHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/**
 * Figma 14:668 "Option Card" — radio card for fulfilment, payment, plan selection.
 * A native radio inside a `<label>`; selected styling follows `:checked` (2px brand stroke, faint fill).
 */
export type OptionCardProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "title"> & {
  title: ReactNode;
  description?: ReactNode;
  /** Right-aligned meta, e.g. "Free" or "৳40". */
  meta?: ReactNode;
  icon?: IconName;
  className?: string;
};

export function OptionCard({ title, description, meta, icon, className, ...input }: OptionCardProps) {
  return (
    <label
      className={cx(
        "ml-press flex w-full cursor-pointer items-start gap-(--ml-space-12) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-16) [--ml-press-scale:0.99]",
        "has-checked:border-2 has-checked:border-(--ml-border-brand) has-checked:bg-(--ml-bg-brand-faint) has-checked:p-[15px]",
        "has-focus-visible:shadow-ml-focus has-disabled:cursor-not-allowed has-disabled:opacity-60",
        className,
      )}
    >
      <span className="relative flex size-[20px] shrink-0">
        <input
          type="radio"
          className="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0"
          {...input}
        />
        <span
          aria-hidden
          className="pointer-events-none size-full rounded-(--ml-radius-full) border-[1.5px] border-(--ml-border-strong) bg-(--ml-bg-base)"
        />
        {/* Checked ring: scales + fades in over the idle ring (transform / opacity only). */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 scale-50 rounded-(--ml-radius-full) border-6 border-(--ml-border-brand) opacity-0 transition-[opacity,scale] duration-(--ml-dur-select) ease-(--ml-ease-out) peer-checked:scale-100 peer-checked:opacity-100"
        />
      </span>
      {icon && <Icon name={icon} size={24} className="text-(--ml-icon-primary)" />}
      <span className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
        <span className="t-m-body-strong text-(--ml-text-primary)">{title}</span>
        {description && <span className="t-m-caption text-(--ml-text-secondary)">{description}</span>}
      </span>
      {meta && (
        <span className="t-m-label-strong shrink-0 whitespace-nowrap text-(--ml-text-primary)">{meta}</span>
      )}
    </label>
  );
}

import { type InputHTMLAttributes, type ReactNode } from "react";
import { cx } from "@/lib/cx";

/** Figma 14:624 "Radio" — native radio, 20px ring (6px brand stroke when selected), 44px row. */
export type RadioProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: ReactNode;
  className?: string;
};

export function Radio({ label, className, ...input }: RadioProps) {
  return (
    <label
      className={cx(
        "t-m-body flex cursor-pointer items-center gap-[10px] py-(--ml-space-12) text-(--ml-text-primary) has-disabled:cursor-not-allowed has-disabled:text-(--ml-text-disabled)",
        className,
      )}
    >
      <span className="relative flex size-[20px] shrink-0">
        <input
          type="radio"
          className="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          {...input}
        />
        <span
          aria-hidden
          className={cx(
            "pointer-events-none size-full rounded-(--ml-radius-full) border-[1.5px] border-(--ml-border-strong) bg-(--ml-bg-base)",
            "peer-checked:border-6 peer-checked:border-(--ml-border-brand) peer-checked:peer-disabled:border-(--ml-border-default)",
            "peer-focus-visible:shadow-ml-focus",
          )}
        />
      </span>
      <span>{label}</span>
    </label>
  );
}

export type RadioGroupProps<V extends string> = {
  name: string;
  /** Group legend (visible). */
  legend: ReactNode;
  hideLegend?: boolean;
  options: Array<{ value: V; label: ReactNode; disabled?: boolean }>;
  value: V | null;
  onChange: (value: V) => void;
  className?: string;
};

/** Native radio group in a fieldset: arrow keys move selection (browser behaviour). */
export function RadioGroup<V extends string>({
  name,
  legend,
  hideLegend,
  options,
  value,
  onChange,
  className,
}: RadioGroupProps<V>) {
  return (
    <fieldset className={cx("m-0 min-w-0 border-0 p-0", className)}>
      <legend className={cx("t-m-label mb-(--ml-space-4) text-(--ml-text-primary)", hideLegend && "sr-only")}>
        {legend}
      </legend>
      {options.map((o) => (
        <Radio
          key={o.value}
          name={name}
          value={o.value}
          label={o.label}
          disabled={o.disabled}
          checked={value === o.value}
          onChange={() => onChange(o.value)}
        />
      ))}
    </fieldset>
  );
}

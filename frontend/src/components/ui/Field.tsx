"use client";

import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/**
 * Figma 14:544 "Field" — type Text | Select | Search | Date × state Empty/Filled/Focus/Error/Disabled.
 * Control height / padding / radius read the Density tokens (48/16/10 comfortable, 36/12/6 compact).
 * Focus and Error draw the Figma 2px stroke inside the edge (outline, no layout shift).
 */
export type FieldType = "text" | "select" | "search" | "date";

type ShellProps = {
  id: string;
  label: ReactNode;
  helper?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
  hideLabel?: boolean;
  className?: string;
  children: (a11y: { describedBy?: string; invalid: boolean }) => ReactNode;
};

/** Label + helper/error rows shared by every field type. */
export function FieldShell({
  id,
  label,
  helper,
  error,
  disabled,
  hideLabel,
  className,
  children,
}: ShellProps) {
  const messageId = `${id}-message`;
  const message = error ?? helper;
  const invalid = Boolean(error);
  return (
    <div className={cx("flex w-full flex-col items-start gap-[6px]", className)}>
      <label
        htmlFor={id}
        className={cx(
          "t-m-label",
          disabled ? "text-(--ml-text-disabled)" : "text-(--ml-text-primary)",
          hideLabel && "sr-only",
        )}
      >
        {label}
      </label>
      {children({ describedBy: message ? messageId : undefined, invalid })}
      {message && (
        <p
          id={messageId}
          className={cx(
            "t-m-caption flex items-center gap-[6px]",
            invalid ? "text-(--ml-status-critical-fg)" : "text-(--ml-text-secondary)",
          )}
        >
          <Icon
            name={invalid ? "alert" : "info"}
            size={14}
            className={invalid ? "text-(--ml-status-critical-fg)" : "text-(--ml-icon-secondary)"}
          />
          {message}
        </p>
      )}
    </div>
  );
}

export function controlClasses({ invalid, disabled }: { invalid?: boolean; disabled?: boolean }) {
  return cx(
    "relative flex h-(--ml-control-height) w-full items-center gap-(--ml-space-8) rounded-(--ml-control-radius) border border-(--ml-border-strong) px-(--ml-control-pad-x)",
    disabled ? "bg-(--ml-bg-muted)" : "bg-(--ml-bg-base)",
    invalid
      ? "outline-2 -outline-offset-2 outline-(--ml-status-critical-fg)"
      : "focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-(--ml-border-focus) focus-within:shadow-ml-focus",
  );
}

const inputClasses =
  "min-w-0 flex-1 appearance-none bg-transparent text-(--ml-text-primary) outline-none t-m-body placeholder:text-(--ml-text-tertiary) focus-visible:shadow-none disabled:text-(--ml-text-disabled) disabled:cursor-not-allowed";

const affixClasses = "shrink-0 text-(--ml-text-secondary) t-m-body";

function iconColor(disabled?: boolean) {
  return disabled ? "text-(--ml-icon-disabled)" : "text-(--ml-icon-secondary)";
}

export type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "prefix" | "type"> & {
  label: ReactNode;
  helper?: ReactNode;
  /** Error message. Sets aria-invalid and replaces the helper text. */
  error?: ReactNode;
  /** Figma type: text (default), search (leading search icon) or date (trailing calendar). */
  fieldType?: Exclude<FieldType, "select">;
  /** Native input type for text fields (e.g. "tel", "email", "number"). */
  inputType?: InputHTMLAttributes<HTMLInputElement>["type"];
  /** Text before the value, e.g. "৳" or "+880". */
  prefix?: ReactNode;
  /** Text after the value, e.g. a unit. */
  suffix?: ReactNode;
  leadingIcon?: IconName;
  trailingIcon?: IconName;
  hideLabel?: boolean;
  className?: string;
};

export function Field({
  label,
  helper,
  error,
  fieldType = "text",
  inputType,
  prefix,
  suffix,
  leadingIcon,
  trailingIcon,
  hideLabel,
  className,
  id: idProp,
  disabled,
  ...input
}: FieldProps) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const leading = leadingIcon ?? (fieldType === "search" ? "search" : undefined);
  const trailing = trailingIcon ?? (fieldType === "date" ? "calendar" : undefined);
  const type = inputType ?? (fieldType === "search" ? "search" : fieldType === "date" ? "date" : "text");
  return (
    <FieldShell
      id={id}
      label={label}
      helper={helper}
      error={error}
      disabled={disabled}
      hideLabel={hideLabel}
      className={className}
    >
      {({ describedBy, invalid }) => (
        <div className={controlClasses({ invalid, disabled })}>
          {leading && <Icon name={leading} size={20} className={iconColor(disabled)} />}
          {prefix && <span className={affixClasses}>{prefix}</span>}
          <input
            id={id}
            type={type}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className={cx(
              inputClasses,
              // Hide the native date picker glyph; the Figma calendar icon sits on top of the hit area.
              type === "date" &&
                "[&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-y-0 [&::-webkit-calendar-picker-indicator]:right-0 [&::-webkit-calendar-picker-indicator]:w-12 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0",
            )}
            {...input}
          />
          {suffix && <span className={affixClasses}>{suffix}</span>}
          {trailing && <Icon name={trailing} size={20} className={iconColor(disabled)} />}
        </div>
      )}
    </FieldShell>
  );
}

export type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: ReactNode;
  helper?: ReactNode;
  error?: ReactNode;
  hideLabel?: boolean;
  /** Shown as a disabled first option when no value is selected. */
  placeholder?: string;
  className?: string;
  children: ReactNode;
};

/** Figma Field type=Select — native `<select>` styled with the chevron-down trailing icon. */
export function SelectField({
  label,
  helper,
  error,
  hideLabel,
  placeholder,
  className,
  id: idProp,
  disabled,
  children,
  ...select
}: SelectFieldProps) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <FieldShell
      id={id}
      label={label}
      helper={helper}
      error={error}
      disabled={disabled}
      hideLabel={hideLabel}
      className={className}
    >
      {({ describedBy, invalid }) => (
        <div className={controlClasses({ invalid, disabled })}>
          <select
            id={id}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className={cx(inputClasses, "h-full cursor-pointer pr-(--ml-space-32)")}
            {...select}
          >
            {placeholder && (
              <option value="" disabled>
                {placeholder}
              </option>
            )}
            {children}
          </select>
          <Icon
            name="chevron-down"
            size={20}
            className={cx("pointer-events-none absolute right-(--ml-control-pad-x)", iconColor(disabled))}
          />
        </div>
      )}
    </FieldShell>
  );
}

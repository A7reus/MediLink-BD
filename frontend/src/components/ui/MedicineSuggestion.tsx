import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/**
 * Figma 16:1309 "Medicine Suggestion" — autocomplete row (Default / Highlighted / Spelling match).
 * Spelling suggestions are labelled and require pharmacist confirmation (never auto-substituted).
 * Rendered as role="option" for use inside a `role="listbox"`.
 */
export type MedicineSuggestionType = "default" | "highlighted" | "spelling";

export type MedicineSuggestionProps = Omit<HTMLAttributes<HTMLDivElement>, "title"> & {
  type?: MedicineSuggestionType;
  title: ReactNode;
  detail: ReactNode;
  /** aria-selected for the active option (Highlighted when true unless type is given). */
  selected?: boolean;
};

export function MedicineSuggestion({
  type,
  title,
  detail,
  selected = false,
  className,
  ...rest
}: MedicineSuggestionProps) {
  const kind: MedicineSuggestionType = type ?? (selected ? "highlighted" : "default");
  return (
    <div
      role="option"
      aria-selected={selected}
      className={cx(
        "flex w-full cursor-pointer items-center gap-(--ml-space-12) rounded-(--ml-radius-md) p-(--ml-space-12)",
        kind === "spelling"
          ? "bg-(--ml-status-info-bg)"
          : kind === "highlighted"
            ? "bg-(--ml-bg-brand-faint)"
            : "hover:bg-(--ml-bg-subtle)",
        className,
      )}
      {...rest}
    >
      <Icon
        name={kind === "spelling" ? "help" : "medicine"}
        size={20}
        className={kind === "spelling" ? "text-(--ml-status-info-fg)" : "text-(--ml-icon-brand)"}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-m-body-strong text-(--ml-text-primary)">{title}</span>
        <span className="t-m-caption text-(--ml-text-secondary)">{detail}</span>
      </span>
      {kind === "highlighted" ? (
        <Icon name="check" size={18} className="text-(--ml-icon-brand)" />
      ) : (
        <Icon name="chevron-right" size={18} className="text-(--ml-icon-secondary)" />
      )}
    </div>
  );
}

import Link from "next/link";
import { Icon } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/** Figma 15:1652 "Breadcrumbs" — desktop breadcrumbs for detail screens. Last item is current. */
export type Crumb = { label: string; href?: string };

export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="m-0 flex list-none flex-wrap items-center gap-[6px] p-0">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex items-center gap-[6px] whitespace-nowrap">
              {last ? (
                <span aria-current="page" className="t-d-label-strong text-(--ml-text-primary)">
                  {c.label}
                </span>
              ) : c.href ? (
                <Link
                  href={c.href}
                  className="t-d-label text-(--ml-text-secondary) no-underline hover:underline"
                >
                  {c.label}
                </Link>
              ) : (
                <span className="t-d-label text-(--ml-text-secondary)">{c.label}</span>
              )}
              {!last && <Icon name="chevron-right" size={14} className={cx("text-(--ml-icon-secondary)")} />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

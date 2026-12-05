"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { useT } from "@/i18n";
import { cx } from "@/lib/cx";

/**
 * Figma 15:550 "Demo Role Switcher" — judging/demo-only role switcher, kept visually separate
 * from production navigation: dark floating pill (`full`, desktop) or dashed chip (`mini`,
 * mobile / staff top bar) that opens a role menu. `responsive` = mini below 1024px, full above.
 *
 * Labels come from the active locale. `hrefs` overrides each role's target (the shells pass the
 * last visited route of each portal so switching back restores context).
 */
export type DemoRole = "patient" | "pharmacy" | "institution";

export const DEMO_ROLES: Array<{ role: DemoRole; label: string; href: string }> = [
  { role: "patient", label: "Patient", href: "/patient/" },
  { role: "pharmacy", label: "Pharmacy", href: "/pharmacy/" },
  { role: "institution", label: "Institution", href: "/institution/" },
];

export type DemoRoleHrefs = Partial<Record<DemoRole, string>>;

export type DemoRoleSwitcherProps = {
  role: DemoRole;
  size?: "full" | "mini" | "responsive";
  hrefs?: DemoRoleHrefs;
  /** Where the mini menu opens (use "top" when the chip sits at the bottom of the viewport). */
  placement?: "bottom" | "top";
  className?: string;
};

type Item = { role: DemoRole; label: string; href: string };

function useItems(hrefs?: DemoRoleHrefs): Item[] {
  const t = useT();
  return DEMO_ROLES.map((r) => ({
    role: r.role,
    label: t(`role.${r.role}`),
    href: hrefs?.[r.role] ?? r.href,
  }));
}

function Full({ role, items, className }: { role: DemoRole; items: Item[]; className?: string }) {
  const t = useT();
  return (
    <nav
      aria-label={t("shell.demoRole")}
      data-testid="demo-role-switcher"
      className={cx(
        "shadow-ml-2 inline-flex items-center gap-(--ml-space-4) rounded-(--ml-radius-md) bg-(--ml-bg-inverse) p-(--ml-space-4)",
        className,
      )}
    >
      <span className="t-m-caption flex items-center gap-[6px] px-(--ml-space-8) whitespace-nowrap text-(--ml-text-on-brand)">
        <Icon name="role" size={16} className="text-(--ml-icon-on-brand)" />
        {t("shell.demoRole")}
      </span>
      {items.map((r) => {
        const on = r.role === role;
        return (
          <Link
            key={r.role}
            href={r.href}
            aria-current={on ? "page" : undefined}
            className={cx(
              "t-m-caption-strong rounded-(--ml-radius-sm) px-[10px] py-[6px] whitespace-nowrap no-underline",
              on
                ? "bg-(--ml-bg-base) text-(--ml-text-primary)"
                : "text-(--ml-text-on-brand) hover:bg-(--ml-white)/10",
            )}
          >
            {r.label}
          </Link>
        );
      })}
    </nav>
  );
}

function Mini({
  role,
  items,
  placement = "bottom",
  className,
}: {
  role: DemoRole;
  items: Item[];
  placement?: "bottom" | "top";
  className?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const current = items.find((r) => r.role === role);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={wrap} data-testid="demo-role-chip" className={cx("relative inline-flex", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={t("shell.switchRole", { role: current?.label ?? role })}
        onClick={() => setOpen((o) => !o)}
        className="t-m-caption-strong inline-flex min-h-[32px] cursor-pointer items-center gap-[6px] rounded-(--ml-radius-sm) border border-dashed border-(--ml-border-strong) bg-(--ml-bg-base) px-[10px] py-[6px] whitespace-nowrap text-(--ml-text-secondary) hover:bg-(--ml-bg-subtle)"
      >
        <Icon name="role" size={16} className="text-(--ml-icon-secondary)" />
        {t("shell.demoChip", { role: current?.label ?? role })}
        <Icon name="chevron-down" size={14} className="text-(--ml-icon-secondary)" />
      </button>
      {open && (
        <ul
          id={id}
          className={cx(
            "shadow-ml-2 absolute z-40 m-0 flex min-w-[160px] list-none flex-col rounded-(--ml-radius-md) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-4)",
            placement === "top"
              ? "bottom-full left-0 mb-(--ml-space-4)"
              : "top-full right-0 mt-(--ml-space-4)",
          )}
        >
          {items.map((r) => (
            <li key={r.role}>
              <Link
                href={r.href}
                aria-current={r.role === role ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={cx(
                  "t-m-label flex h-[44px] items-center rounded-(--ml-radius-sm) px-[10px] no-underline",
                  r.role === role
                    ? "bg-(--ml-bg-brand-subtle) text-(--ml-text-brand-strong)"
                    : "text-(--ml-text-primary) hover:bg-(--ml-bg-subtle)",
                )}
              >
                {r.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DemoRoleSwitcher({
  role,
  size = "full",
  hrefs,
  placement,
  className,
}: DemoRoleSwitcherProps) {
  const items = useItems(hrefs);
  if (size === "full") return <Full role={role} items={items} className={className} />;
  if (size === "mini") return <Mini role={role} items={items} placement={placement} className={className} />;
  return (
    <>
      <Mini role={role} items={items} placement={placement} className={cx("lg:hidden", className)} />
      <div className="hidden lg:block">
        <Full role={role} items={items} className={className} />
      </div>
    </>
  );
}

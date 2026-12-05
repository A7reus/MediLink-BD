"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { useT } from "@/i18n";
import { cx } from "@/lib/cx";
import { Avatar } from "./Avatar";
import { DemoRoleSwitcher, type DemoRole, type DemoRoleHrefs } from "./DemoRoleSwitcher";
import { DemoTag } from "./DemoTag";
import { IconButton } from "./IconButton";

/**
 * Figma 15:1643 "Staff Top Bar" — portal caption + page title, quick search ("/" focuses it),
 * demo role chip, demo tag, notifications, user. Below 1024px a menu button opens the staff
 * navigation drawer (`StaffNavigation`).
 */
export type StaffTopBarProps = {
  portal: "Pharmacy" | "Institution";
  /** Translated portal caption; defaults to the localised role name. */
  portalLabel?: string;
  title: string;
  /** Optional breadcrumb node replacing the portal caption. */
  caption?: ReactNode;
  searchPlaceholder?: string;
  onSearch?: (q: string) => void;
  user: { initials: string; name: string; role: string };
  onNotifications?: () => void;
  onMenu?: () => void;
  menuExpanded?: boolean;
  /** Per-role targets for the demo role chip (last visited routes). */
  roleHrefs?: DemoRoleHrefs;
  className?: string;
};

export function StaffTopBar({
  portal,
  portalLabel,
  title,
  caption,
  searchPlaceholder,
  onSearch,
  user,
  onNotifications,
  onMenu,
  menuExpanded,
  roleHrefs,
  className,
}: StaffTopBarProps) {
  const t = useT();
  const placeholder =
    searchPlaceholder ?? t(portal === "Pharmacy" ? "staff.searchPharmacy" : "staff.searchInstitution");
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const role: DemoRole = portal === "Pharmacy" ? "pharmacy" : "institution";
  return (
    <header
      className={cx(
        "flex h-[56px] items-center gap-(--ml-space-16) border-b border-(--ml-border-staff) bg-(--ml-bg-base) px-(--ml-space-16) md:px-(--ml-space-24)",
        className,
      )}
    >
      {onMenu && (
        <IconButton
          icon="menu"
          label={t("shell.openNavigation")}
          variant="ghost"
          size="compact"
          aria-expanded={menuExpanded}
          aria-haspopup="dialog"
          onClick={onMenu}
          className="lg:hidden"
        />
      )}
      <div className="flex min-w-0 flex-col whitespace-nowrap">
        <span className="t-s-caption text-(--ml-text-secondary)">
          {caption ?? portalLabel ?? t(portal === "Pharmacy" ? "role.pharmacy" : "role.institution")}
        </span>
        <h1 className="t-s-page-title m-0 truncate text-(--ml-text-primary)">{title}</h1>
      </div>
      <span className="min-w-0 flex-1" />
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          onSearch?.(searchRef.current?.value ?? "");
        }}
        className="focus-within:shadow-ml-focus hidden h-[34px] w-[300px] items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) border border-(--ml-border-staff) bg-(--ml-bg-staff) px-[10px] focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-(--ml-border-focus) md:flex"
      >
        <Icon name="search" size={16} className="text-(--ml-icon-secondary)" />
        <input
          ref={searchRef}
          type="search"
          aria-label={placeholder}
          aria-keyshortcuts="/"
          placeholder={placeholder}
          className="t-s-table min-w-0 flex-1 bg-transparent text-(--ml-text-primary) outline-none placeholder:text-(--ml-text-tertiary) focus-visible:shadow-none [&::-webkit-search-cancel-button]:hidden"
        />
        <kbd className="t-s-label rounded-(--ml-radius-xs) border border-(--ml-border-staff) px-[5px] py-px font-sans text-(--ml-text-secondary)">
          /
        </kbd>
      </form>
      {/* Wrapper owns visibility: `hidden` on the chip itself would fight its own display class. */}
      <div className="hidden shrink-0 items-center gap-(--ml-space-16) sm:flex">
        <DemoRoleSwitcher role={role} size="mini" hrefs={roleHrefs} />
        <DemoTag />
      </div>
      <IconButton
        icon="notification"
        label={t("shell.notifications")}
        variant="ghost"
        size="compact"
        onClick={onNotifications}
      />
      <div className="flex items-center gap-(--ml-space-8)">
        <Avatar initials={user.initials} label={user.name} />
        <div className="hidden flex-col whitespace-nowrap xl:flex">
          <span className="t-s-table-strong text-(--ml-text-primary)">{user.name}</span>
          <span className="t-s-caption text-(--ml-text-secondary)">{user.role}</span>
        </div>
      </div>
    </header>
  );
}

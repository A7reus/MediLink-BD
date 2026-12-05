"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand/Brand";
import { Icon, type IconName } from "@/components/icons/Icon";
import { formatNumber, useLocale, useT } from "@/i18n";
import { cx } from "@/lib/cx";
import { Badge, type BadgeTone } from "./Badge";
import { Sheet } from "./Sheet";

/**
 * Figma 15:1582 "Staff Sidebar" — 232px expanded / 64px icon rail. Footer shows sync freshness
 * and plan. `StaffNavigation` applies the staff breakpoints: ≥1280 full, 1024–1279 rail,
 * <1024 drawer (opened from `StaffTopBar`'s menu button).
 */
export type StaffNavItem = {
  key: string;
  label: string;
  /** Route; omit and pass `onSelect` for items that open a panel instead (Settings, Help). */
  href?: string;
  onSelect?: () => void;
  icon: IconName;
  /** Warning-tone count, e.g. pending orders. */
  count?: number;
};

export type StaffSidebarData = {
  portalLabel: string;
  /** Accessible name of the sidebar landmark; defaults to "<portal> navigation". */
  navLabel?: string;
  section: string;
  items: StaffNavItem[];
  footer: StaffNavItem[];
  site: { name: string; detail: string; icon: IconName };
  sync: { title: string; detail: string };
  plan: { label: string; tone: BadgeTone; icon: IconName };
};

const FOOTER = (base: string): StaffNavItem[] => [
  { key: "settings", label: "Settings", href: `${base}/settings/`, icon: "settings" },
  { key: "help", label: "Help & demo info", href: `${base}/help/`, icon: "help" },
];

export const PHARMACY_SIDEBAR: StaffSidebarData = {
  portalLabel: "Pharmacy",
  section: "Operations",
  items: [
    { key: "dashboard", label: "Dashboard", href: "/pharmacy/", icon: "dashboard" },
    { key: "pos", label: "POS terminal", href: "/pharmacy/pos/", icon: "barcode" },
    { key: "inventory", label: "Inventory", href: "/pharmacy/inventory/", icon: "inventory" },
    { key: "orders", label: "Online orders", href: "/pharmacy/orders/", icon: "order", count: 3 },
    { key: "procurement", label: "Procurement", href: "/pharmacy/procurement/", icon: "supplier" },
    { key: "analytics", label: "Analytics & plan", href: "/pharmacy/analytics/", icon: "analytics" },
  ],
  footer: FOOTER("/pharmacy"),
  site: { name: "Riverside Pharmacy", detail: "Dhamrai · Branch 1", icon: "store" },
  sync: { title: "Stock synced", detail: "2 min ago · demo" },
  plan: { label: "Free plan", tone: "neutral", icon: "clock" },
};

export const INSTITUTION_SIDEBAR: StaffSidebarData = {
  portalLabel: "Institution",
  section: "Blood network",
  items: [
    { key: "dashboard", label: "Dashboard", href: "/institution/", icon: "dashboard" },
    { key: "inventory", label: "Blood inventory", href: "/institution/inventory/", icon: "inventory" },
    { key: "requests", label: "Requests", href: "/institution/requests/", icon: "blood", count: 4 },
  ],
  footer: FOOTER("/institution"),
  site: { name: "Savar Health Centre", detail: "Blood bank · Verified (demo)", icon: "hospital" },
  sync: { title: "Stock synced", detail: "2 min ago · demo" },
  plan: { label: "Service plan", tone: "brand", icon: "shield" },
};

export type StaffSidebarProps = {
  data: StaffSidebarData;
  active: string;
  collapsed?: boolean;
  onSiteClick?: () => void;
  /** Called after a nav link is followed (used to close the drawer). */
  onNavigate?: () => void;
  /** Extra content above the footer (the drawer shows the demo role chip on small screens). */
  extra?: ReactNode;
  className?: string;
};

function NavLink({
  item,
  active,
  collapsed,
  onNavigate,
}: {
  item: StaffNavItem;
  active: boolean;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const locale = useLocale();
  const count = item.count !== undefined ? formatNumber(item.count, locale) : undefined;
  const name = count ? `${item.label} (${count})` : item.label;
  const className = cx(
    "flex h-[36px] w-full cursor-pointer items-center rounded-(--ml-radius-sm) text-left no-underline",
    collapsed ? "justify-center" : "gap-[10px] px-[10px]",
    active
      ? "t-s-table-strong bg-(--ml-bg-brand-subtle) text-(--ml-text-brand-strong)"
      : "t-s-table text-(--ml-text-primary) hover:bg-(--ml-bg-staff-subtle)",
  );
  const content = (
    <>
      <Icon
        name={item.icon}
        size={20}
        className={active ? "text-(--ml-icon-brand)" : "text-(--ml-icon-secondary)"}
      />
      {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
      {!collapsed && count !== undefined && (
        <span
          aria-hidden
          className="t-s-label rounded-(--ml-radius-xs) bg-(--ml-status-warning-bg) px-[6px] text-(--ml-status-warning-fg)"
        >
          {count}
        </span>
      )}
      {/* Expanded: the name comes from the visible label (+ the count for AT), so it always
          contains the visible text (WCAG 2.5.3). Collapsed: icon only, so aria-label names it. */}
      {!collapsed && count !== undefined && <span className="sr-only"> ({count})</span>}
    </>
  );
  const common = {
    "aria-label": collapsed ? name : undefined,
    title: collapsed ? item.label : undefined,
    className,
    "data-nav-key": item.key,
  };
  if (!item.href) {
    return (
      <button
        type="button"
        {...common}
        onClick={() => {
          onNavigate?.();
          item.onSelect?.();
        }}
      >
        {content}
      </button>
    );
  }
  return (
    <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined} {...common}>
      {content}
    </Link>
  );
}

export function StaffSidebar({
  data,
  active,
  collapsed = false,
  onSiteClick,
  onNavigate,
  extra,
  className,
}: StaffSidebarProps) {
  const t = useT();
  return (
    <aside
      aria-label={data.navLabel ?? `${data.portalLabel} navigation`}
      className={cx(
        "flex h-full shrink-0 flex-col border-r border-(--ml-border-staff) bg-(--ml-bg-base)",
        collapsed ? "w-[64px]" : "w-[232px]",
        className,
      )}
    >
      {collapsed ? (
        <div className="flex h-[56px] w-full items-center justify-center">
          <Brand variant="symbol-small" height={28} label="MediLink BD" />
        </div>
      ) : (
        <div className="flex w-full flex-col items-start gap-[10px] px-(--ml-space-12) pt-(--ml-space-16) pb-(--ml-space-8)">
          <Brand variant="lockup" height={28} />
          <button
            type="button"
            onClick={onSiteClick}
            className="flex w-full cursor-pointer items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) border border-(--ml-border-staff) px-[10px] py-(--ml-space-8) text-left hover:bg-(--ml-bg-staff)"
          >
            <Icon name={data.site.icon} size={18} className="text-(--ml-icon-secondary)" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="t-s-table-strong truncate text-(--ml-text-primary)">{data.site.name}</span>
              <span className="sr-only">, </span>
              <span className="t-s-caption truncate text-(--ml-text-secondary)">{data.site.detail}</span>
              <span className="sr-only">. {t("staff.switchSiteHint")}</span>
            </span>
            <Icon name="chevron-down" size={14} className="text-(--ml-icon-secondary)" />
          </button>
        </div>
      )}
      <nav
        aria-label={data.section}
        className="flex w-full flex-col gap-(--ml-space-2) px-(--ml-space-12) py-(--ml-space-8)"
      >
        {!collapsed && (
          <p className="t-s-table-header m-0 text-(--ml-text-tertiary) uppercase">{data.section}</p>
        )}
        {data.items.map((item) => (
          <NavLink
            key={item.key}
            item={item}
            active={item.key === active}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        ))}
      </nav>
      <div className="min-h-0 flex-1" />
      {extra && <div className="px-(--ml-space-12) pb-(--ml-space-12)">{extra}</div>}
      <div className="flex w-full flex-col gap-(--ml-space-8) border-t border-(--ml-border-staff) p-(--ml-space-12)">
        {data.footer.map((item) => (
          <NavLink
            key={item.key}
            item={item}
            active={item.key === active}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        ))}
        {!collapsed && (
          <>
            <div
              role="status"
              className="flex w-full items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) bg-(--ml-bg-staff) px-[10px] py-(--ml-space-8)"
            >
              <Icon name="refresh" size={16} className="text-(--ml-icon-brand)" />
              <span className="flex flex-col whitespace-nowrap">
                <span className="t-s-label text-(--ml-text-primary)">{data.sync.title}</span>
                <span className="t-s-caption text-(--ml-text-secondary)">{data.sync.detail}</span>
              </span>
            </div>
            <div className="flex w-full items-center gap-(--ml-space-8) p-(--ml-space-4)">
              <Badge tone={data.plan.tone} icon={data.plan.icon}>
                {data.plan.label}
              </Badge>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

/** Responsive staff navigation: full ≥1280, rail 1024–1279, drawer <1024. */
export function StaffNavigation({
  data,
  active,
  drawerOpen,
  onDrawerClose,
  onSiteClick,
  drawerExtra,
  railOnly = false,
}: {
  data: StaffSidebarData;
  active: string;
  drawerOpen: boolean;
  /** Keep the icon rail at every desktop width (P02 POS 24:83 uses the rail at 1440). */
  railOnly?: boolean;
  onDrawerClose: () => void;
  onSiteClick?: () => void;
  drawerExtra?: ReactNode;
}) {
  return (
    <>
      {/* Wrappers own visibility + stickiness so they don't fight the sidebar's own classes. */}
      <div className={cx("sticky top-0 hidden h-dvh shrink-0 lg:block", !railOnly && "xl:hidden")}>
        <StaffSidebar data={data} active={active} collapsed />
      </div>
      <div className={cx("sticky top-0 hidden h-dvh shrink-0", !railOnly && "xl:block")}>
        <StaffSidebar data={data} active={active} onSiteClick={onSiteClick} />
      </div>
      <Sheet
        open={drawerOpen}
        onClose={onDrawerClose}
        title={data.navLabel ?? `${data.portalLabel} navigation`}
        hideHeader
        side="left"
      >
        <StaffSidebar
          data={data}
          active={active}
          onSiteClick={onSiteClick}
          onNavigate={onDrawerClose}
          extra={drawerExtra}
          className="min-h-dvh"
        />
      </Sheet>
    </>
  );
}

"use client";

import Link from "next/link";
import { Brand } from "@/components/brand/Brand";
import { Icon, type IconName } from "@/components/icons/Icon";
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
  href: string;
  icon: IconName;
  /** Warning-tone count, e.g. pending orders. */
  count?: number;
};

export type StaffSidebarData = {
  portalLabel: "Pharmacy" | "Institution";
  section: string;
  items: StaffNavItem[];
  footer: StaffNavItem[];
  site: { name: string; detail: string; icon: IconName };
  sync: { title: string; detail: string };
  plan: { label: string; tone: BadgeTone; icon: IconName };
};

const FOOTER = (base: string): StaffNavItem[] => [
  { key: "settings", label: "Settings", href: `${base}/settings`, icon: "settings" },
  { key: "help", label: "Help & demo info", href: `${base}/help`, icon: "help" },
];

export const PHARMACY_SIDEBAR: StaffSidebarData = {
  portalLabel: "Pharmacy",
  section: "Operations",
  items: [
    { key: "dashboard", label: "Dashboard", href: "/pharmacy", icon: "dashboard" },
    { key: "pos", label: "POS terminal", href: "/pharmacy/pos", icon: "barcode" },
    { key: "inventory", label: "Inventory", href: "/pharmacy/inventory", icon: "inventory" },
    { key: "orders", label: "Online orders", href: "/pharmacy/orders", icon: "order", count: 3 },
    { key: "procurement", label: "Procurement", href: "/pharmacy/procurement", icon: "supplier" },
    { key: "analytics", label: "Analytics & plan", href: "/pharmacy/analytics", icon: "analytics" },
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
    { key: "dashboard", label: "Dashboard", href: "/institution", icon: "dashboard" },
    { key: "inventory", label: "Blood inventory", href: "/institution/inventory", icon: "inventory" },
    { key: "requests", label: "Requests", href: "/institution/requests", icon: "blood", count: 4 },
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
  const name = item.count ? `${item.label} (${item.count})` : item.label;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? name : undefined}
      title={collapsed ? item.label : undefined}
      className={cx(
        "flex h-[36px] w-full items-center rounded-(--ml-radius-sm) no-underline",
        collapsed ? "justify-center" : "gap-[10px] px-[10px]",
        active
          ? "t-s-table-strong bg-(--ml-bg-brand-subtle) text-(--ml-text-brand-strong)"
          : "t-s-table text-(--ml-text-primary) hover:bg-(--ml-bg-staff-subtle)",
      )}
    >
      <Icon
        name={item.icon}
        size={20}
        className={active ? "text-(--ml-icon-brand)" : "text-(--ml-icon-secondary)"}
      />
      {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
      {!collapsed && item.count !== undefined && (
        <span className="t-s-label rounded-(--ml-radius-xs) bg-(--ml-status-warning-bg) px-[6px] text-(--ml-status-warning-fg)">
          {item.count}
        </span>
      )}
    </Link>
  );
}

export function StaffSidebar({
  data,
  active,
  collapsed = false,
  onSiteClick,
  onNavigate,
  className,
}: StaffSidebarProps) {
  return (
    <aside
      aria-label={`${data.portalLabel} navigation`}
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
            aria-label={`${data.site.name}, ${data.site.detail}. Switch site`}
            className="flex w-full cursor-pointer items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) border border-(--ml-border-staff) px-[10px] py-(--ml-space-8) text-left hover:bg-(--ml-bg-staff)"
          >
            <Icon name={data.site.icon} size={18} className="text-(--ml-icon-secondary)" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="t-s-table-strong truncate text-(--ml-text-primary)">{data.site.name}</span>
              <span className="t-s-caption truncate text-(--ml-text-secondary)">{data.site.detail}</span>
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
}: {
  data: StaffSidebarData;
  active: string;
  drawerOpen: boolean;
  onDrawerClose: () => void;
  onSiteClick?: () => void;
}) {
  return (
    <>
      <StaffSidebar
        data={data}
        active={active}
        collapsed
        className="sticky top-0 hidden h-dvh lg:flex xl:hidden"
      />
      <StaffSidebar
        data={data}
        active={active}
        onSiteClick={onSiteClick}
        className="sticky top-0 hidden h-dvh xl:flex"
      />
      <Sheet
        open={drawerOpen}
        onClose={onDrawerClose}
        title={`${data.portalLabel} navigation`}
        hideHeader
        side="left"
      >
        <StaffSidebar
          data={data}
          active={active}
          onSiteClick={onSiteClick}
          onNavigate={onDrawerClose}
          className="min-h-dvh"
        />
      </Sheet>
    </>
  );
}

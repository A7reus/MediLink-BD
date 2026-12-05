"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Brand } from "@/components/brand/Brand";
import { Icon } from "@/components/icons/Icon";
import { useT } from "@/i18n";
import { cx } from "@/lib/cx";
import { Avatar } from "./Avatar";
import { IconButton } from "./IconButton";
import { LanguageSwitch, type Lang } from "./LanguageSwitch";
import { LocationPicker } from "./LocationPicker";
import { DONOR_MODE_HREF, patientNavItems, type PatientNavItem, type PatientNavKey } from "./patient-nav";
import { Sheet } from "./Sheet";

/**
 * Figma 15:813 "Web Header" — patient desktop header (72px): lockup, primary IA, location,
 * Donor mode entry, language, notifications, profile. Content is capped at 1312px.
 *
 * Breakpoints (handoff 43:14034): ≥1024 full header; 600–1023 compact bar (QA 34:3672: menu,
 * lockup, search, avatar) whose menu opens the navigation drawer (`PatientNavDrawer`);
 * <600 hidden (mobile screens use their own app bar + `TabBar`).
 */
export type WebHeaderProps = {
  active: PatientNavKey | null;
  items?: PatientNavItem[];
  area: string;
  onLocationClick?: () => void;
  donorModeHref?: string;
  /** Highlights the Donor mode entry (on the donor dashboard). */
  donorModeActive?: boolean;
  lang: Lang;
  onLangChange?: (lang: Lang) => void;
  onNotifications?: () => void;
  initials: string;
  profileHref?: string;
  searchHref?: string;
  /** Rendered at the bottom of the tablet drawer (demo role chip). */
  drawerFooter?: ReactNode;
  className?: string;
};

export function WebHeader({
  active,
  items,
  area,
  onLocationClick,
  donorModeHref = DONOR_MODE_HREF,
  donorModeActive = false,
  lang,
  onLangChange,
  onNotifications,
  initials,
  profileHref,
  searchHref = "/patient/medicines/",
  drawerFooter,
  className,
}: WebHeaderProps) {
  const t = useT();
  const [drawer, setDrawer] = useState(false);
  const list = items ?? patientNavItems(t);
  const primary = list.filter((i) => i.key !== "profile");
  const profile = list.find((i) => i.key === "profile");
  const profileLink = profileHref ?? profile?.href ?? "/patient/profile/";
  const homeHref = list[0]?.href ?? "/patient/";
  return (
    <header
      data-testid="web-header"
      className={cx("hidden border-b border-(--ml-border-default) bg-(--ml-bg-base) sm:block", className)}
    >
      {/* ≥1024: full web header */}
      <div className="mx-auto hidden h-[72px] max-w-[1440px] items-center gap-(--ml-space-16) px-(--ml-space-24) lg:flex xl:gap-(--ml-space-40) xl:px-(--ml-space-64)">
        <Link href={homeHref} aria-label={t("shell.home")} className="shrink-0">
          <Brand variant="lockup" height={36} label="" />
        </Link>
        <nav aria-label={t("shell.primaryNav")} className="flex h-[72px] shrink-0 items-center gap-[28px]">
          {primary.map((item) => {
            const on = item.key === active;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={cx(
                  "flex h-[72px] items-center whitespace-nowrap no-underline",
                  on
                    ? "t-d-label-strong border-b-3 border-(--ml-border-brand) pt-[3px] text-(--ml-text-primary)"
                    : "t-d-label text-(--ml-text-secondary) hover:text-(--ml-text-primary)",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <span className="min-w-0 flex-1" />
        <LocationPicker
          area={area}
          caption={t("shell.locationLabel")}
          onClick={onLocationClick}
          className="shrink-0"
        />
        <Link
          href={donorModeHref}
          aria-current={donorModeActive ? "page" : undefined}
          className={cx(
            "t-m-label-strong flex h-[36px] shrink-0 items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) border px-(--ml-space-12) whitespace-nowrap text-(--ml-text-primary) no-underline hover:bg-(--ml-bg-subtle)",
            donorModeActive
              ? "border-(--ml-border-brand) bg-(--ml-bg-brand-subtle)"
              : "border-(--ml-border-default)",
          )}
        >
          <Icon name="donor" size={18} className="text-(--ml-icon-brand)" />
          {/* 1024–1279: icon only so the bar fits without horizontal scroll. */}
          <span className="sr-only xl:not-sr-only">{t("nav.donorMode")}</span>
        </Link>
        <LanguageSwitch lang={lang} onChange={onLangChange} />
        <IconButton
          icon="notification"
          label={t("shell.notifications")}
          variant="ghost"
          onClick={onNotifications}
        />
        <Link
          href={profileLink}
          aria-label={profile?.label ?? t("nav.profile")}
          aria-current={active === "profile" ? "page" : undefined}
          className={cx(
            "flex h-[72px] shrink-0 items-center gap-(--ml-space-8) no-underline",
            active === "profile" && "border-b-2 border-(--ml-border-brand) pt-[2px]",
          )}
        >
          <Avatar initials={initials} label="" />
          <Icon name="chevron-down" size={14} className="text-(--ml-icon-secondary)" />
        </Link>
      </div>

      {/* 600–1023: compact bar, menu → navigation drawer */}
      <div className="flex h-[64px] items-center gap-(--ml-space-8) px-(--ml-space-16) lg:hidden">
        <IconButton
          icon="menu"
          label={t("shell.openNavigation")}
          variant="ghost"
          aria-expanded={drawer}
          aria-haspopup="dialog"
          onClick={() => setDrawer(true)}
        />
        <Link href={homeHref} aria-label={t("shell.home")} className="shrink-0">
          <Brand variant="lockup" height={28} label="" />
        </Link>
        <span className="min-w-0 flex-1" />
        <Link
          href={searchHref}
          aria-label={t("shell.searchMedicines")}
          className="flex size-[44px] shrink-0 items-center justify-center rounded-(--ml-radius-md) text-(--ml-icon-secondary) hover:bg-(--ml-bg-subtle)"
        >
          <Icon name="search" size={24} />
        </Link>
        <Link
          href={profileLink}
          aria-label={profile?.label ?? t("nav.profile")}
          aria-current={active === "profile" ? "page" : undefined}
          className="flex size-[44px] shrink-0 items-center justify-center"
        >
          <Avatar initials={initials} label="" />
        </Link>
      </div>
      <PatientNavDrawer
        open={drawer}
        onClose={() => setDrawer(false)}
        active={active}
        items={list}
        area={area}
        onLocationClick={onLocationClick}
        donorModeHref={donorModeHref}
        donorModeActive={donorModeActive}
        lang={lang}
        onLangChange={onLangChange}
        footer={drawerFooter}
      />
    </header>
  );
}

/**
 * Tablet (600–1023) navigation drawer — QA frame 34:3672: 320px left panel with lockup + close,
 * patient IA, Donor mode, language row, current area and the demo role chip at the bottom.
 */
export function PatientNavDrawer({
  open,
  onClose,
  active,
  items,
  area,
  onLocationClick,
  donorModeHref = DONOR_MODE_HREF,
  donorModeActive = false,
  lang,
  onLangChange,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  active: PatientNavKey | null;
  items?: PatientNavItem[];
  area: string;
  onLocationClick?: () => void;
  donorModeHref?: string;
  donorModeActive?: boolean;
  lang?: Lang;
  onLangChange?: (lang: Lang) => void;
  footer?: ReactNode;
}) {
  const t = useT();
  const list = items ?? patientNavItems(t);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("shell.navigation")}
      hideHeader
      side="left"
      className="w-[320px]"
    >
      <div data-testid="patient-nav-drawer" className="flex min-h-full flex-col">
        <div className="flex h-[76px] shrink-0 items-center justify-between pr-(--ml-space-16) pl-(--ml-space-24)">
          <Brand variant="lockup" height={32} />
          <IconButton icon="close" label={t("shell.close")} variant="ghost" onClick={onClose} />
        </div>
        <nav
          aria-label={t("shell.primaryNav")}
          className="flex flex-col gap-(--ml-space-4) px-(--ml-space-12)"
        >
          {list.map((item) => {
            const on = item.key === active;
            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={onClose}
                aria-current={on ? "page" : undefined}
                className={cx(
                  "flex h-[46px] items-center gap-(--ml-space-12) rounded-(--ml-radius-md) px-(--ml-space-16) no-underline",
                  on
                    ? "t-m-label-strong bg-(--ml-bg-brand-subtle) text-(--ml-text-primary)"
                    : "t-m-label text-(--ml-text-primary) hover:bg-(--ml-bg-subtle)",
                )}
              >
                <Icon
                  name={on ? item.activeIcon : item.icon}
                  size={22}
                  className={on ? "text-(--ml-icon-brand)" : "text-(--ml-icon-secondary)"}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mx-(--ml-space-12) my-(--ml-space-4) h-px bg-(--ml-border-default)" />
        <div className="flex flex-col gap-(--ml-space-4) px-(--ml-space-12)">
          <Link
            href={donorModeHref}
            onClick={onClose}
            aria-current={donorModeActive ? "page" : undefined}
            className={cx(
              "flex h-[46px] items-center gap-(--ml-space-12) rounded-(--ml-radius-md) px-(--ml-space-16) text-(--ml-text-primary) no-underline hover:bg-(--ml-bg-subtle)",
              donorModeActive ? "t-m-label-strong bg-(--ml-bg-brand-subtle)" : "t-m-label",
            )}
          >
            <Icon name="donor" size={22} className="text-(--ml-icon-secondary)" />
            {t("nav.donorMode")}
          </Link>
          {lang && (
            <div className="flex h-[60px] items-center justify-between px-(--ml-space-16)">
              <span className="t-m-label text-(--ml-text-primary)">{t("shell.language")}</span>
              <LanguageSwitch lang={lang} onChange={onLangChange} />
            </div>
          )}
          <button
            type="button"
            onClick={onLocationClick}
            aria-label={`${area}. ${t("shell.changeLocation")}`}
            className="t-m-label flex h-[44px] cursor-pointer items-center gap-(--ml-space-8) rounded-(--ml-radius-md) px-(--ml-space-16) text-left text-(--ml-text-primary) hover:bg-(--ml-bg-subtle)"
          >
            <Icon name="location" size={20} className="text-(--ml-icon-secondary)" />
            {area}
          </button>
        </div>
        <div className="min-h-(--ml-space-24) flex-1" />
        {footer && <div className="px-(--ml-space-12) pb-(--ml-space-16)">{footer}</div>}
      </div>
    </Sheet>
  );
}

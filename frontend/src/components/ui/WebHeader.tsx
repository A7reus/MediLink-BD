"use client";

import Link from "next/link";
import { useState } from "react";
import { Brand } from "@/components/brand/Brand";
import { Icon } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";
import { Avatar } from "./Avatar";
import { IconButton } from "./IconButton";
import { LanguageSwitch, type Lang } from "./LanguageSwitch";
import { LocationPicker } from "./LocationPicker";
import { PATIENT_NAV, type PatientNavItem, type PatientNavKey } from "./patient-nav";
import { Sheet } from "./Sheet";

/**
 * Figma 15:813 "Web Header" — patient desktop header (72px): lockup, primary IA, location,
 * Donor mode entry, language, notifications, profile. Content is capped at 1312px.
 *
 * Breakpoints (handoff 43:14034): ≥1024 full header; 600–1023 compact bar whose menu opens the
 * navigation drawer (`PatientNavDrawer`); <600 hidden (mobile screens use their own app bar
 * + `TabBar`).
 */
export type WebHeaderProps = {
  active: PatientNavKey | null;
  items?: PatientNavItem[];
  area: string;
  onLocationClick?: () => void;
  donorModeHref?: string;
  lang: Lang;
  onLangChange?: (lang: Lang) => void;
  onNotifications?: () => void;
  initials: string;
  profileHref?: string;
  className?: string;
};

export function WebHeader({
  active,
  items = PATIENT_NAV,
  area,
  onLocationClick,
  donorModeHref = "/patient/blood/donor",
  lang,
  onLangChange,
  onNotifications,
  initials,
  profileHref,
  className,
}: WebHeaderProps) {
  const [drawer, setDrawer] = useState(false);
  const primary = items.filter((i) => i.key !== "profile");
  const profile = items.find((i) => i.key === "profile");
  const profileLink = profileHref ?? profile?.href ?? "/patient/profile";
  return (
    <header
      className={cx("hidden border-b border-(--ml-border-default) bg-(--ml-bg-base) sm:block", className)}
    >
      {/* ≥1024: full web header */}
      <div className="mx-auto hidden h-[72px] max-w-[1440px] items-center gap-(--ml-space-24) px-(--ml-space-24) lg:flex xl:gap-(--ml-space-40) xl:px-(--ml-space-64)">
        <Link href={items[0]?.href ?? "/patient"} aria-label="MediLink BD home" className="shrink-0">
          <Brand variant="lockup" height={36} label="" />
        </Link>
        <nav aria-label="Primary" className="flex h-[72px] shrink-0 items-center gap-[28px]">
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
        <LocationPicker area={area} onClick={onLocationClick} className="shrink-0" />
        <Link
          href={donorModeHref}
          className="t-m-label-strong flex h-[36px] shrink-0 items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) border border-(--ml-border-default) px-(--ml-space-12) whitespace-nowrap text-(--ml-text-primary) no-underline hover:bg-(--ml-bg-subtle)"
        >
          <Icon name="donor" size={18} className="text-(--ml-icon-brand)" />
          Donor mode
        </Link>
        <LanguageSwitch lang={lang} onChange={onLangChange} />
        <IconButton icon="notification" label="Notifications" variant="ghost" onClick={onNotifications} />
        <Link
          href={profileLink}
          aria-label="Profile"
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
      <div className="flex h-[64px] items-center gap-(--ml-space-12) px-(--ml-space-16) lg:hidden">
        <IconButton
          icon="menu"
          label="Open navigation"
          variant="ghost"
          aria-expanded={drawer}
          aria-haspopup="dialog"
          onClick={() => setDrawer(true)}
        />
        <Link href={items[0]?.href ?? "/patient"} aria-label="MediLink BD home" className="shrink-0">
          <Brand variant="lockup" height={28} label="" />
        </Link>
        <span className="min-w-0 flex-1" />
        <LanguageSwitch lang={lang} onChange={onLangChange} />
        <IconButton icon="notification" label="Notifications" variant="ghost" onClick={onNotifications} />
        <Link href={profileLink} aria-label="Profile" className="shrink-0">
          <Avatar initials={initials} label="" />
        </Link>
      </div>
      <PatientNavDrawer
        open={drawer}
        onClose={() => setDrawer(false)}
        active={active}
        items={items}
        area={area}
        onLocationClick={onLocationClick}
        donorModeHref={donorModeHref}
      />
    </header>
  );
}

/** Tablet (600–1023) navigation drawer: patient IA + location + Donor mode, opened from the menu. */
export function PatientNavDrawer({
  open,
  onClose,
  active,
  items = PATIENT_NAV,
  area,
  onLocationClick,
  donorModeHref = "/patient/blood/donor",
}: {
  open: boolean;
  onClose: () => void;
  active: PatientNavKey | null;
  items?: PatientNavItem[];
  area: string;
  onLocationClick?: () => void;
  donorModeHref?: string;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Navigation" side="left" className="w-[320px]">
      <nav
        aria-label="Primary"
        className="flex flex-col gap-(--ml-space-2) px-(--ml-space-12) pb-(--ml-space-16)"
      >
        {items.map((item) => {
          const on = item.key === active;
          return (
            <Link
              key={item.key}
              href={item.href}
              onClick={onClose}
              aria-current={on ? "page" : undefined}
              className={cx(
                "flex h-[48px] items-center gap-(--ml-space-12) rounded-(--ml-radius-md) px-(--ml-space-12) no-underline",
                on
                  ? "t-m-body-strong bg-(--ml-bg-brand-subtle) text-(--ml-text-brand-strong)"
                  : "t-m-body text-(--ml-text-primary) hover:bg-(--ml-bg-subtle)",
              )}
            >
              <Icon
                name={on ? item.activeIcon : item.icon}
                size={24}
                className={on ? "text-(--ml-icon-brand)" : "text-(--ml-icon-secondary)"}
              />
              {item.label}
            </Link>
          );
        })}
        <div className="my-(--ml-space-8) h-px bg-(--ml-border-default)" />
        <LocationPicker area={area} onClick={onLocationClick} className="px-(--ml-space-12)" />
        <Link
          href={donorModeHref}
          onClick={onClose}
          className="t-m-body flex h-[48px] items-center gap-(--ml-space-12) rounded-(--ml-radius-md) px-(--ml-space-12) text-(--ml-text-primary) no-underline hover:bg-(--ml-bg-subtle)"
        >
          <Icon name="donor" size={24} className="text-(--ml-icon-brand)" />
          Donor mode
        </Link>
      </nav>
    </Sheet>
  );
}

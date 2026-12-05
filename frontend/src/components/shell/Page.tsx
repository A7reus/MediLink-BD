"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { DemoRoleSwitcher } from "@/components/ui/DemoRoleSwitcher";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { useT, type MessageKey } from "@/i18n";
import { cx } from "@/lib/cx";
import { usePatientShell } from "./PatientShell";

/**
 * Patient page frame: 20px gutters on mobile, 24px from 600px, content capped at 1312px on web
 * (x = 80 at 1440, matching 19:312). Screens render it directly under the shell's `<main>`.
 */
export function PatientPage({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        "mx-auto flex w-full max-w-[1328px] flex-1 flex-col px-(--ml-space-20) sm:px-(--ml-space-24)",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Patient screen title bar. Mobile (< 600): app bar under the safe area with optional back
 * button, `<h1>` and the dashed demo role chip (as in 28:5690 / 28:6212). From 600 the shell
 * header carries navigation, so only the heading (web scale from 1024) remains.
 */
export function PatientPageHeader({
  title,
  backHref,
  actions,
  large = false,
  roleSwitcher = true,
  className,
}: {
  title: ReactNode;
  /** Shows a back button (mobile) that goes to this route, or history back when "history". */
  backHref?: string | "history";
  actions?: ReactNode;
  /** Mobile/H1 (24px) title for top-level tab screens such as U06 Orders (28:4569). */
  large?: boolean;
  /** Hide the mobile demo role chip (screens that show a plain DEMO tag instead, e.g. 28:3763). */
  roleSwitcher?: boolean;
  className?: string;
}) {
  const t = useT();
  const router = useRouter();
  const shell = usePatientShell();
  return (
    <div
      className={cx(
        "flex min-h-[44px] items-center gap-(--ml-space-8) pt-(--ml-safe-area-top) pb-(--ml-space-16) sm:pt-(--ml-space-24) lg:pt-(--ml-space-40) lg:pb-(--ml-space-24)",
        className,
      )}
    >
      {backHref && (
        <IconButton
          icon="back"
          label={t("shell.back")}
          variant="ghost"
          className="-ml-[10px]"
          onClick={() => (backHref === "history" ? router.back() : router.push(backHref))}
        />
      )}
      {/* Figma app bar: back arrow at x=20, title at x=56 (12px after the 24px icon). */}
      <h1
        className={cx(
          large ? "t-m-h1 lg:t-d-h1" : "t-m-h2 lg:t-d-h1",
          "m-0 min-w-0 flex-1 text-(--ml-text-primary)",
          backHref && "-ml-[6px] lg:ml-0",
        )}
      >
        {title}
      </h1>
      {actions}
      {roleSwitcher && (
        <DemoRoleSwitcher role="patient" size="mini" hrefs={shell?.roleHrefs} className="sm:hidden" />
      )}
    </div>
  );
}

/** Staff page frame: 24px padding (16 below 600), as in 29:1770 / 32:5656. */
export function StaffPage({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        "flex w-full flex-1 flex-col gap-(--ml-space-16) p-(--ml-space-16) sm:p-(--ml-space-24)",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Neutral "screen in progress" block used by routes whose screen is not built yet. */
export function ScreenInProgress({ testId, className }: { testId: string; className?: string }) {
  const t = useT();
  return (
    <section
      data-testid={testId}
      className={cx(
        "flex w-full justify-center rounded-(--ml-radius-lg) border border-dashed border-(--ml-border-default) bg-(--ml-bg-base)",
        className,
      )}
    >
      <EmptyState title={t("screen.inProgressTitle")} illustration={null}>
        {t("screen.inProgressBody")}
      </EmptyState>
    </section>
  );
}

/** Placeholder patient route: translated `<h1>` + in-progress block. */
export function PatientPlaceholder({ titleKey, testId }: { titleKey: MessageKey; testId: string }) {
  const t = useT();
  return (
    <PatientPage>
      <PatientPageHeader title={t(titleKey)} />
      <ScreenInProgress testId={testId} />
    </PatientPage>
  );
}

/** Placeholder staff route: the `<h1>` is the top-bar title; content is the in-progress block. */
export function StaffPlaceholder({ testId }: { testId: string }) {
  return (
    <StaffPage>
      <ScreenInProgress testId={testId} />
    </StaffPage>
  );
}

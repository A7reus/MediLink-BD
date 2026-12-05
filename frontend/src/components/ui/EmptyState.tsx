/* eslint-disable @next/next/no-img-element -- static exported Figma illustration */
import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/** Figma 17:1381 "Empty State" — purposeful illustration (240×180) + title + body + recovery actions. */
export type EmptyStateProps = {
  title: ReactNode;
  children?: ReactNode;
  /** Illustration file name in /public/illustrations (without extension), or null for none. */
  illustration?: "search-empty" | "no-donor-match" | "home-health-access" | "donation-recognition" | null;
  actions?: ReactNode;
  className?: string;
};

export function EmptyState({
  title,
  children,
  illustration = "search-empty",
  actions,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cx(
        "flex w-full max-w-[358px] flex-col items-center gap-(--ml-space-12) px-(--ml-space-16) py-(--ml-space-24) text-center",
        className,
      )}
    >
      {illustration && (
        <img
          src={`/illustrations/${illustration}.svg`}
          width={240}
          height={180}
          alt=""
          className="h-[180px] w-[240px]"
        />
      )}
      <h2 className="t-m-h3 m-0 w-full text-(--ml-text-primary)">{title}</h2>
      {children && <div className="t-m-body w-full text-(--ml-text-secondary)">{children}</div>}
      {actions && <div className="flex flex-wrap justify-center gap-(--ml-space-8)">{actions}</div>}
    </div>
  );
}

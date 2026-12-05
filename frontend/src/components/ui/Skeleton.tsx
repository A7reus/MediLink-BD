import { cx } from "@/lib/cx";

/** Figma 17:1338 "Skeleton Card" — loading placeholder matching Pharmacy Card geometry. */
export function SkeletonCard({ className, label = "Loading" }: { className?: string; label?: string }) {
  const bar = "rounded-(--ml-radius-xs) bg-(--ml-bg-muted) motion-safe:animate-pulse";
  return (
    <div
      role="status"
      aria-label={label}
      className={cx(
        "flex w-full flex-col gap-[10px] rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-16)",
        className,
      )}
    >
      <div className="flex items-start gap-(--ml-space-12)">
        <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-8)">
          <span className={cx(bar, "h-[14px] w-[180px] max-w-full")} />
          <span className={cx(bar, "h-[10px] w-[120px]")} />
        </div>
        <span className={cx(bar, "h-[14px] w-[40px]")} />
      </div>
      <span className="h-[30px] w-full rounded-(--ml-radius-sm) bg-(--ml-bg-subtle) motion-safe:animate-pulse" />
      <span className={cx(bar, "h-[10px] w-[220px] max-w-full")} />
    </div>
  );
}

/** Generic skeleton bar for custom loading layouts. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        "block h-[14px] rounded-(--ml-radius-xs) bg-(--ml-bg-muted) motion-safe:animate-pulse",
        className,
      )}
    />
  );
}

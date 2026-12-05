import { Icon } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/**
 * Figma 14:689 "Upload" — prescription upload placeholder. The prototype never accepts real
 * files: activating the Empty state calls `onSelect` so the caller can attach a demo file.
 */
export type UploadProps = {
  state?: "empty" | "uploaded";
  title?: string;
  description?: string;
  onSelect?: () => void;
  className?: string;
};

export function Upload({ state = "empty", title, description, onSelect, className }: UploadProps) {
  const uploaded = state === "uploaded";
  const content = (
    <>
      <span className="flex size-[40px] shrink-0 items-center justify-center rounded-(--ml-radius-md) border border-(--ml-border-default) bg-(--ml-bg-base)">
        <Icon name={uploaded ? "prescription" : "upload"} size={20} className="text-(--ml-icon-brand)" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2) text-left">
        <span className="t-m-body-strong text-(--ml-text-primary)">
          {title ?? (uploaded ? "prescription-demo.jpg" : "Add prescription photo (demo placeholder)")}
        </span>
        <span className="t-m-caption text-(--ml-text-secondary)">
          {description ??
            (uploaded ? "Uploaded · awaiting pharmacist review" : "JPG or PNG · no real patient files")}
        </span>
      </span>
    </>
  );
  const base =
    "flex w-full items-center gap-(--ml-space-12) rounded-(--ml-radius-lg) border p-(--ml-space-16)";
  if (uploaded) {
    return (
      <div className={cx(base, "border-(--ml-border-default) bg-(--ml-bg-base)", className)} role="status">
        {content}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cx(
        base,
        "cursor-pointer border-dashed border-(--ml-border-strong) bg-(--ml-bg-subtle) hover:bg-(--ml-bg-muted)",
        className,
      )}
    >
      {content}
    </button>
  );
}

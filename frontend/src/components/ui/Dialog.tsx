"use client";

import { useId, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";
import { DURATION, usePresence } from "@/lib/motion";
import { Button, type ButtonVariant } from "./Button";
import { useModal } from "./useModal";

/**
 * Figma 17:1408 "Dialog" — confirmation dialog for final/irreversible actions (400px, 24px pad,
 * radius 12, Elevation/2). Modal: role="dialog", aria-modal, focus trap, Escape closes,
 * focus returns to the opener, body scroll is locked.
 */
export type DialogTone = "critical" | "warning" | "info" | "success";

const TONE: Record<DialogTone, { box: string; icon: IconName }> = {
  critical: { box: "bg-(--ml-status-critical-bg) text-(--ml-status-critical-fg)", icon: "alert" },
  warning: { box: "bg-(--ml-status-warning-bg) text-(--ml-status-warning-fg)", icon: "alert" },
  info: { box: "bg-(--ml-status-info-bg) text-(--ml-status-info-fg)", icon: "info" },
  success: { box: "bg-(--ml-status-success-bg) text-(--ml-status-success-fg)", icon: "check" },
};

export type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children?: ReactNode;
  tone?: DialogTone | null;
  /** Footer actions. Use `ConfirmDialog` for the standard Cancel / Confirm pair. */
  actions?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** "alertdialog" for confirmations that need an explicit answer. */
  role?: "dialog" | "alertdialog";
  className?: string;
};

/** Visual dialog surface (no portal / behaviour). Used by `Dialog` and the showcase. */
export function DialogPanel({
  title,
  children,
  tone = "critical",
  actions,
  titleId,
  bodyId,
  className,
}: Pick<DialogProps, "title" | "children" | "tone" | "actions" | "className"> & {
  titleId?: string;
  bodyId?: string;
}) {
  const t = tone ? TONE[tone] : null;
  return (
    <div
      className={cx(
        "shadow-ml-2 flex w-[400px] max-w-full flex-col gap-(--ml-space-16) rounded-(--ml-radius-lg) bg-(--ml-bg-base) p-(--ml-space-24)",
        className,
      )}
    >
      <div className="flex items-start gap-(--ml-space-12)">
        {t && (
          <span
            className={cx(
              "flex size-[40px] shrink-0 items-center justify-center rounded-(--ml-radius-md)",
              t.box,
            )}
          >
            <Icon name={t.icon} size={20} />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-4)">
          <h2 id={titleId} className="t-d-h3 m-0 text-(--ml-text-primary)">
            {title}
          </h2>
          {children && (
            <div id={bodyId} className="t-d-body text-(--ml-text-secondary)">
              {children}
            </div>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap justify-end gap-(--ml-space-8)">{actions}</div>}
    </div>
  );
}

export function Dialog({
  open,
  onClose,
  title,
  children,
  tone = "critical",
  actions,
  initialFocusRef,
  role = "dialog",
  className,
}: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useModal(open, onClose, ref, initialFocusRef);
  // Exit animation: kept mounted but inert; focus is already back on the opener.
  const presence = usePresence(open, DURATION.dialogExit);
  if (!presence.present || typeof document === "undefined") return null;
  const closing = presence.state === "closed";
  return createPortal(
    <div
      className={cx(
        "fixed inset-0 z-50 flex items-center justify-center p-(--ml-space-16)",
        closing && "pointer-events-none",
      )}
      data-state={presence.state}
      inert={closing}
      aria-hidden={closing || undefined}
    >
      <div
        className="absolute inset-0 bg-(--ml-bg-inverse)/40"
        aria-hidden
        data-motion="scrim"
        data-state={presence.state}
        onClick={closing ? undefined : onClose}
      />
      <div
        ref={ref}
        role={role}
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={children ? `${id}-body` : undefined}
        tabIndex={-1}
        data-motion="dialog"
        data-state={presence.state}
        className="relative outline-none"
      >
        <DialogPanel
          title={title}
          tone={tone}
          actions={actions}
          titleId={`${id}-title`}
          bodyId={`${id}-body`}
          className={className}
        >
          {children}
        </DialogPanel>
      </div>
    </div>,
    document.body,
  );
}

export type ConfirmDialogProps = Omit<DialogProps, "actions" | "role"> & {
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  confirmIcon?: IconName;
  confirmVariant?: ButtonVariant;
  loading?: boolean;
};

/** Cancel + Confirm (Button/Compact) dialog. Focus starts on Cancel (safe default). */
export function ConfirmDialog({
  confirmLabel,
  cancelLabel = "Cancel",
  onConfirm,
  confirmIcon = "check",
  confirmVariant = "primary",
  loading,
  onClose,
  ...rest
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <Dialog
      {...rest}
      onClose={onClose}
      role="alertdialog"
      initialFocusRef={cancelRef}
      actions={
        <>
          <Button ref={cancelRef} variant="secondary" size="compact" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            variant={confirmVariant}
            size="compact"
            icon={confirmIcon}
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}

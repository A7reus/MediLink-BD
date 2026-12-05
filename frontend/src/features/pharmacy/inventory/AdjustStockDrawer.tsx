"use client";

import { useId, useMemo, useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Button } from "@/components/ui/Button";
import { Field, SelectField } from "@/components/ui/Field";
import { IconButton } from "@/components/ui/IconButton";
import { Sheet } from "@/components/ui/Sheet";
import { isSellable } from "@/domain/medicine/stock";
import { MY_PHARMACY_ID } from "@/mock/seed";
import { formatNumber, localizeDigits, type MessageKey, useLocale, useT } from "@/i18n";
import { medicineName, unitLabel } from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { useNow } from "@/store/DemoProvider";
import { useDemoState } from "@/store/demo-store";
import { useApi } from "@/store/use-api";
import { HintRow, timeLabel } from "../shared";
import { activeHolds, batchHistory, type InventoryRow } from "./inventory-model";

const REASONS = ["damaged", "recount", "expired", "returned", "received"] as const;
type Reason = (typeof REASONS)[number];

/** Figma 30:2731 — 440px right drawer: tiles, change stepper, reason, note, hold rule, history. */
export function AdjustStockDrawer({
  row,
  onClose,
  onSaved,
}: {
  row: InventoryRow;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const state = useDemoState();
  const now = useNow(30_000);
  const api = useApi();
  const id = useId();
  const [delta, setDelta] = useState(0);
  const [draft, setDraft] = useState("0");
  const [reason, setReason] = useState<Reason | "">("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);

  const v = row.variant;
  const b = row.batch;
  const n = (x: number) => formatNumber(x, locale);
  const unitOne = unitLabel(v.unit, 1, locale);
  const holds = activeHolds(state, MY_PHARMACY_ID, v.id);
  const sellable = isSellable(b, now);
  const newOnHand = row.onHand + delta;
  const newAvailable = sellable ? Math.max(0, newOnHand - row.reserved) : 0;
  const history = useMemo(() => batchHistory(state, now, b.id), [state, now, b.id]);
  const owner = state.account.owner;

  const localError =
    newOnHand < 0
      ? t("adj.err.negative")
      : sellable && newOnHand < row.reserved
        ? t("adj.err.reserved", { n: row.reserved })
        : null;

  const setValue = (x: number) => {
    setDelta(x);
    setDraft(String(x));
    setError(null);
  };

  const save = async () => {
    if (delta === 0) return setError(t("adj.err.zero"));
    if (localError) return setError(localError);
    if (!reason) {
      setReasonError(t("adj.err.reason"));
      return;
    }
    setBusy(true);
    const label = t(`adj.reason.${reason}` as MessageKey);
    const res = await api.adjustStock({
      batchId: b.id,
      newOnHand,
      reason: note.trim() ? `${label} — ${note.trim()}` : label,
    });
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    onSaved(t("adj.saved", { batch: b.batchNo, from: row.onHand, to: newOnHand }));
  };

  const dayLabel = (at: number) => {
    const d = new Date(at);
    const today = new Date(now);
    const y = new Date(now - 86_400_000);
    if (d.toDateString() === today.toDateString())
      return t("adj.hist.today", { time: timeLabel(at, locale).replace(/ (am|pm)$/, "") });
    if (d.toDateString() === y.toDateString()) return t("adj.hist.yesterday");
    return localizeDigits(d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }), locale);
  };

  const stepBtn =
    "flex size-[46px] cursor-pointer items-center justify-center text-(--ml-icon-primary) hover:bg-(--ml-bg-staff-subtle) disabled:cursor-not-allowed disabled:text-(--ml-icon-disabled)";

  return (
    <Sheet open onClose={onClose} title={t("adj.title")} hideHeader side="right" className="w-[440px]">
      <div
        data-testid="adjust-drawer"
        data-density="compact"
        className="flex min-h-full flex-col gap-(--ml-space-16) px-(--ml-space-24) pt-(--ml-space-16) pb-(--ml-space-20)"
      >
        <div className="flex items-start gap-(--ml-space-12)">
          <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
            <Breadcrumbs
              className="[&_*]:t-s-caption"
              items={[
                { label: t("adj.crumbInventory"), href: "/pharmacy/inventory/" },
                { label: medicineName(v, locale) },
                { label: b.batchNo },
              ]}
            />
            <p aria-hidden className="t-s-page-title m-0 text-(--ml-text-primary)">
              {t("adj.title")}
            </p>
            <p className="t-s-caption m-0 text-(--ml-text-secondary)">
              {t("adj.subtitle", { name: medicineName(v, locale), unit: unitOne, batch: b.batchNo })}
            </p>
          </div>
          <IconButton icon="close" label={t("adj.close")} variant="ghost" size="compact" onClick={onClose} />
        </div>

        <dl className="m-0 grid grid-cols-3 gap-(--ml-space-8)">
          {(
            [
              ["adj.onHand", row.onHand],
              ["adj.reserved", row.reserved],
              ["adj.available", row.available],
            ] as const
          ).map(([k, val]) => (
            <div
              key={k}
              className="flex flex-col rounded-(--ml-radius-md) bg-(--ml-bg-staff) px-(--ml-space-12) py-(--ml-space-8)"
            >
              <dt className="t-s-caption text-(--ml-text-secondary)">{t(k)}</dt>
              <dd className="t-s-numeric-large m-0 text-(--ml-text-primary)">{n(val)}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-col gap-(--ml-space-4)">
          <label htmlFor={`${id}-delta`} className="t-s-label text-(--ml-text-primary)">
            {t("adj.changeBy")}
          </label>
          <div className="flex items-center gap-(--ml-space-12)">
            <div className="flex h-[48px] shrink-0 items-stretch overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-strong)">
              <button
                type="button"
                aria-label={t("adj.decrease")}
                className={stepBtn}
                disabled={newOnHand <= 0}
                onClick={() => setValue(delta - 1)}
              >
                <Icon name="minus" size={20} />
              </button>
              <span className="flex w-[96px] flex-col items-center justify-center border-x border-(--ml-border-default)">
                <input
                  id={`${id}-delta`}
                  inputMode="numeric"
                  value={draft === "0" ? "0" : localizeDigits(draft.replace(/^-/, "−"), locale)}
                  aria-describedby={`${id}-preview ${id}-err`}
                  aria-invalid={!!(error || localError) || undefined}
                  onChange={(e) => {
                    const raw = e.target.value
                      .replace(/[−–]/g, "-")
                      .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
                    setDraft(raw);
                    const x = Number(raw);
                    if (/^-?\d+$/.test(raw) && Number.isSafeInteger(x)) {
                      setDelta(x);
                      setError(null);
                    }
                  }}
                  onBlur={() => setDraft(String(delta))}
                  className="t-s-numeric w-full bg-transparent text-center text-[18px] leading-[24px] font-semibold text-(--ml-text-primary) outline-none"
                />
                <span className="t-s-caption text-(--ml-text-secondary)">{unitLabel(v.unit, 2, locale)}</span>
              </span>
              <button
                type="button"
                aria-label={t("adj.increase")}
                className={stepBtn}
                onClick={() => setValue(delta + 1)}
              >
                <Icon name="plus" size={20} />
              </button>
            </div>
            <p id={`${id}-preview`} aria-live="polite" className="t-s-table m-0 text-(--ml-text-primary)">
              {t("adj.preview", { onHand: newOnHand, available: newAvailable })}
            </p>
          </div>
        </div>

        <SelectField
          label={t("adj.reason")}
          placeholder={t("adj.reasonPlaceholder")}
          value={reason}
          required
          error={reasonError ?? undefined}
          onChange={(e) => {
            setReason(e.target.value as Reason);
            setReasonError(null);
          }}
        >
          {REASONS.map((r) => (
            <option key={r} value={r}>
              {t(`adj.reason.${r}` as MessageKey)}
            </option>
          ))}
        </SelectField>

        <Field
          label={t("adj.note")}
          placeholder={t("adj.notePlaceholder")}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          helper={t("adj.noteHelp")}
        />

        <HintRow icon="info" tone="muted">
          {holds.length
            ? t("adj.ruleHeld", { n: row.reserved, orders: holds.map((h) => h.orderId).join(", ") })
            : t("adj.rule")}
        </HintRow>

        <p
          id={`${id}-err`}
          role="alert"
          className={cx("t-s-table m-0 text-(--ml-status-critical-fg)", !(error || localError) && "sr-only")}
        >
          {error ?? localError ?? ""}
        </p>

        <section aria-labelledby={`${id}-hist`} className="flex flex-col">
          <h3
            id={`${id}-hist`}
            className="t-s-label m-0 border-b border-(--ml-border-default) pb-(--ml-space-8) text-(--ml-text-primary)"
          >
            {t("adj.history", { batch: b.batchNo })}
          </h3>
          {history.length === 0 && (
            <p className="t-s-caption m-0 py-(--ml-space-12) text-(--ml-text-secondary)">
              {t("adj.historyEmpty")}
            </p>
          )}
          <ul className="m-0 list-none p-0">
            {history.map((h) => (
              <li
                key={h.id}
                className="flex gap-(--ml-space-12) border-b border-(--ml-border-default) py-(--ml-space-12)"
              >
                <span className="t-s-caption w-[82px] shrink-0 text-(--ml-text-secondary)">
                  {dayLabel(h.at)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="t-s-table text-(--ml-text-primary)">
                    {h.kind === "reserve" ? t("adj.hist.reserved", { id: h.title }) : h.title}
                  </span>
                  <span className="t-s-caption text-(--ml-text-secondary)">
                    {h.source === "manual"
                      ? owner.replace(/^(\S+)\s+(\S).*$/, "$1 $2.")
                      : t(`adj.hist.src.${h.source}` as MessageKey)}
                  </span>
                </span>
                <span
                  className={cx(
                    "t-s-numeric shrink-0",
                    h.kind === "adjust" && h.delta > 0
                      ? "text-(--ml-status-success-fg)"
                      : "text-(--ml-text-primary)",
                  )}
                >
                  {h.kind === "reserve"
                    ? `R +${n(h.delta)}`
                    : `${h.delta > 0 ? "+" : "−"}${n(Math.abs(h.delta))}`}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-auto flex justify-end gap-(--ml-space-8) pt-(--ml-space-16)">
          <Button variant="secondary" size="compact" onClick={onClose}>
            {t("adj.cancel")}
          </Button>
          <Button size="compact" icon="check" loading={busy} onClick={save}>
            {t("adj.save")}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

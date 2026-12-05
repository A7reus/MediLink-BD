"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Brand } from "@/components/brand/Brand";
import { Icon, type IconName } from "@/components/icons/Icon";
import { PatientPage, PatientPageHeader } from "@/components/shell/Page";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { LanguageSwitch } from "@/components/ui/LanguageSwitch";
import { Sheet } from "@/components/ui/Sheet";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { Toggle } from "@/components/ui/Toggle";
import { useFlashOnChange } from "@/components/ui/motion";
import { isActive } from "@/domain/medicine/orders";
import type { DemoState, Donor } from "@/domain/types";
import { formatNumber, useLocale, useSetLocale, useT, type MessageKey } from "@/i18n";
import { areaLabel } from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { useMediaQuery, WEB_QUERY } from "@/lib/use-media-query";
import { useDemoState, useDemoStore, useDispatch, useHydrated } from "@/store/demo-store";
import { longDate, pluralKey, shortDate, withoutDemo } from "../donor/format";
import { useFlash } from "../donor/useFlash";

export type ProfileSection = "profile" | "privacy" | "language" | "recognition" | "help";
const SECTIONS: ProfileSection[] = ["profile", "privacy", "language", "recognition", "help"];
const DONOR_HREF = "/patient/donor/";
const ORDERS_HREF = "/patient/orders/";

/** Badge milestones (facility-confirmed donations). */
const MILESTONES = [
  { key: "first", count: 1 },
  { key: "two", count: 2 },
  { key: "five", count: 5 },
] as const;

/**
 * U10 profile. Mobile 28:6999 (default) / 28:7041 (reset sheet); web 28:7427 (recognition
 * section) / 28:7519 (reset dialog). Web sections are addressable with `?section=`.
 */
export function ProfileScreen() {
  const t = useT();
  const hydrated = useHydrated();
  const state = useDemoState();
  const params = useSearchParams();
  const router = useRouter();
  const web = useMediaQuery(WEB_QUERY);
  const flash = useFlash();
  const reset = useDemoStore((s) => s.reset);

  const requested = params.get("section") as ProfileSection | null;
  const section: ProfileSection = requested && SECTIONS.includes(requested) ? requested : "profile";
  const [resetOpen, setResetOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [certOpen, setCertOpen] = useState(false);

  const me = state.donors.find((d) => d.id === state.profile.donorId);

  const doReset = () => {
    reset();
    setResetOpen(false);
    // Locale is part of the seeded profile, so the toast follows the restored language (EN).
    flash.show(t("profile.resetDone"));
  };

  const go = (s: ProfileSection) =>
    router.replace(s === "profile" ? "/patient/profile/" : `/patient/profile/?section=${s}`, {
      scroll: false,
    });

  const webTitle = t(
    section === "recognition"
      ? "profile.recognition"
      : section === "privacy"
        ? "profile.privacy"
        : section === "language"
          ? "profile.language"
          : section === "help"
            ? "profile.helpTitle"
            : "profile.title",
  );

  if (!hydrated || !me) {
    return (
      <PatientPage className="lg:max-w-[1248px]">
        <div data-testid="screen-patient-profile" className="pb-(--ml-space-32)">
          <PatientPageHeader title={t("profile.title")} />
          <div className="flex flex-col gap-(--ml-space-16)">
            <SkeletonCard className="h-[76px] w-full" />
            <SkeletonCard className="h-[300px] w-full" />
          </div>
        </div>
      </PatientPage>
    );
  }

  return (
    <PatientPage className="lg:max-w-[1248px]">
      <div
        data-testid="screen-patient-profile"
        data-section={section}
        className="flex flex-col pb-(--ml-space-32) lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-x-(--ml-space-32) lg:pt-(--ml-space-32) lg:pb-(--ml-space-48)"
      >
        <ProfileNav section={section} onSelect={go} />

        <div className="flex min-w-0 flex-col">
          <PatientPageHeader
            title={
              <>
                <span className="lg:hidden">{t("profile.title")}</span>
                <span className="hidden lg:inline">{webTitle}</span>
              </>
            }
            actions={
              section === "recognition" ? (
                <PrivacyChip
                  publicOn={state.profile.privacy.publicRecognition}
                  className="hidden lg:inline-flex lg:translate-y-[13px]"
                />
              ) : undefined
            }
            className="pb-(--ml-space-12)! lg:min-h-0! lg:pt-0! lg:pb-(--ml-space-4)!"
          />

          {/* ---------------------------------------------------------- mobile / tablet (< 1024) */}
          <div className="flex flex-col gap-(--ml-space-20) lg:hidden">
            <ProfileCard state={state} onEdit={() => setEditOpen(true)} />
            <Group
              title={t("profile.recognition")}
              aside={<PrivacyChip publicOn={state.profile.privacy.publicRecognition} />}
            >
              <RecognitionCardMobile donor={me} onCertificate={() => setCertOpen(true)} />
            </Group>
            <Group title={t("profile.shortcuts")}>
              <Shortcuts state={state} donor={me} />
            </Group>
            <Group title={t("profile.privacyTitle")}>
              <PrivacyCard state={state} donor={me} />
            </Group>
            <Group title={t("profile.language")}>
              <LanguageCard />
            </Group>
            <Group title={t("profile.help")}>
              <HelpRows onReset={() => setResetOpen(true)} />
            </Group>
          </div>

          {/* ---------------------------------------------------------- web (≥ 1024) */}
          <div className="hidden flex-col gap-(--ml-space-20) lg:flex">
            {section === "recognition" && (
              <RecognitionWeb donor={me} state={state} onReset={() => setResetOpen(true)} />
            )}
            {section === "profile" && (
              <>
                <p className="t-d-body m-0 text-(--ml-text-secondary)">{t("profile.detailsIntro")}</p>
                <DetailsCard state={state} onEdit={() => setEditOpen(true)} />
                <Shortcuts state={state} donor={me} />
                <ResetCard onReset={() => setResetOpen(true)} />
              </>
            )}
            {section === "privacy" && <PrivacyCard state={state} donor={me} web />}
            {section === "language" && <LanguageCard />}
            {section === "help" && (
              <>
                <HelpRows onReset={() => setResetOpen(true)} hideReset />
                <ResetCard onReset={() => setResetOpen(true)} />
              </>
            )}
          </div>
        </div>
      </div>

      {web ? (
        <ConfirmDialog
          open={resetOpen}
          onClose={() => setResetOpen(false)}
          title={t("profile.resetTitle")}
          tone={null}
          confirmLabel={t("profile.reset")}
          cancelLabel={t("profile.resetCancel")}
          confirmIcon="refresh"
          confirmVariant="danger"
          onConfirm={doReset}
          className="w-[440px]"
        >
          {t("profile.resetBody")}
        </ConfirmDialog>
      ) : (
        <ResetSheet open={resetOpen} onClose={() => setResetOpen(false)} onConfirm={doReset} />
      )}
      <EditSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={() => flash.show(t("profile.saved"))}
      />
      <CertificateSheet open={certOpen} onClose={() => setCertOpen(false)} donor={me} />
      {flash.region}
    </PatientPage>
  );
}

// ---------------------------------------------------------------- shared pieces

function Group({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-(--ml-space-8)">
      <div className="flex min-h-[24px] items-center justify-between gap-(--ml-space-8)">
        <h2 className="t-m-label-strong m-0 text-(--ml-text-secondary)">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        "rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base)",
        className,
      )}
    >
      {children}
    </div>
  );
}

function PrivacyChip({ publicOn, className }: { publicOn: boolean; className?: string }) {
  const t = useT();
  return (
    <span
      className={cx(
        "t-m-caption-strong inline-flex items-center gap-[6px] rounded-(--ml-radius-xs) bg-(--ml-bg-muted) px-(--ml-space-8) py-[3px] text-(--ml-text-secondary)",
        className,
      )}
    >
      <Icon name={publicOn ? "eye" : "clock"} size={14} />
      {t(publicOn ? "profile.public" : "profile.private")}
    </span>
  );
}

function ProfileCard({ state, onEdit }: { state: DemoState; onEdit: () => void }) {
  const t = useT();
  const locale = useLocale();
  const p = state.profile;
  return (
    <Card className="flex items-center gap-(--ml-space-12) px-(--ml-space-16) py-(--ml-space-16)">
      <Avatar initials={p.initials} className="size-[36px]" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="t-m-body-strong m-0 text-(--ml-text-primary)">
          {t("profile.demoName", { name: p.name })}
        </p>
        <p className="t-m-caption m-0 text-(--ml-text-secondary)">
          {t("profile.areaLanguage", {
            area: areaLabel(p.area, locale),
            language: t(`profile.languageName.${p.locale}` as MessageKey),
          })}
        </p>
      </div>
      <Button variant="quiet" size="compact" icon="edit" onClick={onEdit}>
        {t("profile.edit")}
      </Button>
    </Card>
  );
}

function DetailsCard({ state, onEdit }: { state: DemoState; onEdit: () => void }) {
  const t = useT();
  const locale = useLocale();
  const p = state.profile;
  const rows: [MessageKey, string][] = [
    ["profile.name", p.name],
    ["profile.phone", p.phone],
    ["profile.area", areaLabel(p.area, locale)],
    ["profile.address", p.address],
  ];
  return (
    <Card className="flex flex-col gap-(--ml-space-16) p-(--ml-space-24)">
      <div className="flex items-center gap-(--ml-space-12)">
        <Avatar initials={p.initials} />
        <h2 className="t-d-h3 m-0 min-w-0 flex-1 text-(--ml-text-primary)">{t("profile.detailsTitle")}</h2>
        <Button variant="secondary" size="compact" icon="edit" onClick={onEdit}>
          {t("profile.edit")}
        </Button>
      </div>
      <dl className="m-0 grid grid-cols-2 gap-x-(--ml-space-24) gap-y-(--ml-space-16)">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-col gap-(--ml-space-2)">
            <dt className="t-m-caption text-(--ml-text-secondary)">{t(k)}</dt>
            <dd className="t-d-body m-0 text-(--ml-text-primary)">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function confirmed(donor: Donor) {
  return [...donor.history].sort((a, b) => a.date.localeCompare(b.date));
}

function RecognitionCardMobile({ donor, onCertificate }: { donor: Donor; onCertificate: () => void }) {
  const t = useT();
  const locale = useLocale();
  const list = confirmed(donor);
  // Recognition changes (a facility confirms a donation) get a quiet highlight, nothing more.
  const pointsFlash = useFlashOnChange(donor.recognition.points, { enabled: useHydrated() });
  return (
    <Card className="flex flex-col gap-(--ml-space-12) p-(--ml-space-16)">
      <div className="flex items-baseline justify-between gap-(--ml-space-8)">
        <p
          className="t-m-h2 m-0 rounded-(--ml-radius-sm) text-(--ml-text-primary)"
          data-testid="recognition-points"
          {...pointsFlash}
        >
          {t("profile.points", { n: donor.recognition.points })}
        </p>
        <span className="t-m-caption text-(--ml-text-secondary)">{t("profile.nonRedeemable")}</span>
      </div>
      <ul className="m-0 grid list-none grid-cols-3 gap-(--ml-space-8) p-0">
        {MILESTONES.map((m) => {
          const earned = list[m.count - 1];
          const toGo = m.count - list.length;
          return (
            <li
              key={m.key}
              data-earned={earned ? "" : undefined}
              className={cx(
                "ml-select flex flex-col gap-(--ml-space-4) rounded-(--ml-radius-md) border p-(--ml-space-12)",
                earned
                  ? "border-(--ml-border-default) bg-(--ml-bg-base)"
                  : "border-dashed border-(--ml-border-default) bg-(--ml-bg-subtle)",
              )}
            >
              <BadgeIcon earned={!!earned} size={36} />
              <span
                className={cx(
                  "t-m-label-strong mt-(--ml-space-4)",
                  earned ? "text-(--ml-text-primary)" : "text-(--ml-text-secondary)",
                )}
              >
                {t(`profile.badge.${m.key}` as MessageKey)}
              </span>
              <span className="t-m-caption text-(--ml-text-secondary)">
                {earned
                  ? t("profile.badge.confirmedOn", { date: shortDate(earned.date, locale) })
                  : t(`profile.badge.toGo.${pluralKey(toGo)}` as MessageKey, { n: toGo })}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("profile.recognitionNote")}</p>
      <Button variant="secondary" size="compact" icon="receipt" fullWidth onClick={onCertificate}>
        {t("profile.viewCertificate")}
      </Button>
    </Card>
  );
}

function BadgeIcon({ earned, size }: { earned: boolean; size: 36 | 44 }) {
  return (
    <span
      aria-hidden
      className={cx(
        "flex shrink-0 items-center justify-center rounded-(--ml-radius-full)",
        size === 36 ? "size-[36px]" : "size-[44px]",
        earned ? "bg-(--ml-amber-100)" : "bg-(--ml-bg-muted)",
      )}
    >
      <Icon
        name="recognition"
        size={size === 36 ? 18 : 22}
        className={earned ? "text-(--ml-accent-recognition)" : "text-(--ml-icon-disabled)"}
      />
    </span>
  );
}

function RowLink({
  icon,
  title,
  meta,
  href,
  onClick,
}: {
  icon: IconName;
  title: string;
  meta?: string;
  href?: string;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <Icon name={icon} size={20} className="shrink-0 text-(--ml-icon-secondary)" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-m-label text-(--ml-text-primary)">{title}</span>
        {meta && <span className="t-m-caption text-(--ml-text-secondary)">{meta}</span>}
      </span>
      <Icon name="chevron-right" size={16} className="shrink-0 text-(--ml-icon-secondary)" />
    </>
  );
  const cls =
    "flex min-h-[48px] w-full cursor-pointer items-center gap-(--ml-space-12) bg-transparent px-(--ml-space-16) py-[14px] text-left no-underline hover:bg-(--ml-bg-subtle)";
  return (
    <li className="border-t border-(--ml-border-default) first:border-t-0">
      {href ? (
        <Link href={href} className={cls}>
          {inner}
        </Link>
      ) : (
        <button type="button" className={cls} onClick={onClick}>
          {inner}
        </button>
      )}
    </li>
  );
}

function Shortcuts({ state, donor }: { state: DemoState; donor: Donor }) {
  const t = useT();
  const counts = useMemo(() => {
    const mine = state.orders.filter((o) => o.customer === "me");
    return {
      active: mine.filter(isActive).length,
      completed: mine.filter((o) => o.status === "completed").length,
    };
  }, [state.orders]);
  const donorMeta = !donor.optedIn
    ? t("profile.donorOff")
    : t(donor.available ? "profile.donorAvailable" : "profile.donorPaused", { group: donor.group });
  return (
    <Card className="overflow-hidden">
      <ul className="m-0 list-none p-0">
        <RowLink
          icon="order"
          title={t("profile.orderHistory")}
          meta={t("profile.orderMeta", counts)}
          href={ORDERS_HREF}
        />
        <RowLink icon="donor" title={t("profile.donorDashboard")} meta={donorMeta} href={DONOR_HREF} />
      </ul>
    </Card>
  );
}

function usePrivacyActions(donor: Donor) {
  const dispatch = useDispatch();
  return {
    setVolunteer: (on: boolean) => {
      dispatch({ type: "profile/update", patch: { privacy: { volunteer: on } } });
      dispatch({
        type: "donor/set",
        donorId: donor.id,
        patch: on ? { optedIn: true, available: true } : { optedIn: false },
      });
    },
    setPublic: (on: boolean) =>
      dispatch({ type: "profile/update", patch: { privacy: { publicRecognition: on } } }),
    setShareArea: (on: boolean) =>
      dispatch({ type: "profile/update", patch: { privacy: { shareArea: on } } }),
  };
}

function PrivacyCard({ state, donor, web }: { state: DemoState; donor: Donor; web?: boolean }) {
  const t = useT();
  const a = usePrivacyActions(donor);
  const p = state.profile.privacy;
  const rows = [
    <Toggle
      key="volunteer"
      checked={donor.optedIn}
      onChange={a.setVolunteer}
      label={t(web ? "profile.volunteerWeb" : "profile.volunteer")}
    />,
    <Toggle
      key="public"
      checked={p.publicRecognition}
      onChange={a.setPublic}
      label={t(web ? "profile.publicRecognitionWeb" : "profile.publicRecognition")}
    />,
    <Toggle key="area" checked={p.shareArea} onChange={a.setShareArea} label={t("profile.shareArea")} />,
  ];
  if (web) {
    return (
      <Card className="flex flex-col gap-[14px] p-(--ml-space-24)">
        <h2 className="t-d-h3 m-0 text-(--ml-text-primary)">{t("profile.privacy")}</h2>
        <div className="[&_label]:t-d-body flex flex-col gap-[14px]">{[rows[1], rows[2], rows[0]]}</div>
      </Card>
    );
  }
  return (
    <Card className="flex flex-col gap-[14px] p-(--ml-space-16)">
      {rows}
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("profile.privacyNote")}</p>
    </Card>
  );
}

function LanguageCard() {
  const t = useT();
  const locale = useLocale();
  const setLocale = useSetLocale();
  return (
    <Card className="flex items-center justify-between gap-(--ml-space-12) px-(--ml-space-16) py-(--ml-space-16) lg:p-(--ml-space-24)">
      <span className="t-m-body lg:t-d-body text-(--ml-text-primary)">{t("profile.appLanguage")}</span>
      <LanguageSwitch lang={locale} onChange={setLocale} />
    </Card>
  );
}

function HelpRows({ onReset, hideReset }: { onReset: () => void; hideReset?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState<"how" | "about" | null>(null);
  return (
    <Card className="overflow-hidden">
      <ul className="m-0 list-none p-0">
        <RowLink icon="help" title={t("profile.helpHow")} onClick={() => setOpen("how")} />
        <RowLink
          icon="info"
          title={t("profile.about")}
          meta={t("profile.aboutMeta")}
          onClick={() => setOpen("about")}
        />
        {!hideReset && (
          <RowLink
            icon="refresh"
            title={t("profile.reset")}
            meta={t("profile.resetMeta")}
            onClick={onReset}
          />
        )}
      </ul>
      <Sheet
        open={open !== null}
        onClose={() => setOpen(null)}
        title={t(open === "about" ? "profile.about" : "profile.helpHow")}
      >
        <p className="t-m-body m-0 px-(--ml-space-20) pb-(--ml-space-24) text-(--ml-text-secondary)">
          {t(open === "about" ? "profile.aboutBody" : "profile.helpHowBody")}
        </p>
      </Sheet>
    </Card>
  );
}

function ResetCard({ onReset }: { onReset: () => void }) {
  const t = useT();
  return (
    <div className="flex items-center gap-(--ml-space-16) rounded-(--ml-radius-lg) border border-(--ml-status-critical-border) bg-(--ml-bg-base) px-(--ml-space-20) py-(--ml-space-20)">
      <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
        <h2 className="t-m-label-strong m-0 text-(--ml-text-primary)">{t("profile.reset")}</h2>
        <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("profile.resetWebMeta")}</p>
      </div>
      <Button
        variant="danger"
        size="compact"
        icon="refresh"
        onClick={onReset}
        aria-label={t("profile.reset")}
      >
        {t("profile.resetShort")}
      </Button>
    </div>
  );
}

function ResetSheet({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useT();
  const keepRef = useRef<HTMLButtonElement>(null);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      side="bottom"
      hideHeader
      title={t("profile.resetTitle")}
      initialFocusRef={keepRef}
    >
      <div className="flex flex-col gap-(--ml-space-16) px-(--ml-space-20) pt-(--ml-space-8) pb-[max(var(--ml-space-32),env(safe-area-inset-bottom))]">
        <span
          aria-hidden
          className="mx-auto h-[4px] w-[40px] rounded-(--ml-radius-xs) bg-(--ml-border-strong)"
        />
        <div className="flex flex-col gap-[6px]">
          <p aria-hidden className="t-m-h2 m-0 text-(--ml-text-primary)">
            {t("profile.resetTitle")}
          </p>
          <p className="t-m-body m-0 text-(--ml-text-secondary)">{t("profile.resetBody")}</p>
        </div>
        <Button variant="danger" icon="refresh" fullWidth onClick={onConfirm}>
          {t("profile.reset")}
        </Button>
        <Button ref={keepRef} variant="secondary" fullWidth onClick={onClose}>
          {t("profile.resetKeep")}
        </Button>
      </div>
    </Sheet>
  );
}

function EditSheet({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const profile = useDemoState().profile;
  const dispatch = useDispatch();
  const [name, setName] = useState(profile.name);
  const [area, setArea] = useState(profile.area);
  const [address, setAddress] = useState(profile.address);
  const [errors, setErrors] = useState<{ name?: string; address?: string }>({});
  const [lastOpen, setLastOpen] = useState(open);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setName(profile.name);
      setArea(profile.area);
      setAddress(profile.address);
      setErrors({});
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs = {
      name: name.trim() ? undefined : t("profile.nameRequired"),
      address: address.trim() ? undefined : t("profile.addressRequired"),
    };
    setErrors(errs);
    if (errs.name || errs.address) return;
    const initials = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("");
    dispatch({
      type: "profile/update",
      patch: { name: name.trim(), area: area.trim() || profile.area, address: address.trim(), initials },
    });
    onClose();
    onSaved();
  };
  return (
    <Sheet open={open} onClose={onClose} title={t("profile.editTitle")}>
      <form
        noValidate
        onSubmit={submit}
        className="flex flex-col gap-(--ml-space-16) px-(--ml-space-20) pb-(--ml-space-24)"
      >
        <Field
          label={t("profile.name")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
        />
        <Field
          label={t("profile.phone")}
          value={profile.phone}
          readOnly
          disabled
          helper={t("profile.phoneHint")}
        />
        <Field label={t("profile.area")} value={area} onChange={(e) => setArea(e.target.value)} />
        <Field
          label={t("profile.address")}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          error={errors.address}
        />
        <div className="flex gap-(--ml-space-8)">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
            {t("profile.cancel")}
          </Button>
          <Button type="submit" className="flex-1">
            {t("profile.save")}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function Certificate({ donor }: { donor: Donor }) {
  const t = useT();
  const locale = useLocale();
  const first = confirmed(donor)[0];
  return (
    <div className="flex flex-col items-center gap-(--ml-space-16) rounded-(--ml-radius-md) bg-(--ml-bg-warm) p-(--ml-space-24) sm:flex-row sm:gap-(--ml-space-24)">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/illustrations/donation-recognition.svg"
        alt=""
        width={140}
        height={105}
        className="shrink-0"
      />
      <div className="flex min-w-0 flex-col gap-[6px]">
        <Brand variant="lockup" height={25} />
        {first ? (
          <>
            <p className="t-d-h2 m-0 text-(--ml-text-primary)">
              {t("profile.certificateHeading", { id: donor.id })}
            </p>
            <p className="t-d-body m-0 text-(--ml-text-secondary)">
              {t("profile.certificateBody", {
                facility: withoutDemo(first.facility),
                date: longDate(first.date, locale),
              })}
            </p>
          </>
        ) : (
          <p className="t-d-body m-0 text-(--ml-text-secondary)">{t("profile.certificateEmpty")}</p>
        )}
      </div>
    </div>
  );
}

function CertificateSheet({ open, onClose, donor }: { open: boolean; onClose: () => void; donor: Donor }) {
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} title={t("profile.certificateTitle")}>
      <div className="px-(--ml-space-20) pb-(--ml-space-24)">
        <Certificate donor={donor} />
      </div>
    </Sheet>
  );
}

function RecognitionWeb({ donor, state, onReset }: { donor: Donor; state: DemoState; onReset: () => void }) {
  const t = useT();
  const locale = useLocale();
  const list = confirmed(donor);
  const flash = useFlash();
  return (
    <>
      <p className="t-d-body m-0 text-(--ml-text-secondary)">{t("profile.webIntro")}</p>
      <div className="grid grid-cols-2 gap-(--ml-space-16)">
        <Kpi
          label={t("profile.kpiPoints")}
          value={formatNumber(donor.recognition.points, locale)}
          meta={t("profile.kpiPointsMeta")}
        />
        <Kpi
          label={t("profile.kpiDonations")}
          value={formatNumber(list.length, locale)}
          meta={t("profile.kpiDonationsMeta")}
        />
      </div>
      <section aria-labelledby="profile-badges" className="flex flex-col gap-(--ml-space-12)">
        <h2 id="profile-badges" className="t-d-h3 m-0 text-(--ml-text-primary)">
          {t("profile.badges")}
        </h2>
        <ul className="m-0 grid list-none grid-cols-4 gap-(--ml-space-16) p-0">
          {MILESTONES.map((m) => {
            const earned = list[m.count - 1];
            const toGo = m.count - list.length;
            return (
              <WebBadge
                key={m.key}
                earned={!!earned}
                title={t(`profile.badge.${m.key}` as MessageKey)}
                meta={
                  earned
                    ? t("profile.badge.where", {
                        facility: withoutDemo(earned.facility),
                        date: shortDate(earned.date, locale),
                      })
                    : t(`profile.badge.webToGo.${pluralKey(toGo)}` as MessageKey, { n: toGo })
                }
              />
            );
          })}
          <WebBadge
            earned={false}
            title={t("profile.badge.responder")}
            meta={t("profile.badge.responderMeta")}
          />
        </ul>
      </section>
      <Card className="flex flex-col gap-(--ml-space-12) p-(--ml-space-24)">
        <div className="flex items-center justify-between gap-(--ml-space-12)">
          <h2 className="t-d-h3 m-0 text-(--ml-text-primary)">{t("profile.certificateTitle")}</h2>
          <Button
            variant="secondary"
            size="compact"
            icon="export"
            onClick={() => flash.show(t("profile.downloadToast"), "info")}
          >
            {t("profile.download")}
          </Button>
        </div>
        <Certificate donor={donor} />
      </Card>
      <PrivacyCard state={state} donor={donor} web />
      <ResetCard onReset={onReset} />
      {flash.region}
    </>
  );
}

function Kpi({ label, value, meta }: { label: string; value: string; meta: string }) {
  return (
    <Card className="flex flex-col gap-(--ml-space-4) p-(--ml-space-20)">
      <span className="t-m-caption text-(--ml-text-secondary)">{label}</span>
      <span className="t-d-display text-(--ml-text-primary)">{value}</span>
      <span className="t-m-caption text-(--ml-text-secondary)">{meta}</span>
    </Card>
  );
}

function WebBadge({ earned, title, meta }: { earned: boolean; title: string; meta: string }) {
  return (
    <li
      className={cx(
        "ml-select flex flex-col gap-[10px] rounded-(--ml-radius-md) border p-(--ml-space-20)",
        earned
          ? "border-(--ml-border-default) bg-(--ml-bg-base)"
          : "border-dashed border-(--ml-border-default) bg-(--ml-bg-subtle)",
      )}
    >
      <BadgeIcon earned={earned} size={44} />
      <span
        className={cx("t-m-label-strong", earned ? "text-(--ml-text-primary)" : "text-(--ml-text-secondary)")}
      >
        {title}
      </span>
      <span className="t-m-caption text-(--ml-text-secondary)">{meta}</span>
    </li>
  );
}

function ProfileNav({
  section,
  onSelect,
}: {
  section: ProfileSection;
  onSelect: (s: ProfileSection) => void;
}) {
  const t = useT();
  const p = useDemoState().profile;
  const items: { icon: IconName; label: string; section?: ProfileSection; href?: string }[] = [
    { icon: "profile", label: t("profile.navProfile"), section: "profile" },
    { icon: "lock", label: t("profile.navPrivacy"), section: "privacy" },
    { icon: "language", label: t("profile.navLanguage"), section: "language" },
    { icon: "donor", label: t("profile.navDonor"), href: DONOR_HREF },
    { icon: "recognition", label: t("profile.navRecognition"), section: "recognition" },
    { icon: "order", label: t("profile.navOrders"), href: ORDERS_HREF },
    { icon: "help", label: t("profile.navHelp"), section: "help" },
  ];
  const cls = (active: boolean) =>
    cx(
      "t-m-label flex min-h-[38px] w-full cursor-pointer items-center gap-[10px] rounded-(--ml-radius-md) border-0 px-(--ml-space-12) text-left no-underline",
      active
        ? "t-m-label-strong bg-(--ml-bg-brand-subtle) text-(--ml-text-primary)"
        : "bg-transparent text-(--ml-text-primary) hover:bg-(--ml-bg-subtle)",
    );
  return (
    <nav
      aria-label={t("profile.nav")}
      className="hidden flex-col gap-(--ml-space-4) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-12) lg:flex"
    >
      <div className="flex items-center gap-(--ml-space-12) px-(--ml-space-8) pt-(--ml-space-8) pb-(--ml-space-16)">
        <Avatar initials={p.initials} />
        <div className="flex min-w-0 flex-col">
          <span className="t-m-label-strong text-(--ml-text-primary)">{p.name}</span>
          <span className="t-m-caption text-(--ml-text-secondary)">{t("profile.demoProfile")}</span>
        </div>
      </div>
      <ul className="m-0 flex list-none flex-col gap-(--ml-space-4) p-0">
        {items.map((it) => {
          const active = it.section === section;
          const icon = (
            <Icon
              name={it.icon}
              size={18}
              className={active ? "text-(--ml-icon-brand)" : "text-(--ml-icon-secondary)"}
            />
          );
          return (
            <li key={it.label}>
              {it.href ? (
                <Link href={it.href} className={cls(false)}>
                  {icon}
                  {it.label}
                </Link>
              ) : (
                <button
                  type="button"
                  aria-current={active ? "page" : undefined}
                  className={cls(active)}
                  onClick={() => onSelect(it.section!)}
                >
                  {icon}
                  {it.label}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

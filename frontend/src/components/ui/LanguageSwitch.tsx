"use client";

import { Icon } from "@/components/icons/Icon";
import { translate } from "@/i18n/core";
import { cx } from "@/lib/cx";

/** Figma 12:385 "Language Switch" — EN / বাং, the active locale is primary ink. */
export type Lang = "en" | "bn";

export type LanguageSwitchProps = {
  lang: Lang;
  onChange?: (lang: Lang) => void;
  className?: string;
};

export function LanguageSwitch({ lang, onChange, className }: LanguageSwitchProps) {
  const next: Lang = lang === "en" ? "bn" : "en";
  return (
    <button
      type="button"
      onClick={() => onChange?.(next)}
      aria-label={translate(lang, "shell.languageSwitch")}
      className={cx(
        "inline-flex h-[36px] shrink-0 cursor-pointer items-center gap-[6px] rounded-(--ml-radius-sm) border border-(--ml-border-default) px-[10px] hover:bg-(--ml-bg-subtle)",
        className,
      )}
    >
      <Icon name="language" size={16} className="text-(--ml-icon-secondary)" />
      <span
        lang="en"
        className={cx(
          "t-m-label-strong",
          lang === "en" ? "text-(--ml-text-primary)" : "text-(--ml-text-tertiary)",
        )}
      >
        EN
      </span>
      <span className="t-m-label text-(--ml-text-tertiary)" aria-hidden>
        /
      </span>
      <span
        lang="bn"
        className={cx("t-bn-label", lang === "bn" ? "text-(--ml-text-primary)" : "text-(--ml-text-tertiary)")}
      >
        বাং
      </span>
    </button>
  );
}

"use client";

import { useT } from "@/i18n";

/** First focusable element on every page: jumps keyboard users past the shell chrome. */
export function SkipLink() {
  const t = useT();
  return (
    <a
      href="#main"
      onClick={(e) => {
        const main = document.getElementById("main");
        if (!main) return;
        e.preventDefault();
        main.focus();
        main.scrollIntoView({ block: "start" });
      }}
      className="sr-only-focusable t-m-label-strong shadow-ml-2 fixed top-(--ml-space-12) left-(--ml-space-12) z-[60] rounded-(--ml-radius-sm) bg-(--ml-bg-base) px-(--ml-space-16) py-(--ml-space-12) text-(--ml-text-brand-strong)"
    >
      {t("shell.skipToMain")}
    </a>
  );
}

"use client";

import { useCallback, useMemo } from "react";
import type { Locale } from "@/domain/types";
import { useDemoStore } from "@/store/demo-store";
import { translate, type TFunction } from "./core";

export type { MessageKey, Messages } from "./en";
export type { Locale } from "@/domain/types";
export * from "./core";

/**
 * Active UI locale from the persisted demo profile. Before the store has hydrated it is always
 * "en" so the first client render matches the static HTML.
 */
export function useLocale(): Locale {
  const hydrated = useDemoStore((s) => s.hydrated);
  const locale = useDemoStore((s) => s.state.profile.locale);
  return hydrated ? locale : "en";
}

/** `const t = useT(); t("nav.home")` — re-renders when the locale changes. */
export function useT(): TFunction {
  const locale = useLocale();
  return useMemo<TFunction>(() => (key, vars) => translate(locale, key, vars), [locale]);
}

/** Change and persist the UI locale (dispatches `profile/locale`). */
export function useSetLocale(): (locale: Locale) => void {
  const dispatch = useDemoStore((s) => s.dispatch);
  return useCallback((locale: Locale) => void dispatch({ type: "profile/locale", locale }), [dispatch]);
}

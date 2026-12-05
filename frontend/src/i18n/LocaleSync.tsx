"use client";

import { useEffect } from "react";
import { useLocale } from "./index";

/** Keeps `<html lang>` in step with the persisted locale (the static HTML ships `lang="en"`). */
export function LocaleSync() {
  const locale = useLocale();
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return null;
}

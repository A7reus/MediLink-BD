import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it } from "vitest";
import { useDemoStore } from "@/store/demo-store";
import { createSeed } from "@/mock/seed";
import { bn } from "../bn";
import { en, type MessageKey } from "../en";
import { formatNumber, localizeDigits, translate, useLocale, useT } from "../index";

afterEach(cleanup);

describe("dictionaries", () => {
  it("bn is typed as a complete en dictionary", () => {
    expectTypeOf(bn).toEqualTypeOf<Record<MessageKey, string>>();
  });

  it("every en key exists in bn with a non-empty translation", () => {
    const enKeys = Object.keys(en).sort();
    expect(Object.keys(bn).sort()).toEqual(enKeys);
    for (const key of enKeys) {
      expect(bn[key as MessageKey].trim(), key).not.toBe("");
      expect(en[key as MessageKey].trim(), key).not.toBe("");
    }
  });

  it("keeps the same {placeholders} in both languages", () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(en) as MessageKey[]) {
      expect(vars(bn[key]), key).toEqual(vars(en[key]));
    }
  });

  it("uses Bangla script for the core navigation labels", () => {
    expect(bn["nav.medicines"]).toBe("ওষুধ");
    expect(bn["nav.blood"]).toBe("রক্ত");
    expect(bn["shell.demoChip"]).toBe("ডেমো · {role}");
  });
});

describe("translate / number helpers", () => {
  it("interpolates and localises numeric vars", () => {
    expect(translate("en", "shell.demoChip", { role: "Patient" })).toBe("Demo · Patient");
    expect(translate("bn", "staff.navigation", { portal: "ফার্মেসি" })).toBe("ফার্মেসি নেভিগেশন");
  });

  it("formats numbers with Indian grouping and Bangla digits", () => {
    expect(formatNumber(1234567, "en")).toBe("12,34,567");
    expect(formatNumber(6420, "bn")).toBe("৬,৪২০");
    expect(formatNumber(3, "bn")).toBe("৩");
    expect(localizeDigits("20 km", "bn")).toBe("২০ km");
  });
});

describe("useT", () => {
  beforeEach(() => {
    useDemoStore.setState({ state: createSeed(0), hydrated: false });
  });

  function Probe() {
    const t = useT();
    const locale = useLocale();
    return <p data-locale={locale}>{t("nav.home")}</p>;
  }

  it("renders English until hydrated, then follows the persisted locale", () => {
    const seed = createSeed(0);
    useDemoStore.setState({ state: { ...seed, profile: { ...seed.profile, locale: "bn" } } });
    render(<Probe />);
    expect(screen.getByText("Home")).toBeTruthy();
    act(() => useDemoStore.setState({ hydrated: true }));
    expect(screen.getByText("হোম").getAttribute("data-locale")).toBe("bn");
  });

  it("switches language through the profile/locale action", () => {
    useDemoStore.setState({ hydrated: true });
    render(<Probe />);
    expect(screen.getByText("Home")).toBeTruthy();
    act(() => void useDemoStore.getState().dispatch({ type: "profile/locale", locale: "bn" }));
    expect(screen.getByText("হোম")).toBeTruthy();
    expect(useDemoStore.getState().state.profile.locale).toBe("bn");
  });
});

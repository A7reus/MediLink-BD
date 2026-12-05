import { describe, expect, it } from "vitest";
import { createSeed } from "@/mock/seed";
import {
  ageLabel,
  areaLabel,
  areaShortLabel,
  clockLabel,
  descriptorLabel,
  distanceLabel,
  formLabel,
  genericName,
  medicineName,
  quantityLabel,
  unitLabel,
} from "../medicine";

const v = (id: string) => createSeed(0).variants.find((x) => x.id === id)!;

describe("medicine labels", () => {
  it("names match Figma EN and BN (28:1220 / 34:615)", () => {
    expect(medicineName(v("paracetamol-500"), "en")).toBe("Paracetamol 500 mg");
    expect(medicineName(v("paracetamol-500"), "bn")).toBe("প্যারাসিটামল ৫০০ মি.গ্রা.");
    expect(medicineName(v("paracetamol-syrup-120"), "bn")).toBe("প্যারাসিটামল ১২০ মি.গ্রা./৫ মি.লি.");
    expect(formLabel("Extended-release tablet", "bn")).toBe("এক্সটেন্ডেড-রিলিজ");
    expect(descriptorLabel("60 ml bottle", "bn")).toBe("৬০ মি.লি. বোতল");
    expect(genericName("Paracetamol", "en")).toBe("paracetamol");
  });

  it("quantities carry their unit", () => {
    expect(quantityLabel(20, "tablet", "en")).toBe("20 tablets");
    expect(quantityLabel(1, "tablet", "en")).toBe("1 tablet");
    expect(quantityLabel(20, "tablet", "bn")).toBe("২০টি ট্যাবলেট");
    expect(unitLabel("strip", 2, "en")).toBe("strips");
  });

  it("distances, ages, clock and areas", () => {
    expect(distanceLabel(1, "en")).toBe("1.0 km");
    expect(distanceLabel(12, "en")).toBe("12 km");
    expect(distanceLabel(3, "bn")).toBe("৩.০ কিমি");
    expect(ageLabel(2, "en")).toBe("2 min ago");
    expect(ageLabel(26 * 60, "en")).toBe("26 h ago");
    expect(ageLabel(0, "en")).toBe("just now");
    expect(clockLabel("11:00 pm", "en")).toBe("11 pm");
    expect(clockLabel("9:30 pm", "en")).toBe("9:30 pm");
    expect(clockLabel("11:00 pm", "bn")).toBe("রাত ১১টা");
    expect(areaLabel("Savar, Dhaka", "bn")).toBe("সাভার, ঢাকা");
    expect(areaShortLabel("Savar, Dhaka", "en")).toBe("Savar");
  });
});

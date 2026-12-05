import type { Metadata } from "next";
import { BloodInventory } from "@/components/institution/Inventory";

export const metadata: Metadata = { title: "Blood inventory" };

export default function Page() {
  return <BloodInventory />;
}

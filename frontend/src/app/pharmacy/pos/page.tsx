import type { Metadata } from "next";
import { PosScreen } from "@/features/pharmacy/ops/PosScreen";

export const metadata: Metadata = { title: "POS terminal" };

export default function Page() {
  return <PosScreen />;
}

import type { Metadata } from "next";
import { ProcurementScreen } from "@/features/pharmacy/ops/ProcurementScreen";

export const metadata: Metadata = { title: "Procurement" };

export default function Page() {
  return <ProcurementScreen />;
}

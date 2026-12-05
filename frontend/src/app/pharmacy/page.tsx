import type { Metadata } from "next";
import { DashboardScreen } from "@/features/pharmacy/ops/DashboardScreen";

export const metadata: Metadata = { title: "Pharmacy dashboard" };

export default function Page() {
  return <DashboardScreen />;
}

import type { Metadata } from "next";
import { AnalyticsScreen } from "@/features/pharmacy/ops/AnalyticsScreen";

export const metadata: Metadata = { title: "Analytics & plan" };

export default function Page() {
  return <AnalyticsScreen />;
}

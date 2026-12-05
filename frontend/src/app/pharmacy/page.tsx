import type { Metadata } from "next";
import { StaffPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Pharmacy dashboard" };

export default function Page() {
  return <StaffPlaceholder testId="screen-pharmacy-dashboard" />;
}

import type { Metadata } from "next";
import { StaffPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Procurement" };

export default function Page() {
  return <StaffPlaceholder testId="screen-pharmacy-procurement" />;
}

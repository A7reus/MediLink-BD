import type { Metadata } from "next";
import { StaffPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Online orders" };

export default function Page() {
  return <StaffPlaceholder testId="screen-pharmacy-orders" />;
}

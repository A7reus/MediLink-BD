import type { Metadata } from "next";
import { StaffPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Blood inventory" };

export default function Page() {
  return <StaffPlaceholder testId="screen-institution-inventory" />;
}

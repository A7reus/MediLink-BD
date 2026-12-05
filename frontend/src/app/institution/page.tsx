import type { Metadata } from "next";
import { StaffPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Institution dashboard" };

export default function Page() {
  return <StaffPlaceholder testId="screen-institution-dashboard" />;
}

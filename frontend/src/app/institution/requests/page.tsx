import type { Metadata } from "next";
import { StaffPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Blood requests" };

export default function Page() {
  return <StaffPlaceholder testId="screen-institution-requests" />;
}

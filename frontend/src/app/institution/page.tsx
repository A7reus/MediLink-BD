import type { Metadata } from "next";
import { InstitutionDashboard } from "@/components/institution/Dashboard";

export const metadata: Metadata = { title: "Institution dashboard" };

export default function Page() {
  return <InstitutionDashboard />;
}

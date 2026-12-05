import type { Metadata } from "next";
import { PatientPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Donor mode" };

export default function Page() {
  return <PatientPlaceholder titleKey="page.patient.donor" testId="screen-patient-donor" />;
}

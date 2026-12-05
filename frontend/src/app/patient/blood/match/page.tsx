import type { Metadata } from "next";
import { PatientPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Donor matching" };

export default function Page() {
  return <PatientPlaceholder titleKey="page.patient.bloodMatch" testId="screen-patient-blood-match" />;
}

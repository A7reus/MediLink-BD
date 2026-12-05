import type { Metadata } from "next";
import { PatientPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Home" };

export default function Page() {
  return <PatientPlaceholder titleKey="page.patient.home" testId="screen-patient-home" />;
}

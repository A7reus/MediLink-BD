import type { Metadata } from "next";
import { PatientPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Pharmacy details" };

export default function Page() {
  return <PatientPlaceholder titleKey="page.patient.pharmacy" testId="screen-patient-pharmacy" />;
}

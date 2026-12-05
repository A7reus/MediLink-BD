import type { Metadata } from "next";
import { PatientPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Pharmacies near you" };

export default function Page() {
  return <PatientPlaceholder titleKey="page.patient.results" testId="screen-patient-results" />;
}

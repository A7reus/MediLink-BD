import type { Metadata } from "next";
import { PatientPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Request blood" };

export default function Page() {
  return <PatientPlaceholder titleKey="page.patient.bloodRequest" testId="screen-patient-blood-request" />;
}

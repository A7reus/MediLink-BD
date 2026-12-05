import type { Metadata } from "next";
import { PatientPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Find medicine" };

export default function Page() {
  return <PatientPlaceholder titleKey="page.patient.medicines" testId="screen-patient-medicines" />;
}

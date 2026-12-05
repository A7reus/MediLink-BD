import type { Metadata } from "next";
import { PatientPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Profile" };

export default function Page() {
  return <PatientPlaceholder titleKey="page.patient.profile" testId="screen-patient-profile" />;
}

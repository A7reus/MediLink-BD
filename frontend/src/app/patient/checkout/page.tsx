import type { Metadata } from "next";
import { PatientPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Checkout" };

export default function Page() {
  return <PatientPlaceholder titleKey="page.patient.checkout" testId="screen-patient-checkout" />;
}

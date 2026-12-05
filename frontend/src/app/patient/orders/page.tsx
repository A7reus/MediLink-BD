import type { Metadata } from "next";
import { PatientPlaceholder } from "@/components/shell/Page";

export const metadata: Metadata = { title: "Orders" };

export default function Page() {
  return <PatientPlaceholder titleKey="page.patient.orders" testId="screen-patient-orders" />;
}

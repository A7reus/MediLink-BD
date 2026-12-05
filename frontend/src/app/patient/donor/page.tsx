import type { Metadata } from "next";
import { DonorScreen } from "@/features/patient/donor/DonorScreen";

export const metadata: Metadata = { title: "Donor mode" };

export default function Page() {
  return <DonorScreen />;
}

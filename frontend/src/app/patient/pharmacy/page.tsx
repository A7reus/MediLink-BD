import type { Metadata } from "next";
import { Suspense } from "react";
import { PharmacyScreen } from "@/features/patient/discovery/PharmacyScreen";

export const metadata: Metadata = { title: "Pharmacy details" };

export default function Page() {
  return (
    <Suspense>
      <PharmacyScreen />
    </Suspense>
  );
}

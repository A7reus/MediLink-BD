import type { Metadata } from "next";
import { Suspense } from "react";
import { ResultsScreen } from "@/features/patient/discovery/ResultsScreen";

export const metadata: Metadata = { title: "Pharmacies near you" };

export default function Page() {
  return (
    <Suspense>
      <ResultsScreen />
    </Suspense>
  );
}

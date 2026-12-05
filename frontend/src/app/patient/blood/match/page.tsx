import type { Metadata } from "next";
import { Suspense } from "react";
import { MatchScreen } from "@/features/patient/blood/MatchScreen";

export const metadata: Metadata = { title: "Donor matching" };

export default function Page() {
  return (
    <Suspense>
      <MatchScreen />
    </Suspense>
  );
}

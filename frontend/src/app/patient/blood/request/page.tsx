import type { Metadata } from "next";
import { Suspense } from "react";
import { RequestScreen } from "@/features/patient/blood/RequestScreen";

export const metadata: Metadata = { title: "Request blood" };

export default function Page() {
  return (
    <Suspense>
      <RequestScreen />
    </Suspense>
  );
}

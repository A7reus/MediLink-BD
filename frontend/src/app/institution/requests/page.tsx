import type { Metadata } from "next";
import { Suspense } from "react";
import { RequestManagement } from "@/components/institution/Requests";

export const metadata: Metadata = { title: "Blood requests" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <RequestManagement />
    </Suspense>
  );
}

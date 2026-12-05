import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchScreen } from "@/features/patient/search/SearchScreen";

export const metadata: Metadata = { title: "Find a medicine" };

export default function Page() {
  return (
    <Suspense>
      <SearchScreen />
    </Suspense>
  );
}

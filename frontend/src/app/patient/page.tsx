import type { Metadata } from "next";
import { HomeScreen } from "@/features/patient/home/HomeScreen";

export const metadata: Metadata = { title: "Home" };

export default function Page() {
  return <HomeScreen />;
}

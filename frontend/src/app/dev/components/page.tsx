import type { Metadata } from "next";
import { Showcase } from "./Showcase";

export const metadata: Metadata = {
  title: "Component reference (dev)",
  robots: { index: false, follow: false },
};

/** Dev-only reference board: every UI primitive, variant and state (Figma page 03 + board 35:2574). */
export default function ComponentsPage() {
  return <Showcase />;
}

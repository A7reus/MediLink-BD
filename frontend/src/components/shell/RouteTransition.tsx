"use client";

import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { normalizePath } from "@/components/ui/patient-nav";
import { useReducedMotion } from "@/lib/motion";

/** `push` / `pop` = deeper / shallower in the patient hierarchy; `fade` = lateral; `rise` = staff. */
export type RouteMotion = "push" | "pop" | "fade" | "rise";

/** Patient tab roots: moving between them is lateral (fade), never a push. */
const PATIENT_TAB_ROOTS = new Set([
  "/patient",
  "/patient/medicines",
  "/patient/blood/request",
  "/patient/orders",
  "/patient/profile",
  "/patient/donor",
]);

/** Depth in the patient navigation hierarchy (search → results → pharmacy → checkout → orders). */
const PATIENT_DEPTH: Record<string, number> = {
  "/patient": 0,
  "/patient/medicines": 1,
  "/patient/results": 2,
  "/patient/pharmacy": 3,
  "/patient/checkout": 4,
  "/patient/orders": 5,
  "/patient/blood/request": 1,
  "/patient/blood/match": 2,
  "/patient/donor": 1,
  "/patient/profile": 1,
};

/** Direction of a patient route change (pure; unit-tested). */
export function patientRouteMotion(from: string, to: string): RouteMotion {
  const a = normalizePath(from);
  const b = normalizePath(to);
  if (PATIENT_TAB_ROOTS.has(a) && PATIENT_TAB_ROOTS.has(b)) return "fade";
  const da = PATIENT_DEPTH[a];
  const db = PATIENT_DEPTH[b];
  if (da === undefined || db === undefined || da === db) return "fade";
  return db > da ? "push" : "pop";
}

/**
 * Route content transition. Wraps a shell's page content (never the shell chrome) and plays a
 * short enter animation when the pathname changes: patient < 1024 px pushes / pops by hierarchy,
 * patient web fades, staff fades with a 4 px rise. Purely decorative and enter-only — the new
 * page is in the DOM immediately, the old one is gone, navigation is never delayed, and focus
 * handling (`RouteAnnouncer` focusing `#main`) is untouched. Nothing animates on the first load,
 * on query-only changes or under reduced motion.
 */
export function RouteTransition({
  variant,
  children,
}: {
  variant: "patient" | "staff";
  children: ReactNode;
}) {
  const pathname = usePathname();
  const reduced = useReducedMotion();
  const [prev, setPrev] = useState(pathname);
  const [motion, setMotion] = useState<RouteMotion | null>(null);
  if (pathname !== prev) {
    setPrev(pathname);
    setMotion(reduced ? null : variant === "staff" ? "rise" : patientRouteMotion(prev, pathname));
  }
  const done = (e: React.AnimationEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) setMotion(null);
  };
  return (
    <div
      data-route-motion={motion ?? undefined}
      onAnimationEnd={done}
      className="flex w-full flex-1 flex-col"
    >
      {children}
    </div>
  );
}

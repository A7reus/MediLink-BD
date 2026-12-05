"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Focus management for client-side navigation inside a shell: after a route change (never on
 * the initial load) focus moves to `#main` and the new page's `<h1>` is announced politely.
 */
export function RouteAnnouncer() {
  const pathname = usePathname();
  const first = useRef(true);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = window.requestAnimationFrame(() => {
      const main = document.getElementById("main");
      main?.focus({ preventScroll: true });
      const h1 = main?.ownerDocument.querySelector("h1");
      setMessage(h1?.textContent?.trim() || document.title);
    });
    return () => window.cancelAnimationFrame(id);
  }, [pathname]);
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="sr-only"
      data-testid="route-announcer"
    >
      {message}
    </div>
  );
}

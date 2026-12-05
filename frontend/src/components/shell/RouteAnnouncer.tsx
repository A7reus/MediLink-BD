"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Focus management for client-side navigation inside a shell: after a route change (never on
 * the initial load) focus moves to `#main` and the new page's `<h1>` is announced politely.
 */
export function RouteAnnouncer() {
  const pathname = usePathname();
  // Compare with the previous path (not a "first run" flag) so StrictMode's double effect
  // never focuses on the initial load.
  const previous = useRef(pathname);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const id = window.requestAnimationFrame(() => {
      const main = document.getElementById("main");
      main?.focus({ preventScroll: true });
      // Screens may render separate mobile / web headings; announce the visible one.
      const all = Array.from(main?.ownerDocument.querySelectorAll("h1") ?? []);
      const h1 = all.find((el) => el.getClientRects().length > 0) ?? all[0];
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

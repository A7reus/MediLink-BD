"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Toast, ToastRegion, type ToastTone } from "@/components/ui/Toast";

/** One transient toast at a time (auto-dismissed), rendered in the shared live region. */
export function useFlash(timeoutMs = 4000) {
  const [flash, setFlash] = useState<{ text: string; tone: ToastTone; key: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback(
    (text: string, tone: ToastTone = "success") => {
      window.clearTimeout(timer.current);
      setFlash({ text, tone, key: Date.now() });
      timer.current = window.setTimeout(() => setFlash(null), timeoutMs);
    },
    [timeoutMs],
  );
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const region = (
    <ToastRegion>
      {flash && (
        <Toast key={flash.key} tone={flash.tone}>
          {flash.text}
        </Toast>
      )}
    </ToastRegion>
  );
  return { show, region };
}

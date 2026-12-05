"use client";

import { useMemo } from "react";
import { createMockApi } from "@/mock/api";
import { useDemoStore } from "./demo-store";

/** UI access to the mock API (bound to the shared demo store). */
export function useApi(latencyMs?: number) {
  const dispatch = useDemoStore((s) => s.dispatch);
  return useMemo(() => createMockApi({ dispatch, latencyMs }), [dispatch, latencyMs]);
}

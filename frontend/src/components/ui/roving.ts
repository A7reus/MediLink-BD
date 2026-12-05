import type { KeyboardEvent } from "react";

/**
 * Arrow-key roving focus for tablists / radio groups. Returns the index to move to, or
 * `null` when the key is not a navigation key. Disabled indices are skipped.
 */
export function nextRovingIndex(
  e: KeyboardEvent,
  current: number,
  count: number,
  isDisabled: (i: number) => boolean = () => false,
  orientation: "horizontal" | "vertical" | "both" = "horizontal",
): number | null {
  const prevKeys =
    orientation === "vertical"
      ? ["ArrowUp"]
      : orientation === "both"
        ? ["ArrowLeft", "ArrowUp"]
        : ["ArrowLeft"];
  const nextKeys =
    orientation === "vertical"
      ? ["ArrowDown"]
      : orientation === "both"
        ? ["ArrowRight", "ArrowDown"]
        : ["ArrowRight"];
  let step = 0;
  let start = current;
  if (nextKeys.includes(e.key)) step = 1;
  else if (prevKeys.includes(e.key)) step = -1;
  else if (e.key === "Home") {
    step = 1;
    start = -1;
  } else if (e.key === "End") {
    step = -1;
    start = count;
  } else return null;
  e.preventDefault();
  for (let n = 1; n <= count; n++) {
    const i = (((start + step * n) % count) + count) % count;
    if (!isDisabled(i)) return i;
  }
  return current;
}

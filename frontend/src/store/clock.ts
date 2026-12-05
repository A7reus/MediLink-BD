/** Injectable clock so unit tests and screenshots are deterministic. */
let override: (() => number) | null = null;

export const clock = {
  now: () => (override ? override() : Date.now()),
};

export function setClockForTests(fn: (() => number) | null) {
  override = fn;
}

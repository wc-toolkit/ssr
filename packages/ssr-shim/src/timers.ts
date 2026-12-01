// Timer functions for the server render. They accept calls and return ids, but never fire.
// Shared by both tiers so a component that schedules work renders the same way on each.

const globals = globalThis as unknown as Record<string, unknown>;

// The server render takes its snapshot once synchronous work and microtasks have drained.
// Timer callbacks never run inside that snapshot, so the timer functions accept calls and
// return ids without firing. Components that schedule work this way still render; the work
// is simply not part of the server output.
if (globals.setTimeout === undefined) {
  let nextTimerId = 1;
  globals.setTimeout = (_callback: unknown, _delay?: number): number => nextTimerId++;
  globals.clearTimeout = (_id?: number): void => {};
}
if (globals.setInterval === undefined) {
  let nextIntervalId = 1;
  globals.setInterval = (_callback: unknown, _delay?: number): number => nextIntervalId++;
  globals.clearInterval = (_id?: number): void => {};
}

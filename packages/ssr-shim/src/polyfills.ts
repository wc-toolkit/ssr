const globals = globalThis as unknown as Record<string, unknown>;

if (globals.Intl === undefined) {
  class NumberFormat {
    format(value: number): string {
      return String(Number(value.toFixed(6)));
    }
  }
  globals.Intl = { NumberFormat };
}

export {};

if (globals.process === undefined) {
  globals.process = { env: { NODE_ENV: "production" } };
}

// Libraries generate ids at load (nanoid calls crypto.getRandomValues). QuickJS has no crypto.
// The values only need to be unique, not secret, so Math.random is enough for a server render.
if (globals.crypto === undefined) {
  globals.crypto = {
    getRandomValues<T extends ArrayBufferView>(array: T): T {
      const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      return array;
    },
  };
}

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

// Used to cancel listeners and in-flight requests in the browser. A server render starts
// none, so an unaborted signal with no-op listeners is accurate.
if (globals.AbortController === undefined) {
  class AbortSignal {
    readonly aborted = false;
    addEventListener(): void {}
    removeEventListener(): void {}
  }
  globals.AbortSignal = AbortSignal;
  globals.AbortController = class AbortController {
    readonly signal = new AbortSignal();
    abort(): void {}
  };
}

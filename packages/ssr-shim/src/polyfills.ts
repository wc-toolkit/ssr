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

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

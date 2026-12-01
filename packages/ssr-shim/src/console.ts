// QuickJS has no console. Collect messages in memory so libraries that log
// (Stencil reports component errors this way) do not throw.
const scope = globalThis as unknown as Record<string, unknown>;

if (scope.console === undefined) {
  const messages: string[] = [];
  const record = (...args: unknown[]) => {
    messages.push(args.map(String).join(" "));
  };
  scope.console = { log: record, info: record, warn: record, error: record, debug: record };
  scope.__wcConsoleMessages = messages;
}

export {};

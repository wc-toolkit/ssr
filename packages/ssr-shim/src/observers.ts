// Components often construct observers during connectedCallback for layout measurement
// or lazy loading. A server render has no layout or viewport, so the observers accept
// calls and never invoke their callbacks.
const globals = globalThis as unknown as Record<string, unknown>;

class NoopObserver {
  observe(_target: unknown): void {}
  unobserve(_target: unknown): void {}
  disconnect(): void {}
  takeRecords(): [] {
    return [];
  }
}

class NoopResizeObserver extends NoopObserver {
  constructor(_callback: unknown) {
    super();
  }
}

class NoopIntersectionObserver extends NoopObserver {
  readonly root: unknown = null;
  readonly rootMargin = "0px";
  readonly thresholds: readonly number[] = [];
  constructor(_callback: unknown, _options?: unknown) {
    super();
  }
}

if (globals.ResizeObserver === undefined) {
  globals.ResizeObserver = NoopResizeObserver;
}
if (globals.IntersectionObserver === undefined) {
  globals.IntersectionObserver = NoopIntersectionObserver;
}

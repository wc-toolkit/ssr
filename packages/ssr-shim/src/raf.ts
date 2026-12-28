// Components and framework runtimes (such as FAST) batch updates with
// requestAnimationFrame. A server render has no frames, so run callbacks as
// microtasks, which the engine drains before serializing the shadow root.
const globals = globalThis as unknown as Record<string, unknown>;
let nextId = 1;
const active = new Set<number>();

if (typeof globals.requestAnimationFrame !== "function") {
  globals.requestAnimationFrame = (callback: (time: number) => void): number => {
    const id = nextId++;
    active.add(id);
    void Promise.resolve().then(() => {
      if (active.delete(id)) callback(Date.now());
    });
    return id;
  };
}

if (typeof globals.cancelAnimationFrame !== "function") {
  globals.cancelAnimationFrame = (id: number): void => {
    active.delete(id);
  };
}

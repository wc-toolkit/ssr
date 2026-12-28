// Components read persisted UI state (theme, preferences) and may write it back.
// A server render has no browser storage, so provide empty in-memory Storage objects
// that reset for every render. Writes do not persist to the client.
const globals = globalThis as unknown as Record<string, unknown>;

type StorageMembers = {
  readonly length: number;
  clear(): void;
  getItem(key: string): string | null;
  key(index: number): string | null;
  removeItem(key: string): void;
  setItem(key: string, value: string): void;
};

function createStorage(): StorageMembers {
  const values = new Map<string, string>();
  const storage: StorageMembers = {
    get length() {
      return values.size;
    },
    clear() {
      values.clear();
    },
    getItem(key) {
      return values.get(String(key)) ?? null;
    },
    key(index) {
      return [...values.keys()][index] ?? null;
    },
    removeItem(key) {
      values.delete(String(key));
    },
    setItem(key, value) {
      values.set(String(key), String(value));
    },
  };

  return new Proxy(storage, {
    get(target, property, receiver) {
      if (typeof property === "string" && !(property in target)) {
        return values.get(property) ?? null;
      }
      return Reflect.get(target, property, receiver);
    },
    set(target, property, value) {
      if (typeof property === "string" && !(property in target)) {
        values.set(property, String(value));
        return true;
      }
      return Reflect.set(target, property, value);
    },
    deleteProperty(target, property) {
      if (typeof property === "string" && !(property in target)) {
        values.delete(property);
        return true;
      }
      return Reflect.deleteProperty(target, property);
    },
    has(target, property) {
      return (typeof property === "string" && values.has(property)) || property in target;
    },
    ownKeys(target) {
      return [...new Set([...Reflect.ownKeys(target), ...values.keys()])];
    },
    getOwnPropertyDescriptor(target, property) {
      if (typeof property === "string" && values.has(property)) {
        return { value: values.get(property), writable: true, enumerable: true, configurable: true };
      }
      return Reflect.getOwnPropertyDescriptor(target, property);
    },
  });
}

if (globals.localStorage === undefined) {
  globals.localStorage = createStorage();
}
if (globals.sessionStorage === undefined) {
  globals.sessionStorage = createStorage();
}

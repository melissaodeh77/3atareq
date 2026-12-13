import { isObject } from "../purchases/purchase";

export type DemoStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type StorageState = "ready" | "unavailable" | "write-error";

export function createDemoStore<T>(
  key: string,
  empty: T,
  decode: (value: unknown) => T | null,
  storage: () => DemoStorage = () => window.localStorage,
) {
  let snapshot = {
    value: empty,
    storage: "ready" as StorageState,
    invalid: false,
  };
  let durable = empty;
  let lastRaw: string | null | undefined;
  let unsupported = false;
  const listeners = new Set<() => void>();
  function publish(next: typeof snapshot) {
    snapshot = next;
    listeners.forEach((listener) => listener());
  }
  function refresh() {
    let raw: string | null;
    try {
      raw = storage().getItem(key);
    } catch {
      if (snapshot.storage !== "unavailable")
        publish({ ...snapshot, storage: "unavailable" });
      return;
    }
    if (raw === lastRaw) return;
    lastRaw = raw;
    let value: T | null = null;
    unsupported = false;
    try {
      const envelope: unknown =
        raw === null ? { version: 1, data: empty } : JSON.parse(raw);
      if (isObject(envelope)) {
        unsupported = envelope.version !== undefined && envelope.version !== 1;
        if (envelope.version === 1)
          value = raw === null ? empty : decode(envelope.data);
      }
    } catch {
      // Malformed local data is ignored. Unsupported versions are preserved.
    }
    durable = value ?? empty;
    publish({ value: durable, invalid: value === null, storage: "ready" });
  }
  refresh();
  function persist(value: T) {
    if (unsupported) return false;
    try {
      const raw = JSON.stringify({ version: 1, data: value });
      storage().setItem(key, raw);
      lastRaw = raw;
      durable = value;
      return true;
    } catch {
      return false;
    }
  }
  function change(value: T, requireDisk = false) {
    const saved = persist(value);
    if (saved) publish({ value, invalid: false, storage: "ready" });
    else
      publish({
        ...snapshot,
        value: requireDisk ? snapshot.value : value,
        storage:
          snapshot.storage === "unavailable" ? "unavailable" : "write-error",
      });
    return saved ? "saved" : requireDisk ? "failed" : "session";
  }
  function reset(remove: (value: T) => T, finish: () => boolean = () => true) {
    const before = durable;
    const next = remove(before);
    if (next !== before && !persist(next)) {
      publish({ ...snapshot, storage: "write-error" });
      return false;
    }
    if (!finish()) {
      if (next !== before && !persist(before))
        publish({ ...snapshot, storage: "write-error" });
      return false;
    }
    publish({ ...snapshot, value: remove(snapshot.value) });
    return true;
  }
  return {
    key,
    refresh,
    change,
    reset,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function observeStorage(store: { key: string; refresh(): void }) {
  const update = (event: StorageEvent) => {
    if (event.key === store.key || event.key === null) store.refresh();
  };
  window.addEventListener("storage", update);
  return () => window.removeEventListener("storage", update);
}

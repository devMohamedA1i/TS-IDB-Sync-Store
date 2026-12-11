import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { SyncRecord, SyncStore } from "./store.js";

export function useSyncedStore<T extends SyncRecord>(store: SyncStore<T>) {
  const subscribe = useCallback((onChange: () => void) => store.subscribe(onChange), [store]);
  const getSnapshot = useCallback(() => store.snapshot(), [store]);
  const records = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    void store.load();
  }, [store]);

  const put = useCallback((record: T) => store.put(record), [store]);
  const remove = useCallback((id: string) => store.remove(id), [store]);
  return { records, get: useCallback((id: string) => store.get(id), [store]), put, remove };
}

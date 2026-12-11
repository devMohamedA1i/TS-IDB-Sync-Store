export interface SyncRecord {
  id: string;
  updatedAt: number;
}

export interface StorageAdapter<T extends SyncRecord> {
  get(id: string): Promise<T | undefined>;
  getAll(): Promise<T[]>;
  put(record: T): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

export class MemoryAdapter<T extends SyncRecord> implements StorageAdapter<T> {
  private map = new Map<string, T>();
  constructor(initial: T[] = []) {
    for (const item of initial) this.map.set(item.id, item);
  }
  async get(id: string) { return this.map.get(id); }
  async getAll() { return [...this.map.values()]; }
  async put(record: T) { this.map.set(record.id, record); }
  async remove(id: string) { this.map.delete(id); }
  async clear() { this.map.clear(); }
}

function openDatabase(name: string, storeName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestToPromise<R>(request: IDBRequest<R>): Promise<R> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function createIdbAdapter<T extends SyncRecord>(dbName: string, storeName: string): StorageAdapter<T> {
  async function run<R>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<R>): Promise<R> {
    const db = await openDatabase(dbName, storeName);
    return new Promise<R>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const request = operation(store);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }
  return {
    get: (id) => run("readonly", (store) => store.get(id)),
    getAll: () => run("readonly", (store) => store.getAll() as IDBRequest<T[]>),
    put: (record) => run("readwrite", (store) => store.put(record)).then(() => undefined),
    remove: (id) => run("readwrite", (store) => store.delete(id)).then(() => undefined),
    clear: () => run("readwrite", (store) => store.clear()).then(() => undefined),
  };
}

export type Listener = () => void;

export class SyncStore<T extends SyncRecord> {
  private cache = new Map<string, T>();
  private listeners = new Set<Listener>();

  constructor(private adapter: StorageAdapter<T>) {}

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    for (const listener of this.listeners) listener();
  }

  async load(): Promise<T[]> {
    const records = await this.adapter.getAll();
    this.cache = new Map(records.map((r) => [r.id, r]));
    this.notify();
    return this.snapshot();
  }

  snapshot(): T[] {
    return [...this.cache.values()].sort((a, b) => a.id.localeCompare(b.id));
  }

  get(id: string): T | undefined {
    return this.cache.get(id);
  }

  async put(record: T): Promise<T> {
    const current = this.cache.get(record.id);
    const next = current && current.updatedAt > record.updatedAt ? current : record;
    this.cache.set(next.id, next);
    this.notify();
    if (next === record) await this.adapter.put(record);
    return next;
  }

  async remove(id: string): Promise<void> {
    this.cache.delete(id);
    this.notify();
    await this.adapter.remove(id);
  }

  async sync(remote: T[]): Promise<{ applied: number; skipped: number }> {
    let applied = 0;
    let skipped = 0;
    for (const record of remote) {
      const current = this.cache.get(record.id);
      if (!current || record.updatedAt > current.updatedAt) {
        this.cache.set(record.id, record);
        await this.adapter.put(record);
        applied += 1;
      } else {
        skipped += 1;
      }
    }
    if (applied) this.notify();
    return { applied, skipped };
  }

  async clear(): Promise<void> {
    this.cache.clear();
    this.notify();
    await this.adapter.clear();
  }
}

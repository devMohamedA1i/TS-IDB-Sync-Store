# ts-idb-sync-store

Typed IndexedDB wrapper with reactive hooks, optimistic updates, and last-write-wins conflict sync.

Built in TypeScript for React and local-first web applications—lightweight, strictly typed, and verified with Vitest.

## Problem

Local-first apps need durable client storage plus predictable conflict behaviour. This package provides a typed record store with an IndexedDB adapter, an in-memory adapter for tests, optimistic cache updates, and timestamp-based LWW sync.

## Quickstart

1. Install:

```bash
npm install
```

2. Create a store and hook:

```tsx
import { SyncStore, createIdbAdapter, useSyncedStore } from 'ts-idb-sync-store';

const store = new SyncStore(createIdbAdapter('app-db', 'items'));
const { records, put } = useSyncedStore(store);
```

3. Run checks:

```bash
npm run lint && npm test && npm run build
```

## Architecture

`SyncStore` maintains a sorted in-memory snapshot for React subscriptions and writes through a `StorageAdapter`. `createIdbAdapter` opens a version-1 database with a keyed object store. `sync(remote)` applies only records newer than the cached `updatedAt`.

## Usage

```tsx
await put({ id: '1', updatedAt: Date.now(), name: 'Ada' });
await store.sync([{ id: '2', updatedAt: Date.now(), name: 'Lin' }]);
```

Exports are `SyncStore`, `MemoryAdapter`, `createIdbAdapter`, `useSyncedStore`, and the adapter/record types.

## License

Apache-2.0. See [LICENSE](LICENSE).

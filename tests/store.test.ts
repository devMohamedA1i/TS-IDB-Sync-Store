import { describe, expect, it } from "vitest";
import { MemoryAdapter, SyncStore } from "../src/store";

interface Item extends import("../src/store").SyncRecord { name: string }

function item(id: string, updatedAt: number, name = id): Item {
  return { id, updatedAt, name };
}

describe("SyncStore", () => {
  it("loads and snapshots sorted records", async () => {
    const store = new SyncStore(new MemoryAdapter<Item>([item("b", 1), item("a", 1)]));
    expect((await store.load()).map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("optimistically puts and notifies", async () => {
    const store = new SyncStore(new MemoryAdapter<Item>());
    let calls = 0;
    store.subscribe(() => { calls += 1; });
    await store.put(item("1", 10, "Ada"));
    expect(store.get("1")?.name).toBe("Ada");
    expect(calls).toBeGreaterThan(0);
  });

  it("uses last-write-wins for older writes", async () => {
    const store = new SyncStore(new MemoryAdapter<Item>([item("1", 20, "new")]));
    await store.load();
    const result = await store.put(item("1", 10, "old"));
    expect(result.name).toBe("new");
  });

  it("sync applies only newer remote records", async () => {
    const store = new SyncStore(new MemoryAdapter<Item>([item("1", 5, "old")]));
    await store.load();
    const result = await store.sync([item("1", 9, "remote"), item("2", 1, "two")]);
    expect(result).toEqual({ applied: 2, skipped: 0 });
    expect(store.get("1")?.name).toBe("remote");
  });
});

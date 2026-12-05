import { describe, it, expect } from "vitest";
import { InventoryService, InsufficientStockError, type InventoryDb } from "@store/core";

/** In-memory fakes. The real DB race test (10 buyers, 1 item) needs Postgres: see README "Phase 2 tests". */
function fakeRedis() {
  const z = new Map<string, number>(); const kv = new Map<string, string>();
  const self: any = {
    multi() { const ops: (() => void)[] = []; const m: any = {
      set: (k: string, v: string) => (ops.push(() => kv.set(k, v)), m),
      zadd: (_i: string, s: number, ref: string) => (ops.push(() => z.set(ref, s)), m),
      del: (k: string) => (ops.push(() => kv.delete(k)), m),
      zrem: (_i: string, ref: string) => (ops.push(() => z.delete(ref)), m),
      exec: async () => (ops.forEach((o) => o()), []) }; return m; },
    zrem: async (_i: string, ref: string) => (z.delete(ref) ? 1 : 0),
    del: async (k: string) => (kv.delete(k) ? 1 : 0),
    zrangebyscore: async (_i: string, _a: number, b: number) => [...z].filter(([, s]) => s <= b).map(([r]) => r),
  };
  return self;
}

function fakeDb(stock: number): InventoryDb & { reserved: number } {
  const s = { reserved: 0 };
  return Object.assign(s, {
    tryReserve: async (_id: string, q: number) => (stock - s.reserved >= q ? ((s.reserved += q), 1) : 0),
    release: async (_id: string, q: number) => { s.reserved -= q; },
  });
}

describe("inventory soft reservation", () => {
  it("only one of 10 concurrent buyers gets the last item", async () => {
    const db = fakeDb(1); const inv = new InventoryService(db, fakeRedis(), 30);
    const r = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => inv.reserve(`o${i}`, [{ variantId: "v", qty: 1 }])));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(r.filter((x) => x.status === "rejected" && x.reason instanceof InsufficientStockError)).toHaveLength(9);
  });
  it("rolls back earlier lines when a later line fails", async () => {
    const db = fakeDb(1); const inv = new InventoryService(db, fakeRedis(), 30);
    await expect(inv.reserve("o1", [{ variantId: "a", qty: 1 }, { variantId: "b", qty: 5 }])).rejects.toThrow();
    expect(db.reserved).toBe(0);
  });
  it("release gives stock back and the expiry index lists due orders", async () => {
    const db = fakeDb(5); const inv = new InventoryService(db, fakeRedis(), 30);
    await inv.reserve("o1", [{ variantId: "v", qty: 2 }]);
    expect(await inv.expiredRefs(Date.now() + 31 * 60_000)).toEqual(["o1"]);
    await inv.release("o1", [{ variantId: "v", qty: 2 }]);
    expect(db.reserved).toBe(0);
    expect(await inv.expiredRefs(Date.now() + 31 * 60_000)).toEqual([]);
  });
});

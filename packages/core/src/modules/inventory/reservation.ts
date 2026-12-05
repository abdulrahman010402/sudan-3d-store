import type Redis from "ioredis";
import { RESERVATION_TTL_MINUTES } from "@store/shared";

/** Minimal DB surface so the module is testable without Prisma (Dependency Injection). */
export interface InventoryDb {
  /** Atomic: UPDATE ... SET reserved_qty = reserved_qty + qty WHERE id AND stock_qty - reserved_qty >= qty. Returns rows affected. */
  tryReserve(variantId: string, qty: number): Promise<number>;
  release(variantId: string, qty: number): Promise<void>;
}

export interface ReservationLine { variantId: string; qty: number }

const key = (orderRef: string) => `reservation:${orderRef}`;
const INDEX = "reservations:expiry"; // ZSET: member=orderRef, score=expiry epoch ms (used by Phase 2 sweeper)

export class InsufficientStockError extends Error {
  readonly status = 409;
  constructor(public variantId: string) { super(`Insufficient stock for variant ${variantId}`); }
}

/** Soft reservation (FR-06.1): DB is the truth (atomic update), Redis holds the TTL and the sweep index. */
export class InventoryService {
  constructor(
    private db: InventoryDb,
    private redis: Redis,
    private ttlMinutes = Number(process.env.RESERVATION_TTL_MINUTES ?? RESERVATION_TTL_MINUTES),
  ) {}

  async reserve(orderRef: string, lines: ReservationLine[]): Promise<{ expiresAt: Date }> {
    const done: ReservationLine[] = [];
    try {
      for (const l of lines) {
        const n = await this.db.tryReserve(l.variantId, l.qty);
        if (n !== 1) throw new InsufficientStockError(l.variantId);
        done.push(l);
      }
    } catch (e) {
      for (const l of done) await this.db.release(l.variantId, l.qty);
      throw e;
    }
    const expiresAt = new Date(Date.now() + this.ttlMinutes * 60_000);
    await this.track(orderRef, lines, expiresAt);
    return { expiresAt };
  }

  /** Redis is a fast index only. The DB (orders.reservation_expires_at) is the truth, so Redis errors never fail a reservation. */
  private async track(orderRef: string, lines: ReservationLine[], expiresAt: Date) {
    try {
      await this.redis
        .multi()
        .set(key(orderRef), JSON.stringify(lines), "EX", this.ttlMinutes * 60)
        .zadd(INDEX, expiresAt.getTime(), orderRef)
        .exec();
    } catch { /* best effort */ }
  }

  /**
   * Give the stock back in the DB. NOT idempotent by itself: the caller must guard with an order status
   * transition (updateMany ... where status in (...)) so one order is released once.
   */
  async release(orderRef: string, lines: ReservationLine[]): Promise<void> {
    for (const l of lines) await this.db.release(l.variantId, l.qty);
    await this.untrack(orderRef);
  }

  /** Called when payment is submitted/verified: keep the stock held, drop the TTL. */
  async confirm(orderRef: string): Promise<void> {
    await this.untrack(orderRef);
  }

  private async untrack(orderRef: string) {
    try { await this.redis.multi().del(key(orderRef)).zrem(INDEX, orderRef).exec(); } catch { /* best effort */ }
  }

  async expiredRefs(now = Date.now(), limit = 100): Promise<string[]> {
    try { return await this.redis.zrangebyscore(INDEX, 0, now, "LIMIT", 0, limit); } catch { return []; }
  }
}

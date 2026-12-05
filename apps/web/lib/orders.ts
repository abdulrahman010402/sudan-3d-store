import { bundleDiscount } from "./bundle";
import { enqueue, trackUrl } from "./notify";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { prisma, type Prisma } from "@store/database";
import { getStorage, InventoryService, InsufficientStockError, assertPolicyAllowed, evaluateCartLine, getRedis, requiresPhoneModel, sumMoney, type InventoryDb, type CartLineError } from "@store/core";
import { RESERVATION_TTL_MINUTES, type PaymentPolicy } from "@store/shared";

type Tx = Prisma.TransactionClient;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L

export const newTrackingCode = () => "SD-" + Array.from(randomBytes(8), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");

/** Atomic reservation from doc 7.1: succeeds only if enough free stock remains. */
const txInventory = (tx: Tx): InventoryDb => ({
  tryReserve: async (id, qty) => tx.$executeRaw`UPDATE product_variants SET reserved_qty = reserved_qty + ${qty} WHERE id = ${id}::uuid AND (stock_qty - reserved_qty) >= ${qty}`,
  release: async (id, qty) => { await tx.$executeRaw`UPDATE product_variants SET reserved_qty = GREATEST(reserved_qty - ${qty}, 0) WHERE id = ${id}::uuid`; },
});

export interface OrderInput {
  items: { variantId: string; qty: number; phoneModelId?: number; lookbookId?: string }[];
  zoneId: number; paymentPolicy: PaymentPolicy;
  guestName: string; guestPhone: string; guestWhatsapp?: string; addressDetails: string;
}

export type CreateResult =
  | { ok: true; trackingCode: string; trackingToken: string; status: string; totalSdg: number; subtotalSdg: number; shippingFeeSdg: number; discountSdg: number; expiresAt: Date | null }
  | { ok: false; status: number; error: string; lines?: { variantId: string; error: CartLineError | "NOT_FOUND" }[] };

/** Server-side order creation: prices, shipping fee and payment policy all come from the DB, never from the browser. */
export async function createOrder(input: OrderInput): Promise<CreateResult> {
  const zone = await prisma.shippingZone.findFirst({ where: { id: input.zoneId, isActive: true } });
  if (!zone) return { ok: false, status: 404, error: "zone not found" };
  try {
    assertPolicyAllowed({ id: zone.id, zoneType: zone.zoneType, codAllowed: zone.codAllowed, shippingFeeSdg: Number(zone.shippingFeeSdg) }, input.paymentPolicy);
  } catch (e) { return { ok: false, status: 400, error: (e as Error).message }; }

  // Merge duplicate lines (same variant + model) so stock checks see the real quantity.
  const merged = new Map<string, OrderInput["items"][number]>();
  for (const i of input.items) {
    const k = `${i.variantId}:${i.phoneModelId ?? ""}`;
    const m = merged.get(k); if (m) m.qty += i.qty; else merged.set(k, { ...i });
  }
  const items = [...merged.values()];
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: items.map((i) => i.variantId) }, product: { isActive: true } },
    include: { product: true, compatibleModels: { select: { phoneModelId: true } } },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  // Total requested per variant across lines (a variant can appear with two phone models).
  const perVariant = new Map<string, number>();
  for (const i of items) perVariant.set(i.variantId, (perVariant.get(i.variantId) ?? 0) + i.qty);

  const lineErrors: { variantId: string; error: CartLineError | "NOT_FOUND" }[] = [];
  for (const i of items) {
    const v = byId.get(i.variantId);
    if (!v) { lineErrors.push({ variantId: i.variantId, error: "NOT_FOUND" }); continue; }
    const e = evaluateCartLine({
      needsModel: requiresPhoneModel(v.product.productType, v.product.dynamicAttributes), phoneModelId: i.phoneModelId,
      compatibleModelIds: v.compatibleModels.map((m) => m.phoneModelId), available: v.stockQty - v.reservedQty, qty: perVariant.get(i.variantId) ?? i.qty,
    });
    if (e) lineErrors.push({ variantId: i.variantId, error: e });
  }
  // Only stock problems: 409 (same answer as losing the reservation race). Anything else is a bad cart: 422.
  if (lineErrors.length && lineErrors.every((l) => l.error === "OUT_OF_STOCK")) return { ok: false, status: 409, error: "insufficient stock", lines: lineErrors };
  if (lineErrors.length) return { ok: false, status: 422, error: "cart has invalid lines", lines: lineErrors };

  const priced = items.map((i) => { const v = byId.get(i.variantId)!; return { ...i, v, unit: Number(v.priceOverrideSdg ?? v.product.basePriceSdg) }; });
  const subtotal = sumMoney(priced.map((p) => p.unit * p.qty));
  const fee = Number(zone.shippingFeeSdg);
  const bundle = await bundleDiscount(input.items, new Map(variants.map((v) => [v.id, { price: Number(v.priceOverrideSdg ?? v.product.basePriceSdg), productId: v.productId }])));
  const discount = Math.min(bundle.discountSdg, subtotal);
  const total = sumMoney([subtotal, -discount, fee]);
  const isCod = input.paymentPolicy === "COD";
  const expiresAt = isCod ? null : new Date(Date.now() + RESERVATION_TTL_MINUTES * 60_000);
  const token = randomBytes(24).toString("hex");

  for (let attempt = 0; attempt < 3; attempt++) {
    const code = newTrackingCode();
    const orderRef = code;
    try {
      const order = await prisma.$transaction(async (tx) => {
        const inv = new InventoryService(txInventory(tx), getRedis());
        // Reserve per variant using the merged total so partial failures roll back together.
        await inv.reserve(orderRef, [...perVariant].map(([variantId, qty]) => ({ variantId, qty })));
        const byVendor = new Map<string, typeof priced>();
        for (const p of priced) byVendor.set(p.v.product.vendorId, [...(byVendor.get(p.v.product.vendorId) ?? []), p]);
        return tx.order.create({
          data: {
            trackingCode: code, trackingTokenHash: sha(token), shippingZoneId: zone.id,
            guestName: input.guestName, guestPhone: input.guestPhone, guestWhatsapp: input.guestWhatsapp, addressDetails: input.addressDetails,
            subtotalSdg: subtotal, shippingFeeSdg: fee, discountSdg: discount, totalSdg: total, paymentPolicy: input.paymentPolicy,
            status: isCod ? "CONFIRMED_COD" : "AWAITING_PAYMENT", reservationExpiresAt: expiresAt,
            subOrders: { create: [...byVendor].map(([vendorId, ps]) => ({
              vendorId, vendorSubtotalSdg: sumMoney(ps.map((p) => p.unit * p.qty)),
              items: { create: ps.map((p) => ({ variantId: p.variantId, quantity: p.qty, unitPriceSdg: p.unit, selectedPhoneModel: p.phoneModelId ? String(p.phoneModelId) : null })) },
            })) },
            ...(isCod ? { payments: { create: { provider: "COD", flowType: "CASH_ON_DELIVERY", amountSdg: total, status: "PENDING" } } } : {}),
          },
        });
      });
      // COD stock stays reserved until fulfilment, so it must not expire from Redis either.
      if (isCod) await new InventoryService({ tryReserve: async () => 1, release: async () => {} }, getRedis()).confirm(orderRef);
      // Best effort: a messaging problem must never fail an order that is already saved and has stock reserved.
      await enqueue(prisma, order.id, "ORDER_CREATED", { trackUrl: trackUrl(order.trackingCode, token) }).catch((e) => console.error("notify failed", e));
      return { ok: true, trackingCode: order.trackingCode, trackingToken: token, status: order.status, totalSdg: total, subtotalSdg: subtotal, shippingFeeSdg: fee, discountSdg: discount, expiresAt };
    } catch (e) {
      if (e instanceof InsufficientStockError) return { ok: false, status: 409, error: "insufficient stock", lines: [{ variantId: e.variantId, error: "OUT_OF_STOCK" }] };
      if ((e as { code?: string }).code === "P2002") continue; // tracking code collision, retry
      throw e;
    }
  }
  return { ok: false, status: 500, error: "could not allocate tracking code" };
}

export const txInventoryFor = txInventory;

export async function trackOrder(code: string, token: string) {
  const o = await prisma.order.findUnique({
    where: { trackingCode: code },
    include: { zone: true, shipments: true, payments: { select: { provider: true, status: true, rejectionReason: true, submittedAt: true } },
      subOrders: { include: { items: { include: { variant: { include: { product: { select: { titleAr: true } } } } } } } } },
  });
  const a = Buffer.from(sha(token)), b = Buffer.from(o?.trackingTokenHash ?? sha("x"));
  if (!o || a.length !== b.length || !timingSafeEqual(a, b)) return null; // same answer for wrong code and wrong token
  return {
    trackingCode: o.trackingCode, status: o.status, paymentPolicy: o.paymentPolicy, createdAt: o.createdAt, reservationExpiresAt: o.reservationExpiresAt,
    subtotalSdg: Number(o.subtotalSdg), shippingFeeSdg: Number(o.shippingFeeSdg), totalSdg: Number(o.totalSdg),
    destination: [o.zone.stateNameAr, o.zone.cityNameAr, o.zone.neighborhoodAr].filter(Boolean).join(" - "),
    items: o.subOrders.flatMap((s) => s.items.map((i) => ({ titleAr: i.variant.product.titleAr, sku: i.variant.sku, quantity: i.quantity, unitPriceSdg: Number(i.unitPriceSdg) }))),
    payments: o.payments,
    // Waybill image key is private; only the human-readable shipping facts are exposed (doc 1.3).
    // The customer may see their own waybill photo (doc 1.3). The link is short-lived (10 min) and regenerated on every page load.
    shipments: await Promise.all(o.shipments.map(async (s) => ({ carrierType: s.carrierType, carrierName: s.carrierName, waybillNumber: s.waybillNumber, driverOrOfficePhone: s.driverOrOfficePhone,
      expectedArrival: s.expectedArrival, shippedAt: s.shippedAt, deliveredAt: s.deliveredAt, waybillImageUrl: s.waybillImageKey ? await getStorage().signedUrl(s.waybillImageKey, 600) : null }))),
  };
}

const EXPIRY_TARGET = { AWAITING_PAYMENT: "EXPIRED_CANCELLED", PAYMENT_REJECTED: "CANCELLED" } as const;

/**
 * Releases stock of orders whose hold ran out (FR-06.1): unpaid orders after 30 minutes become EXPIRED_CANCELLED,
 * rejected receipts that were not re-uploaded in time become CANCELLED. Safe to run concurrently: the status flip is the guard.
 */
export async function releaseExpiredOrders(now = new Date(), limit = 200): Promise<{ released: string[] }> {
  const due = await prisma.order.findMany({
    where: { status: { in: ["AWAITING_PAYMENT", "PAYMENT_REJECTED"] }, reservationExpiresAt: { lt: now } },
    select: { id: true, trackingCode: true, status: true }, take: limit,
  });
  const released: string[] = [];
  for (const o of due) {
    const from = o.status as keyof typeof EXPIRY_TARGET;
    const done = await prisma.$transaction(async (tx) => {
      const flip = await tx.order.updateMany({ where: { id: o.id, status: from, reservationExpiresAt: { lt: now } }, data: { status: EXPIRY_TARGET[from] } });
      if (flip.count !== 1) return false;
      const items = await tx.orderItem.findMany({ where: { subOrder: { orderId: o.id } }, select: { variantId: true, quantity: true } });
      const perVariant = new Map<string, number>();
      for (const i of items) perVariant.set(i.variantId, (perVariant.get(i.variantId) ?? 0) + i.quantity);
      const db = txInventory(tx);
      for (const [id, q] of perVariant) await db.release(id, q);
      await tx.auditLog.create({ data: { action: "order.hold_expired", entityType: "order", entityId: o.id, data: { from, to: EXPIRY_TARGET[from] } } });
      return true;
    });
    if (done) {
      released.push(o.trackingCode);
      await new InventoryService({ tryReserve: async () => 1, release: async () => {} }, getRedis()).confirm(o.trackingCode);
    }
  }
  return { released };
}

/** Order for a guest who holds the tracking token, else null (same for wrong code and wrong token). */
export async function orderByToken(code: string, token: string) {
  const o = await prisma.order.findUnique({ where: { trackingCode: code } });
  const a = Buffer.from(sha(token)), b = Buffer.from(o?.trackingTokenHash ?? sha("x"));
  return o && a.length === b.length && timingSafeEqual(a, b) ? o : null;
}

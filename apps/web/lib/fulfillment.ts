import { randomUUID } from "node:crypto";
import { prisma, type Prisma } from "@store/database";
import { getStorage, sniffImage } from "@store/core";
import type { Result } from "./payments";
import { enqueue } from "./notify";

type Tx = Prisma.TransactionClient;
const fail = (status: number, error: string) => ({ ok: false as const, status, error });
export const MAX_WAYBILL_BYTES = 5 * 1024 * 1024;

async function items(tx: Tx, orderId: string) {
  const rows = await tx.orderItem.findMany({ where: { subOrder: { orderId } }, select: { variantId: true, quantity: true } });
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.variantId, (m.get(r.variantId) ?? 0) + r.quantity);
  return m;
}
/** Goods leave the shop: reserved stock becomes sold (both counters drop). */
async function commitStock(tx: Tx, orderId: string) {
  for (const [id, q] of await items(tx, orderId)) {
    const n = await tx.$executeRaw`UPDATE product_variants SET stock_qty = stock_qty - ${q}, reserved_qty = reserved_qty - ${q} WHERE id = ${id}::uuid AND reserved_qty >= ${q} AND stock_qty >= ${q}`;
    if (n !== 1) throw new Error(`stock integrity: cannot commit variant ${id}`);
  }
}
async function releaseReserved(tx: Tx, orderId: string) {
  for (const [id, q] of await items(tx, orderId)) await tx.$executeRaw`UPDATE product_variants SET reserved_qty = GREATEST(reserved_qty - ${q}, 0) WHERE id = ${id}::uuid`;
}
/** Goods came back after a failed delivery: they are on the shelf again. */
async function restock(tx: Tx, orderId: string) {
  for (const [id, q] of await items(tx, orderId)) await tx.$executeRaw`UPDATE product_variants SET stock_qty = stock_qty + ${q} WHERE id = ${id}::uuid`;
}

/** Hook for step 4 (notifications). Runs inside the transition transaction. */
export type OrderEvent = "ORDER_PREPARING" | "ORDER_OUT_FOR_DELIVERY" | "ORDER_SHIPPED" | "ORDER_DELIVERED" | "ORDER_DELIVERY_FAILED" | "ORDER_CANCELLED";
export let onOrderEvent: (tx: Tx, orderId: string, event: OrderEvent) => Promise<void> = async (tx, orderId, event) => {
  // One message per order and event; a re-dispatch after a failed delivery sends a new one.
  const n = await tx.notification.count({ where: { orderId, event } });
  await enqueue(tx, orderId, event, { discriminator: String(n) });
};
export function setOrderEventHandler(h: typeof onOrderEvent) { onOrderEvent = h; }

type Action = "PREPARE" | "DELIVER" | "DELIVERY_FAILED" | "CANCEL";

/** Status changes of doc 5.5 that staff trigger. The status flip (updateMany) is the guard against double clicks and races. */
export async function applyAction(orderId: string, actorId: string, action: Action, reason?: string): Promise<Result<{ status: string }>> {
  const o = await prisma.order.findUnique({ where: { id: orderId }, include: { zone: true } });
  if (!o) return fail(404, "not found");
  const isCod = o.paymentPolicy === "COD";
  let from: string[], to: string, event: OrderEvent;
  switch (action) {
    case "PREPARE": from = ["CONFIRMED_COD", "PAID_CONFIRMED"]; to = "PREPARING"; event = "ORDER_PREPARING"; break;
    case "DELIVER": from = ["OUT_FOR_LOCAL_DELIVERY", "SHIPPED_INTERCITY"]; to = "DELIVERED"; event = "ORDER_DELIVERED"; break;
    case "DELIVERY_FAILED": from = ["OUT_FOR_LOCAL_DELIVERY"]; to = "DELIVERY_FAILED"; event = "ORDER_DELIVERY_FAILED"; break;
    case "CANCEL":
      // Prepaid money would need a refund, and that flow does not exist yet. Cancelling must never silently keep a customer's money.
      if (!isCod) return fail(409, "prepaid orders cannot be cancelled here: refunds are not supported yet");
      from = ["CONFIRMED_COD", "PREPARING", "DELIVERY_FAILED"]; to = "CANCELLED"; event = "ORDER_CANCELLED"; break;
  }
  if (!from.includes(o.status)) return fail(409, `cannot ${action} an order that is ${o.status}`);
  const wasDelivering = o.status === "DELIVERY_FAILED";
  const done = await prisma.$transaction(async (tx) => {
    const flip = await tx.order.updateMany({ where: { id: orderId, status: o.status }, data: { status: to as never } });
    if (flip.count !== 1) return false;
    if (action === "CANCEL") { if (wasDelivering) await restock(tx, orderId); else await releaseReserved(tx, orderId); }
    if (action === "DELIVER" && isCod) {
      await tx.paymentTransaction.updateMany({ where: { orderId, provider: "COD", status: "PENDING" }, data: { status: "VERIFIED", verifiedByUserId: actorId, verifiedAt: new Date() } });
    }
    if (action === "DELIVER") await tx.shipment.updateMany({ where: { orderId, deliveredAt: null }, data: { deliveredAt: new Date() } });
    await tx.auditLog.create({ data: { actorId, action: `order.${action.toLowerCase()}`, entityType: "order", entityId: orderId, data: { from: o.status, to, ...(reason ? { reason } : {}) } } });
    await onOrderEvent(tx, orderId, event);
    return true;
  });
  return done ? { ok: true, status: to } : fail(409, "order changed, reload and try again");
}

export interface ShipmentInput {
  local?: { courierName: string; courierPhone?: string };
  intercity?: { carrierType: "INTERCITY_BUS" | "LOGISTICS_CO"; carrierName: string; waybillNumber: string; driverOrOfficePhone: string; expectedArrival?: string };
  waybill?: Buffer;
}

/** Hand the order to a courier (Zone A) or a bus/parcel office (Zone B, with waybill photo). Stock is committed on first dispatch. */
export async function dispatchOrder(orderId: string, actorId: string, i: ShipmentInput): Promise<Result<{ status: string; shipmentId: string }>> {
  const o = await prisma.order.findUnique({ where: { id: orderId }, include: { zone: true } });
  if (!o) return fail(404, "not found");
  const zoneA = o.zone.zoneType === "ZONE_A_ATBARA_LOCAL";
  if (zoneA && !i.local) return fail(400, "Atbara orders need a local courier");
  if (!zoneA && !i.intercity) return fail(400, "intercity orders need carrier, waybill number and phone");
  if (!zoneA && !i.waybill) return fail(400, "waybill photo is required");
  const redispatch = o.status === "DELIVERY_FAILED";
  if (o.status !== "PREPARING" && !(redispatch && zoneA)) return fail(409, `cannot dispatch an order that is ${o.status}`);

  let waybillKey: string | null = null;
  if (!zoneA) {
    const img = sniffImage(i.waybill!);
    if (!img) return fail(415, "waybill must be a JPEG, PNG or WebP image");
    if (i.waybill!.length > MAX_WAYBILL_BYTES) return fail(413, "waybill image must be at most 5 MB");
    waybillKey = `waybills/${o.id}/${randomUUID()}.${img.ext}`;
    await getStorage().put(waybillKey, i.waybill!, img.contentType);
  }
  const to = zoneA ? "OUT_FOR_LOCAL_DELIVERY" : "SHIPPED_INTERCITY";
  const result = await prisma.$transaction(async (tx) => {
    const flip = await tx.order.updateMany({ where: { id: orderId, status: o.status }, data: { status: to } });
    if (flip.count !== 1) return null;
    if (!redispatch) await commitStock(tx, orderId);
    const base = { orderId, shippedAt: new Date() };
    const s = await tx.shipment.create({ data: zoneA
      ? { ...base, carrierType: "LOCAL_COURIER", carrierName: i.local!.courierName, driverOrOfficePhone: i.local!.courierPhone }
      : { ...base, carrierType: i.intercity!.carrierType, carrierName: i.intercity!.carrierName, waybillNumber: i.intercity!.waybillNumber,
          waybillImageKey: waybillKey, driverOrOfficePhone: i.intercity!.driverOrOfficePhone,
          expectedArrival: i.intercity!.expectedArrival ? new Date(i.intercity!.expectedArrival) : null } });
    await tx.auditLog.create({ data: { actorId, action: redispatch ? "order.redispatch" : "order.dispatch", entityType: "order", entityId: orderId, data: { from: o.status, to, shipmentId: s.id, carrier: s.carrierName } } });
    await onOrderEvent(tx, orderId, zoneA ? "ORDER_OUT_FOR_DELIVERY" : "ORDER_SHIPPED");
    return s.id;
  });
  return result ? { ok: true, status: to, shipmentId: result } : fail(409, "order changed, reload and try again");
}

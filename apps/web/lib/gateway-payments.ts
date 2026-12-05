import { prisma, type Prisma } from "@store/database";
import { InventoryService, getRedis } from "@store/core";
import { getGateway, type GatewayProvider } from "./gateway";
import { orderByToken } from "./orders";
import { enqueue } from "./notify";
import type { Result } from "./payments";

const fail = (status: number, error: string) => ({ ok: false as const, status, error });
const cents = (n: unknown) => Math.round(Number(n) * 100);

/** Customer chose to pay online. Reuses the open session for the same provider so a double tap does not create two. */
export async function startOnlinePayment(code: string, token: string, provider: string): Promise<Result<{ checkoutUrl: string }>> {
  const gw = getGateway(provider);
  if (!gw) return fail(400, "this payment method is not available");
  const order = await orderByToken(code, token);
  if (!order) return fail(404, "order not found");
  if (order.status !== "AWAITING_PAYMENT") return fail(409, `order status ${order.status} does not accept payment`);
  const open = await prisma.paymentTransaction.findFirst({ where: { orderId: order.id, provider: gw.provider, flowType: "API_AUTO", status: "PENDING" } });
  if (open?.externalTxRef) return { ok: true, checkoutUrl: gw.checkoutUrl(open.externalTxRef) };
  let s;
  try { s = await gw.createSession({ orderRef: order.trackingCode, amountSdg: Number(order.totalSdg), returnUrl: `${process.env.PUBLIC_BASE_URL ?? ""}/track/${order.trackingCode}` }); }
  catch (e) { console.error("gateway session failed", (e as Error).message); return fail(502, "payment gateway unavailable, try another method"); }
  await prisma.paymentTransaction.create({ data: { orderId: order.id, provider: gw.provider, flowType: "API_AUTO", amountSdg: order.totalSdg, externalTxRef: s.sessionRef, status: "PENDING" } });
  return { ok: true, checkoutUrl: s.checkoutUrl };
}

export type WebhookResult = { status: number; body: Record<string, unknown> };

/**
 * Gateway webhook (FR-05.1). Order of checks: provider enabled -> signature -> parse -> idempotent insert -> state change.
 * The event row and the state change commit together, so a crash means the gateway's retry is processed normally.
 * Unauthenticated requests store nothing.
 */
export async function handleGatewayWebhook(providerParam: string, rawBody: string, headers: Headers): Promise<WebhookResult> {
  const gw = getGateway(providerParam);
  if (!gw) return { status: 503, body: { error: "provider not enabled" } };
  try { gw.verify(rawBody, headers); } catch { return { status: 401, body: { error: "invalid signature" } }; }
  let ev; try { ev = gw.parseEvent(rawBody); } catch { return { status: 400, body: { error: "malformed event" } }; }

  const outcome = await prisma.$transaction(async (tx) => {
    const mk = (outcome: string, extra: Partial<Prisma.WebhookEventUncheckedCreateInput> = {}) => ({ provider: gw.provider, eventId: ev.eventId, eventType: ev.type, sessionRef: ev.sessionRef, orderCode: ev.orderRef, amountSdg: ev.amountSdg, outcome, ...extra });
    const dup = await tx.webhookEvent.createMany({ data: [mk("PROCESSING")], skipDuplicates: true });
    if (dup.count === 0) return "DUPLICATE_IGNORED";
    const finish = async (o: string) => { await tx.webhookEvent.updateMany({ where: { provider: gw.provider, eventId: ev.eventId }, data: { outcome: o } }); return o; };

    const pay = await tx.paymentTransaction.findUnique({ where: { provider_externalTxRef: { provider: gw.provider, externalTxRef: ev.sessionRef } }, include: { order: true } });
    if (!pay || pay.flowType !== "API_AUTO") return finish("UNKNOWN_SESSION");
    if (pay.order.trackingCode !== ev.orderRef) return finish("ORDER_REF_MISMATCH");
    const now = new Date();
    if (ev.type === "FAILED") {
      await tx.paymentTransaction.updateMany({ where: { id: pay.id, status: "PENDING" }, data: { status: "REJECTED", rejectionReason: ev.reason ?? "payment failed at gateway", verifiedAt: now } });
      return finish("FAILED_RECORDED");
    }
    if (ev.currency !== "SDG" || cents(ev.amountSdg) !== cents(pay.amountSdg)) {
      await tx.paymentTransaction.updateMany({ where: { id: pay.id, status: "PENDING" }, data: { status: "REJECTED", rejectionReason: "amount or currency mismatch", verifiedAt: now } });
      await tx.auditLog.create({ data: { action: "payment.webhook_mismatch", entityType: "payment", entityId: pay.id, data: { provider: gw.provider, expected: Number(pay.amountSdg), got: ev.amountSdg, currency: ev.currency } } });
      return finish("AMOUNT_MISMATCH");
    }
    const flip = await tx.order.updateMany({ where: { id: pay.orderId, status: "AWAITING_PAYMENT" }, data: { status: "PAID_CONFIRMED", reservationExpiresAt: null } });
    // Money really arrived either way, so the transaction is VERIFIED. If the order could not take it, finance must look.
    await tx.paymentTransaction.updateMany({ where: { id: pay.id, status: { in: ["PENDING", "REJECTED"] } }, data: { status: "VERIFIED", verifiedAt: now, rejectionReason: null } });
    if (flip.count !== 1) {
      await tx.auditLog.create({ data: { action: "payment.webhook_needs_review", entityType: "payment", entityId: pay.id, data: { provider: gw.provider, orderStatus: pay.order.status } } });
      return finish("NEEDS_MANUAL_REVIEW");
    }
    await tx.auditLog.create({ data: { action: "payment.webhook_confirmed", entityType: "payment", entityId: pay.id, data: { provider: gw.provider, orderId: pay.orderId, amountSdg: ev.amountSdg, eventId: ev.eventId } } });
    await enqueue(tx, pay.orderId, "PAYMENT_APPROVED", { discriminator: pay.id });
    return finish("CONFIRMED");
  });
  if (outcome === "CONFIRMED") await new InventoryService({ tryReserve: async () => 1, release: async () => {} }, getRedis()).confirm(ev.orderRef).catch(() => {});
  // 200 for everything we understood so the gateway stops retrying; finance sees the odd ones in /admin/webhook-events.
  return { status: 200, body: { ok: true, outcome } };
}

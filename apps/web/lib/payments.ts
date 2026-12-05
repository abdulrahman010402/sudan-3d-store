import { enqueue } from "./notify";
import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@store/database";
import { InventoryService, getRedis, getStorage, sniffImage } from "@store/core";
import { MANUAL_PROVIDERS, normalizeTxRef, type ManualProvider } from "@store/shared";
import { orderByToken } from "./orders";

export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const REJECTED_HOLD_MIN = () => Number(process.env.REJECTED_HOLD_MINUTES ?? 60);
const untrack = (ref: string) => new InventoryService({ tryReserve: async () => 1, release: async () => {} }, getRedis()).confirm(ref);

export type Result<T = object> = ({ ok: true } & T) | { ok: false; status: number; error: string };
const fail = (status: number, error: string) => ({ ok: false as const, status, error });

export interface ProofInput { code: string; token: string; provider: string; txRef: string; senderName: string; file: Buffer }

/** Customer uploads a transfer receipt (FR-04 / doc 7.1). Order goes to PAYMENT_UNDER_REVIEW and the 30 minute hold stops. */
export async function submitPaymentProof(i: ProofInput): Promise<Result<{ paymentId: string; duplicateImage: boolean }>> {
  const order = await orderByToken(i.code, i.token);
  if (!order) return fail(404, "not found");
  if (order.paymentPolicy !== "PREPAID_FULL") return fail(409, "order is not prepaid");
  if (order.status !== "AWAITING_PAYMENT" && order.status !== "PAYMENT_REJECTED") return fail(409, `order status ${order.status} does not accept a receipt`);
  if (order.reservationExpiresAt && order.reservationExpiresAt < new Date()) return fail(409, "payment window expired");
  if (!(MANUAL_PROVIDERS as readonly string[]).includes(i.provider)) return fail(400, "unknown provider");
  const provider = i.provider as ManualProvider;
  const account = await prisma.paymentAccount.findUnique({ where: { provider } });
  if (!account?.isActive) return fail(400, "provider not available");
  // Placeholder accounts must never receive real money: unusable in production unless explicitly allowed.
  if (account.isPlaceholder && process.env.NODE_ENV === "production" && process.env.ALLOW_PLACEHOLDER_ACCOUNTS !== "true") return fail(400, "provider not available");
  const txRef = normalizeTxRef(i.txRef);
  if (!/^[A-Z0-9]{4,40}$/.test(txRef)) return fail(400, "invalid transaction reference");
  const senderName = i.senderName.trim();
  if (senderName.length < 2 || senderName.length > 100) return fail(400, "invalid sender name");
  if (i.file.length === 0 || i.file.length > MAX_RECEIPT_BYTES) return fail(413, "receipt image must be 1 byte to 5 MB");
  const img = sniffImage(i.file);
  if (!img) return fail(415, "receipt must be a JPEG, PNG or WebP image");

  const hash = createHash("sha256").update(i.file).digest("hex");
  const sameImage = await prisma.paymentTransaction.findFirst({ where: { receiptImageHash: hash, NOT: { orderId: order.id } }, select: { id: true } });
  const key = `receipts/${order.id}/${randomUUID()}.${img.ext}`;
  await getStorage().put(key, i.file, img.contentType);

  try {
    const paymentId = await prisma.$transaction(async (tx) => {
      const existing = await tx.paymentTransaction.findUnique({ where: { provider_externalTxRef: { provider, externalTxRef: txRef } } });
      let id: string;
      const data = { amountSdg: order.totalSdg, receiptImageKey: key, receiptImageHash: hash, senderName, status: "SUBMITTED" as const, submittedAt: new Date(),
        duplicateOfTxId: sameImage?.id ?? null, rejectionReason: null };
      if (existing) {
        // Same customer fixing a rejected receipt may reuse the same reference. Anything else is a replay.
        if (existing.orderId !== order.id || existing.status !== "REJECTED") throw Object.assign(new Error("ref used"), { code: "REF_USED" });
        id = (await tx.paymentTransaction.update({ where: { id: existing.id }, data })).id;
      } else {
        id = (await tx.paymentTransaction.create({ data: { ...data, orderId: order.id, provider, flowType: "MANUAL_RECEIPT", externalTxRef: txRef } })).id;
      }
      const flip = await tx.order.updateMany({
        where: { id: order.id, status: { in: ["AWAITING_PAYMENT", "PAYMENT_REJECTED"] } },
        data: { status: "PAYMENT_UNDER_REVIEW", reservationExpiresAt: null },
      });
      if (flip.count !== 1) throw Object.assign(new Error("state changed"), { code: "STATE" });
      await enqueue(tx, order.id, "PAYMENT_RECEIVED", { discriminator: id + ":" + Date.now() });
      await tx.auditLog.create({ data: { action: "payment.submit", entityType: "payment", entityId: id, data: { orderId: order.id, provider, duplicateImageOf: sameImage?.id ?? null } } });
      return id;
    });
    await untrack(order.trackingCode).catch(() => {});
    return { ok: true, paymentId, duplicateImage: !!sameImage };
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "REF_USED" || code === "P2002") return fail(409, "this transaction reference was already used");
    if (code === "STATE") return fail(409, "order state changed, reload and try again");
    throw e;
  }
}

/** Finance decision (FR-06.2). Every decision is audit-logged in the same transaction. */
export async function decidePayment(paymentId: string, actorId: string, d: { decision: "APPROVE" } | { decision: "REJECT"; reason: string }): Promise<Result<{ orderStatus: string }>> {
  const p = await prisma.paymentTransaction.findUnique({ where: { id: paymentId }, include: { order: true } });
  if (!p) return fail(404, "not found");
  if (p.flowType !== "MANUAL_RECEIPT" || p.status !== "SUBMITTED") return fail(409, `payment is ${p.status}, not awaiting review`);
  const approve = d.decision === "APPROVE";
  const now = new Date();
  const ok = await prisma.$transaction(async (tx) => {
    const flipP = await tx.paymentTransaction.updateMany({
      where: { id: paymentId, status: "SUBMITTED" },
      data: approve ? { status: "VERIFIED", verifiedByUserId: actorId, verifiedAt: now } : { status: "REJECTED", verifiedByUserId: actorId, verifiedAt: now, rejectionReason: (d as { reason: string }).reason },
    });
    if (flipP.count !== 1) return false;
    const flipO = await tx.order.updateMany({
      where: { id: p.orderId, status: "PAYMENT_UNDER_REVIEW" },
      data: approve ? { status: "PAID_CONFIRMED" } : { status: "PAYMENT_REJECTED", reservationExpiresAt: new Date(now.getTime() + REJECTED_HOLD_MIN() * 60_000) },
    });
    if (flipO.count !== 1) throw new Error("order not under review");
    await tx.auditLog.create({ data: { actorId, action: approve ? "payment.approve" : "payment.reject", entityType: "payment", entityId: paymentId,
      data: { orderId: p.orderId, amountSdg: Number(p.amountSdg), ...(approve ? {} : { reason: (d as { reason: string }).reason }) } } });
    await enqueue(tx, p.orderId, approve ? "PAYMENT_APPROVED" : "PAYMENT_REJECTED", { reason: approve ? undefined : (d as { reason: string }).reason, discriminator: paymentId });
    return true;
  });
  if (!ok) return fail(409, "already decided");
  return { ok: true, orderStatus: approve ? "PAID_CONFIRMED" : "PAYMENT_REJECTED" };
}

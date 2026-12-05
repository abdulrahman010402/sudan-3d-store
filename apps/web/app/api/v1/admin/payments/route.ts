import { prisma } from "@store/database";
import { guard, json } from "../../../../../lib/api";

export const dynamic = "force-dynamic";
const STATUSES = ["SUBMITTED", "VERIFIED", "REJECTED", "PENDING", "REFUNDED"] as const;

/** Finance queue. ?status=SUBMITTED (default). Oldest first so nobody waits forever. */
export async function GET(req: Request) {
  const a = await guard("payments:view"); if (a instanceof Response) return a;
  const st = new URL(req.url).searchParams.get("status") ?? "SUBMITTED";
  if (!(STATUSES as readonly string[]).includes(st)) return json({ error: "invalid status" }, 400);
  const rows = await prisma.paymentTransaction.findMany({
    where: { status: st as (typeof STATUSES)[number], flowType: "MANUAL_RECEIPT" }, orderBy: { submittedAt: "asc" }, take: 100,
    include: { order: { select: { trackingCode: true, totalSdg: true, guestName: true, guestPhone: true, status: true } } },
  });
  // Flag same-reference attempts is impossible (unique); flag same image used on another order.
  return json({ payments: rows.map((r) => ({
    id: r.id, provider: r.provider, status: r.status, amountSdg: Number(r.amountSdg), externalTxRef: r.externalTxRef, senderName: r.senderName,
    submittedAt: r.submittedAt, rejectionReason: r.rejectionReason, duplicateOfTxId: r.duplicateOfTxId, hasReceipt: !!r.receiptImageKey,
    order: { trackingCode: r.order.trackingCode, totalSdg: Number(r.order.totalSdg), guestName: r.order.guestName, guestPhone: r.order.guestPhone, status: r.order.status },
    amountMatchesOrder: Number(r.amountSdg) === Number(r.order.totalSdg),
  })) });
}

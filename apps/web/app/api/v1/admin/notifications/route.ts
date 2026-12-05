import { prisma } from "@store/database";
import { guard, json } from "../../../../../lib/api";
import { waLink } from "../../../../../lib/notify";

export const dynamic = "force-dynamic";

/** Outbox for staff (orders:view). Each row has a ready wa.me link for manual sending. ?status=PENDING|SENT|FAILED */
export async function GET(req: Request) {
  const a = await guard("orders:view"); if (a instanceof Response) return a;
  const s = new URL(req.url).searchParams.get("status");
  const rows = await prisma.notification.findMany({ where: s && ["PENDING", "SENT", "FAILED"].includes(s) ? { status: s as never } : undefined, orderBy: { createdAt: "desc" }, take: 200, include: { order: { select: { trackingCode: true } } } });
  return json({ mode: process.env.WHATSAPP_MODE ?? "manual", notifications: rows.map((n) => ({ id: n.id, trackingCode: n.order.trackingCode, event: n.event, toPhone: n.toPhone, body: n.body, status: n.status,
    attempts: n.attempts, lastError: n.lastError, channel: n.channel, createdAt: n.createdAt, sentAt: n.sentAt, waLink: n.status === "SENT" ? null : waLink(n.toPhone, n.body) })) });
}

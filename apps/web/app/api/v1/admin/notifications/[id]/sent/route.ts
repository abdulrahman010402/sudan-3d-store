import { prisma } from "@store/database";
import { guard, json, audit } from "../../../../../../../lib/api";
import { redact } from "../../../../../../../lib/notify";

export const dynamic = "force-dynamic";

/** Staff sent the message by hand through wa.me (orders:fulfill). Only a pending or failed row can be marked, once. */
export async function POST(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("orders:fulfill"); if (a instanceof Response) return a;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "not found" }, 404);
  const n = await prisma.notification.findUnique({ where: { id } });
  if (!n) return json({ error: "not found" }, 404);
  const r = await prisma.notification.updateMany({ where: { id, status: { in: ["PENDING", "FAILED"] } }, data: { status: "SENT", sentAt: new Date(), sentByUserId: a.id, channel: "manual_wa_me", body: redact(n.body) } });
  if (r.count !== 1) return json({ error: "already sent" }, 409);
  await audit(a.id, "notification.manual_sent", "notification", id, { event: n.event });
  return json({ ok: true });
}

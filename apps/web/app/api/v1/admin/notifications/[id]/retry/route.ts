import { prisma } from "@store/database";
import { guard, json } from "../../../../../../../lib/api";

export const dynamic = "force-dynamic";

/** Put a FAILED message back in the queue (orders:fulfill). */
export async function POST(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("orders:fulfill"); if (a instanceof Response) return a;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "not found" }, 404);
  const r = await prisma.notification.updateMany({ where: { id, status: "FAILED" }, data: { status: "PENDING", attempts: 0, nextAttemptAt: new Date(), lastError: null } });
  return r.count === 1 ? json({ ok: true }) : json({ error: "only failed messages can be retried" }, 409);
}

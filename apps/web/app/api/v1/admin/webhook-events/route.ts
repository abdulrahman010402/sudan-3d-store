import { prisma } from "@store/database";
import { guard, json } from "../../../../../lib/api";

export const dynamic = "force-dynamic";

/** Gateway webhook log for finance (payments:view). ?attention=1 shows only the ones a person must look at. */
export async function GET(req: Request) {
  const a = await guard("payments:view"); if (a instanceof Response) return a;
  const attention = new URL(req.url).searchParams.get("attention") === "1";
  const rows = await prisma.webhookEvent.findMany({ where: attention ? { outcome: { in: ["NEEDS_MANUAL_REVIEW", "AMOUNT_MISMATCH", "UNKNOWN_SESSION", "ORDER_REF_MISMATCH"] } } : undefined, orderBy: { receivedAt: "desc" }, take: 200 });
  return json({ events: rows.map((e) => ({ id: e.id, provider: e.provider, eventId: e.eventId, type: e.eventType, orderCode: e.orderCode, amountSdg: e.amountSdg === null ? null : Number(e.amountSdg), outcome: e.outcome, receivedAt: e.receivedAt })) });
}

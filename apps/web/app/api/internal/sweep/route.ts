import { timingSafeEqual } from "node:crypto";
import { json } from "../../../../lib/api";
import { dispatchPending } from "../../../../lib/notify";
import { releaseExpiredOrders } from "../../../../lib/orders";

export const dynamic = "force-dynamic";

/** Cron entry point (every minute): POST with header x-cron-secret. Disabled until CRON_SECRET is set. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return json({ error: "sweep disabled" }, 503);
  const got = Buffer.from(req.headers.get("x-cron-secret") ?? ""), want = Buffer.from(secret);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return json({ error: "forbidden" }, 403);
  const released = await releaseExpiredOrders();
  const notifications = await dispatchPending().catch((e) => ({ error: String((e as Error).message) }));
  return json({ ...released, notifications });
}

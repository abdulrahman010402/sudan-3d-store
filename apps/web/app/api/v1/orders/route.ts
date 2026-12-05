import { getRedis } from "@store/core";
import { orderCreateSchema } from "@store/shared";
import { json, readJson } from "../../../../lib/api";
import { createOrder } from "../../../../lib/orders";

export const dynamic = "force-dynamic";
const LIMIT = Number(process.env.ORDER_RATE_LIMIT ?? 10), WINDOW_S = 3600;

/** POST /api/v1/orders : guest checkout. Fail-open rate limit (10 orders/hour/IP) when Redis is down. */
export async function POST(req: Request) {
  const p = orderCreateSchema.safeParse(await readJson(req));
  if (!p.success) return json({ error: "invalid request", fields: p.error.issues.map((i) => i.path.join(".")) }, 400);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  try {
    const r = getRedis(); const k = `orders:ip:${ip}`;
    const n = await r.incr(k); if (n === 1) await r.expire(k, WINDOW_S);
    if (n > LIMIT) return json({ error: "too many orders, try again later" }, 429);
  } catch { /* fail open */ }
  const res = await createOrder(p.data);
  if (!res.ok) return json({ error: res.error, lines: res.lines }, res.status);
  return json({
    trackingCode: res.trackingCode, trackingToken: res.trackingToken, status: res.status,
    subtotalSdg: res.subtotalSdg, discountSdg: res.discountSdg, shippingFeeSdg: res.shippingFeeSdg, totalSdg: res.totalSdg, reservationExpiresAt: res.expiresAt,
    trackUrl: `/track/${res.trackingCode}?token=${res.trackingToken}`,
  }, 201);
}

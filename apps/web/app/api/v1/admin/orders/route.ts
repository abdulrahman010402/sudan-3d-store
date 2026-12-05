import { prisma } from "@store/database";
import { ORDER_STATUSES } from "@store/shared";
import { guard, json } from "../../../../../lib/api";

export const dynamic = "force-dynamic";

/** Staff order list (orders:view). ?status= filters, newest first. */
export async function GET(req: Request) {
  const a = await guard("orders:view"); if (a instanceof Response) return a;
  const st = new URL(req.url).searchParams.get("status");
  if (st && !(ORDER_STATUSES as readonly string[]).includes(st)) return json({ error: "invalid status" }, 400);
  const rows = await prisma.order.findMany({
    where: st ? { status: st as (typeof ORDER_STATUSES)[number] } : undefined, orderBy: { createdAt: "desc" }, take: 100,
    include: { zone: { select: { stateNameAr: true, cityNameAr: true, neighborhoodAr: true, zoneType: true } } },
  });
  return json({ orders: rows.map((o) => ({ id: o.id, trackingCode: o.trackingCode, status: o.status, paymentPolicy: o.paymentPolicy, totalSdg: Number(o.totalSdg),
    guestName: o.guestName, guestPhone: o.guestPhone, createdAt: o.createdAt, zoneType: o.zone.zoneType,
    destination: [o.zone.stateNameAr, o.zone.cityNameAr, o.zone.neighborhoodAr].filter(Boolean).join(" - ") })) });
}

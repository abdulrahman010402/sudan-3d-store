import { prisma } from "@store/database";
import { getStorage } from "@store/core";
import { guard, json } from "../../../../../../lib/api";

export const dynamic = "force-dynamic";

export async function GET(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("orders:view"); if (a instanceof Response) return a;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "not found" }, 404);
  const o = await prisma.order.findUnique({ where: { id }, include: { zone: true, shipments: true, payments: true,
    subOrders: { include: { items: { include: { variant: { include: { product: { select: { titleAr: true } } } } } } } } } });
  if (!o) return json({ error: "not found" }, 404);
  const history = await prisma.auditLog.findMany({ where: { entityType: "order", entityId: id }, orderBy: { id: "asc" }, select: { action: true, createdAt: true, actorId: true, data: true } });
  const st = getStorage();
  return json({
    id: o.id, trackingCode: o.trackingCode, status: o.status, paymentPolicy: o.paymentPolicy, createdAt: o.createdAt,
    guest: { name: o.guestName, phone: o.guestPhone, whatsapp: o.guestWhatsapp, address: o.addressDetails },
    zone: { zoneType: o.zone.zoneType, destination: [o.zone.stateNameAr, o.zone.cityNameAr, o.zone.neighborhoodAr].filter(Boolean).join(" - ") },
    totals: { subtotalSdg: Number(o.subtotalSdg), discountSdg: Number(o.discountSdg), shippingFeeSdg: Number(o.shippingFeeSdg), totalSdg: Number(o.totalSdg) },
    items: o.subOrders.flatMap((s) => s.items.map((i) => ({ titleAr: i.variant.product.titleAr, sku: i.variant.sku, quantity: i.quantity, unitPriceSdg: Number(i.unitPriceSdg), phoneModelId: i.selectedPhoneModel }))),
    payments: o.payments.map((p) => ({ id: p.id, provider: p.provider, status: p.status, amountSdg: Number(p.amountSdg), externalTxRef: p.externalTxRef, rejectionReason: p.rejectionReason })),
    shipments: await Promise.all(o.shipments.map(async (s) => ({ id: s.id, carrierType: s.carrierType, carrierName: s.carrierName, waybillNumber: s.waybillNumber,
      driverOrOfficePhone: s.driverOrOfficePhone, expectedArrival: s.expectedArrival, shippedAt: s.shippedAt, deliveredAt: s.deliveredAt,
      waybillUrl: s.waybillImageKey ? await st.signedUrl(s.waybillImageKey, 300) : null }))),
    history,
  });
}

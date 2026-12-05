import { notFound } from "next/navigation";
import { prisma } from "@store/database";
import { can } from "@store/core";
import { requirePermission } from "../../../../../../lib/auth";
import { OrderActions } from "./OrderActions";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePermission("orders:view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const o = await prisma.order.findUnique({ where: { id }, include: { zone: true, shipments: true, subOrders: { include: { items: { include: { variant: { include: { product: { select: { titleAr: true } } } } } } } } } });
  if (!o) notFound();
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">طلب {o.trackingCode}</h1>
      <div className="rounded-xl border bg-white p-3 text-sm space-y-1">
        <div>الحالة: <b data-testid="order-status">{o.status}</b> · {o.paymentPolicy === "COD" ? "دفع عند الاستلام" : "دفع مسبق"}</div>
        <div>العميل: {o.guestName} · <span dir="ltr">{o.guestPhone}</span></div>
        <div>العنوان: {o.zone.stateNameAr} - {o.zone.cityNameAr} {o.zone.neighborhoodAr} · {o.addressDetails}</div>
        <div>الإجمالي: {Number(o.totalSdg).toLocaleString("ar-SD")} ج.س (شحن {Number(o.shippingFeeSdg).toLocaleString("ar-SD")})</div>
      </div>
      <ul className="divide-y rounded-xl border bg-white text-sm">{o.subOrders.flatMap((s) => s.items).map((i) => <li key={i.id} className="p-2">{i.variant.product.titleAr} ({i.variant.sku}) × {i.quantity}</li>)}</ul>
      {o.shipments.map((s) => <div key={s.id} className="rounded-xl border bg-white p-3 text-sm">شحنة: {s.carrierName} {s.waybillNumber} <span dir="ltr">{s.driverOrOfficePhone}</span></div>)}
      <OrderActions id={o.id} status={o.status} zoneA={o.zone.zoneType === "ZONE_A_ATBARA_LOCAL"} cod={o.paymentPolicy === "COD"}
        canFulfill={can(actor, "orders:fulfill")} canShip={can(actor, "shipments:manage")} />
    </div>
  );
}

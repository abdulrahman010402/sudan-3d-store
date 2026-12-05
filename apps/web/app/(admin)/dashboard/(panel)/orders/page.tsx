import Link from "next/link";
import { prisma } from "@store/database";
import { requirePermission } from "../../../../../lib/auth";

const AR: Record<string, string> = { CONFIRMED_COD: "مؤكد (COD)", AWAITING_PAYMENT: "بانتظار الدفع", PAYMENT_UNDER_REVIEW: "قيد مراجعة الدفع", PAYMENT_REJECTED: "دفع مرفوض",
  PAID_CONFIRMED: "مدفوع", PREPARING: "قيد التجهيز", OUT_FOR_LOCAL_DELIVERY: "خرج للتوصيل", SHIPPED_INTERCITY: "تم الشحن", DELIVERED: "تم التسليم",
  DELIVERY_FAILED: "تعذر التوصيل", EXPIRED_CANCELLED: "انتهت المهلة", CANCELLED: "ملغي", CREATED: "جديد" };
const FILTERS = ["CONFIRMED_COD", "PAID_CONFIRMED", "PREPARING", "OUT_FOR_LOCAL_DELIVERY", "SHIPPED_INTERCITY", "DELIVERY_FAILED", "DELIVERED"];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requirePermission("orders:view");
  const { status } = await searchParams;
  const orders = await prisma.order.findMany({ where: status && FILTERS.includes(status) ? { status: status as never } : undefined, orderBy: { createdAt: "desc" }, take: 100, include: { zone: true } });
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">الطلبات</h1>
      <nav className="flex flex-wrap gap-2">
        <Link href="/dashboard/orders" className="flex min-h-[44px] items-center rounded-lg border px-3">الكل</Link>
        {FILTERS.map((f) => <Link key={f} href={`/dashboard/orders?status=${f}`} className="flex min-h-[44px] items-center rounded-lg border px-3">{AR[f]}</Link>)}
      </nav>
      <table className="w-full text-sm">
        <thead><tr><th className="text-start">الطلب</th><th className="text-start">الحالة</th><th className="text-start">الوجهة</th><th className="text-start">الإجمالي</th><th className="text-start">العميل</th></tr></thead>
        <tbody>{orders.map((o) => (
          <tr key={o.id} className="border-t"><td className="py-2"><Link className="underline" href={`/dashboard/orders/${o.id}`}>{o.trackingCode}</Link></td><td>{AR[o.status] ?? o.status}</td>
            <td>{o.zone.cityNameAr} {o.zone.neighborhoodAr}</td><td>{Number(o.totalSdg).toLocaleString("ar-SD")}</td><td>{o.guestName} · <span dir="ltr">{o.guestPhone}</span></td></tr>))}</tbody>
      </table>
    </div>
  );
}

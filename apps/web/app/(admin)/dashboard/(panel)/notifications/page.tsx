import { prisma } from "@store/database";
import { requirePermission } from "../../../../../lib/auth";
import { waLink } from "../../../../../lib/notify";
import { MarkSent } from "./MarkSent";

const EV: Record<string, string> = { ORDER_CREATED: "تأكيد الطلب", PAYMENT_RECEIVED: "استلام الإشعار", PAYMENT_APPROVED: "تأكيد الدفع", PAYMENT_REJECTED: "رفض الإشعار", ORDER_PREPARING: "قيد التجهيز",
  ORDER_OUT_FOR_DELIVERY: "خرج للتوصيل", ORDER_SHIPPED: "تم الشحن", ORDER_DELIVERED: "تم التسليم", ORDER_DELIVERY_FAILED: "تعذر التوصيل", ORDER_CANCELLED: "إلغاء" };

export default async function NotificationsPage() {
  await requirePermission("orders:view");
  const rows = await prisma.notification.findMany({ where: { status: { in: ["PENDING", "FAILED"] } }, orderBy: { createdAt: "asc" }, take: 100, include: { order: { select: { trackingCode: true } } } });
  const auto = process.env.WHATSAPP_MODE === "cloud";
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">رسائل واتساب المعلقة</h1>
      <p className="text-sm text-gray-600">{auto ? "الإرسال الآلي مفعّل. الرسائل الفاشلة تظهر هنا ويمكنك إرسالها يدوياً." : "الإرسال اليدوي: افتح الرابط، أرسل الرسالة من واتساب، ثم اضغط تم الإرسال."}</p>
      <ul className="space-y-2">{rows.map((n) => (
        <li key={n.id} className="space-y-2 rounded-xl border bg-white p-3 text-sm">
          <div><b>{n.order.trackingCode}</b> · {EV[n.event] ?? n.event} · <span dir="ltr">{n.toPhone}</span> {n.status === "FAILED" && <span className="text-red-600">فشل: {n.lastError}</span>}</div>
          <div className="text-gray-700">{n.body}</div>
          <div className="flex gap-2"><a className="flex min-h-[44px] items-center rounded-lg bg-green-700 px-4 text-white" target="_blank" rel="noreferrer" href={waLink(n.toPhone, n.body)}>فتح واتساب</a><MarkSent id={n.id} /></div>
        </li>))}
        {rows.length === 0 && <li className="text-sm">لا توجد رسائل معلقة.</li>}
      </ul>
    </div>
  );
}

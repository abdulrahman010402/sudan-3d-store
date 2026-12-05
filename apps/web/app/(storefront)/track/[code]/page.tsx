import { OnlinePay } from "./OnlinePay";
import { enabledGateways, GATEWAY_NAME_AR } from "../../../../lib/gateway";
import { notFound } from "next/navigation";
import { trackOrder } from "../../../../lib/orders";
import { PaymentProofForm } from "../../../../components/checkout/PaymentProofForm";

export const dynamic = "force-dynamic";

const STATUS_AR: Record<string, string> = {
  CONFIRMED_COD: "تم تأكيد الطلب (الدفع عند الاستلام)", AWAITING_PAYMENT: "بانتظار الدفع", PAYMENT_UNDER_REVIEW: "إشعار الدفع قيد المراجعة",
  PAYMENT_REJECTED: "تم رفض إشعار الدفع", PAID_CONFIRMED: "تم تأكيد الدفع", PREPARING: "جاري التجهيز", OUT_FOR_LOCAL_DELIVERY: "خرج للتوصيل",
  SHIPPED_INTERCITY: "تم الشحن", DELIVERED: "تم التسليم", EXPIRED_CANCELLED: "انتهت مهلة الدفع وأُلغي الطلب", CANCELLED: "ملغي (انتهت مهلة إعادة رفع الإشعار)", CREATED: "تم إنشاء الطلب", DELIVERY_FAILED: "تعذر التوصيل، سنتواصل معك لإعادة الجدولة",
};

export default async function TrackPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ token?: string }> }) {
  const { code } = await params; const { token } = await searchParams;
  const o = await trackOrder(code, token ?? "");
  if (!o) notFound();
  return (
    <main className="mx-auto max-w-xl space-y-3 p-4">
      <h1 className="text-2xl font-bold">طلبك {o.trackingCode}</h1>
      <p className="text-sm text-neutral-600">احفظ هذا الرابط، هو الطريقة الوحيدة لمتابعة طلبك بدون حساب.</p>
      <div className="rounded-xl border bg-white p-3 text-lg" data-testid="order-status">{STATUS_AR[o.status] ?? o.status}</div>
      {o.status === "AWAITING_PAYMENT" && o.reservationExpiresAt && (
        <p className="text-sm text-amber-700">المنتجات محجوزة لك حتى {new Date(o.reservationExpiresAt).toLocaleTimeString("ar-SD", { hour: "2-digit", minute: "2-digit" })}. تعليمات الدفع ستظهر هنا.</p>
      )}
      {o.status === "PAYMENT_REJECTED" && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">تم رفض الإشعار: {o.payments.filter((p) => p.status === "REJECTED").at(-1)?.rejectionReason ?? "غير واضح"}. ارفع إشعاراً صحيحاً قبل انتهاء المهلة.</p>
      )}
      {o.status === "AWAITING_PAYMENT" && enabledGateways().length > 0 && <OnlinePay code={o.trackingCode} token={token ?? ""} providers={enabledGateways().map((p) => ({ provider: p, displayNameAr: GATEWAY_NAME_AR[p] }))} />}
      {(o.status === "AWAITING_PAYMENT" || o.status === "PAYMENT_REJECTED") && <PaymentProofForm code={o.trackingCode} token={token ?? ""} total={o.totalSdg} />}
      {o.status === "PAYMENT_UNDER_REVIEW" && <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">استلمنا إشعارك وجاري مراجعته. سيتغير الوضع هنا فور اعتماده.</p>}
      <div>الوجهة: {o.destination}</div>
      <ul className="divide-y rounded-xl border bg-white">
        {o.items.map((i, k) => (<li key={k} className="flex justify-between p-2"><span>{i.titleAr} × {i.quantity}</span><span>{(i.unitPriceSdg * i.quantity).toLocaleString("ar-SD")}</span></li>))}
      </ul>
      <div>الشحن: {o.shippingFeeSdg.toLocaleString("ar-SD")} ج.س</div>
      <div className="font-bold">الإجمالي: {o.totalSdg.toLocaleString("ar-SD")} ج.س</div>
      {o.shipments.map((s, k) => (
        <div key={k} className="space-y-1 rounded-xl border bg-white p-3 text-sm" data-testid="shipment">
          <div>{s.carrierType === "LOCAL_COURIER" ? "مندوب التوصيل" : "الشحن عبر"}: {s.carrierName}{s.driverOrOfficePhone && <> · <span dir="ltr">{s.driverOrOfficePhone}</span></>}</div>
          {s.waybillNumber && <div>رقم البوليصة: <span dir="ltr">{s.waybillNumber}</span></div>}
          {s.expectedArrival && <div>الوصول المتوقع: {new Date(s.expectedArrival).toLocaleDateString("ar-SD")}</div>}
          {s.waybillImageUrl && <img src={s.waybillImageUrl} alt="بوليصة الشحن" className="max-h-72 rounded border" />}
        </div>
      ))}
    </main>
  );
}

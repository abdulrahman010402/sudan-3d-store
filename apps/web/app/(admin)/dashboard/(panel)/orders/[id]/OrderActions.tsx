"use client";
import { useState } from "react";
const inp = "min-h-[44px] rounded-lg border px-3";

export function OrderActions({ id, status, zoneA, cod, canFulfill, canShip }: { id: string; status: string; zoneA: boolean; cod: boolean; canFulfill: boolean; canShip: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  async function act(action: string, r?: string) {
    const res = await fetch(`/api/v1/admin/orders/${id}/transition`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, reason: r }) });
    if (res.ok) window.location.reload(); else setMsg((await res.json()).error);
  }
  async function ship(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const res = await fetch(`/api/v1/admin/orders/${id}/shipment`, { method: "POST", body: new FormData(e.currentTarget) });
    if (res.ok) window.location.reload(); else setMsg((await res.json()).error ?? "تحقق من البيانات");
  }
  const showShip = canShip && (status === "PREPARING" || (status === "DELIVERY_FAILED" && zoneA));
  return (
    <div className="space-y-3">
      {canFulfill && ["CONFIRMED_COD", "PAID_CONFIRMED"].includes(status) && <button className="min-h-[44px] rounded-lg bg-black px-4 text-white" onClick={() => act("PREPARE")}>بدء التجهيز</button>}
      {showShip && zoneA && (
        <form onSubmit={ship} className="flex flex-wrap items-end gap-2 rounded-xl border bg-white p-3">
          <input name="courierName" required placeholder="اسم مندوب عطبرة" className={inp} /><input name="courierPhone" placeholder="هاتف المندوب" className={inp} dir="ltr" />
          <button className="min-h-[44px] rounded-lg bg-black px-4 text-white">تسليم للمندوب</button>
        </form>
      )}
      {showShip && !zoneA && (
        <form onSubmit={ship} className="flex flex-wrap items-end gap-2 rounded-xl border bg-white p-3">
          <select name="carrierType" className={inp}><option value="INTERCITY_BUS">بص / مكتب طرود</option><option value="LOGISTICS_CO">شركة شحن</option></select>
          <input name="carrierName" required placeholder="اسم البص/الشركة" className={inp} /><input name="waybillNumber" required placeholder="رقم البوليصة" className={inp} dir="ltr" />
          <input name="driverOrOfficePhone" required placeholder="هاتف السائق/المكتب" className={inp} dir="ltr" /><input name="expectedArrival" type="date" className={inp} />
          <input name="waybill" type="file" accept="image/*" required className={inp} />
          <button className="min-h-[44px] rounded-lg bg-black px-4 text-white">شحن وحفظ البوليصة</button>
        </form>
      )}
      {canFulfill && ["OUT_FOR_LOCAL_DELIVERY", "SHIPPED_INTERCITY"].includes(status) && <button className="min-h-[44px] rounded-lg bg-green-700 px-4 text-white" onClick={() => act("DELIVER")}>تم التسليم{cod ? " وتحصيل المبلغ" : ""}</button>}
      {canFulfill && status === "OUT_FOR_LOCAL_DELIVERY" && <button className="min-h-[44px] rounded-lg border px-4" onClick={() => act("DELIVERY_FAILED")}>تعذر التوصيل</button>}
      {canFulfill && cod && ["CONFIRMED_COD", "PREPARING", "DELIVERY_FAILED"].includes(status) && (
        <div className="flex flex-wrap gap-2"><input className={inp} placeholder="سبب الإلغاء" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button disabled={reason.trim().length < 3} className="min-h-[44px] rounded-lg bg-red-700 px-4 text-white disabled:opacity-40" onClick={() => act("CANCEL", reason)}>إلغاء الطلب</button></div>
      )}
      {msg && <p role="alert" className="text-sm text-red-600">{msg}</p>}
    </div>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";

interface P { id: string; provider: string; amountSdg: number; externalTxRef: string; senderName: string; submittedAt: string; duplicateOfTxId: string | null; amountMatchesOrder: boolean;
  order: { trackingCode: string; totalSdg: number; guestName: string; guestPhone: string } }

export function PaymentQueue({ canVerify }: { canVerify: boolean }) {
  const [rows, setRows] = useState<P[] | null>(null);
  const [img, setImg] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(() => fetch("/api/v1/admin/payments?status=SUBMITTED").then((r) => r.json()).then((d) => setRows(d.payments ?? [])), []);
  useEffect(() => { load(); }, [load]);
  async function view(id: string) { const r = await fetch(`/api/v1/admin/payments/${id}/receipt`); const d = await r.json(); if (d.url) setImg((m) => ({ ...m, [id]: d.url })); }
  async function decide(id: string, body: object) {
    const r = await fetch(`/api/v1/admin/payments/${id}/verify`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setMsg(r.ok ? "تم الحفظ" : (await r.json()).error); if (r.ok) load();
  }
  if (!rows) return <p>جاري التحميل...</p>;
  if (!rows.length) return <p className="text-neutral-600">لا توجد إشعارات بانتظار المراجعة.</p>;
  return (
    <div className="space-y-3">
      {rows.map((p) => (
        <div key={p.id} className="space-y-2 rounded-xl border bg-white p-3" data-testid="payment-row">
          <div className="flex flex-wrap gap-3"><b>{p.order.trackingCode}</b><span>{p.provider}</span><span dir="ltr">{p.externalTxRef}</span><span>{p.senderName}</span>
            <span>{p.amountSdg.toLocaleString("ar-SD")} ج.س</span><span className="text-neutral-500">{p.order.guestName} · {p.order.guestPhone}</span></div>
          {p.duplicateOfTxId && <p className="rounded bg-red-100 p-2 text-sm text-red-800" role="alert">تحذير: نفس صورة الإشعار رُفعت سابقاً لطلب آخر.</p>}
          {!p.amountMatchesOrder && <p className="rounded bg-amber-100 p-2 text-sm">المبلغ لا يطابق إجمالي الطلب.</p>}
          {img[p.id] ? <img src={img[p.id]} alt="إشعار التحويل" className="max-h-96 rounded border" /> : <button className="min-h-[44px] rounded-lg border px-3" onClick={() => view(p.id)}>عرض الإشعار</button>}
          {canVerify && (
            <div className="flex flex-wrap items-center gap-2">
              <button className="min-h-[44px] rounded-lg bg-green-700 px-4 text-white" onClick={() => decide(p.id, { decision: "APPROVE" })}>اعتماد الدفع</button>
              <input className="min-h-[44px] rounded-lg border px-3" placeholder="سبب الرفض" value={reason[p.id] ?? ""} onChange={(e) => setReason((m) => ({ ...m, [p.id]: e.target.value }))} />
              <button className="min-h-[44px] rounded-lg bg-red-700 px-4 text-white disabled:opacity-40" disabled={(reason[p.id] ?? "").trim().length < 3} onClick={() => decide(p.id, { decision: "REJECT", reason: reason[p.id] })}>رفض</button>
            </div>
          )}
        </div>
      ))}
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </div>
  );
}

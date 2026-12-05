"use client";
import { useState } from "react";
interface A { provider: string; displayNameAr: string; accountName: string; accountNumber: string; instructionsAr: string | null; isActive: boolean; isPlaceholder: boolean }
export function AccountsEditor({ accounts }: { accounts: A[] }) {
  const [msg, setMsg] = useState<string | null>(null);
  const inp = "min-h-[44px] rounded-lg border px-3";
  return (
    <div className="space-y-3">
      {accounts.map((a) => (
        <form key={a.provider} className="flex flex-wrap items-end gap-2 rounded-xl border bg-white p-3" onSubmit={async (e) => {
          e.preventDefault(); const f = new FormData(e.currentTarget);
          const r = await fetch(`/api/v1/admin/payment-accounts/${a.provider}`, { method: "PATCH", headers: { "content-type": "application/json" },
            body: JSON.stringify({ accountName: f.get("name"), accountNumber: f.get("number"), instructionsAr: f.get("ins") || null, isActive: f.get("active") === "on" }) });
          setMsg(r.ok ? "تم الحفظ" : "تعذر الحفظ"); if (r.ok) window.location.reload();
        }}>
          <b className="w-24">{a.displayNameAr}</b>
          <input name="name" defaultValue={a.accountName} className={inp} placeholder="اسم الحساب" />
          <input name="number" defaultValue={a.accountNumber} className={inp} dir="ltr" placeholder="رقم الحساب" />
          <input name="ins" defaultValue={a.instructionsAr ?? ""} className={`${inp} w-64`} placeholder="تعليمات" />
          <label className="flex min-h-[44px] items-center gap-1"><input type="checkbox" name="active" defaultChecked={a.isActive} /> مفعّل</label>
          <button className="min-h-[44px] rounded-lg bg-black px-4 text-white">حفظ</button>
          {a.isPlaceholder && <span className="text-sm text-red-600">بيانات تجريبية، لن تظهر للعملاء بعد الإطلاق حتى تُحدَّث</span>}
        </form>
      ))}
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </div>
  );
}

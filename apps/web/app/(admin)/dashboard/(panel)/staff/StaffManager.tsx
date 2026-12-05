"use client";
import { useState } from "react";

interface U { id: string; fullName: string; phone: string; role: string; isActive: boolean }
const ROLES = [["SUPER_ADMIN", "المالك"], ["VERIFIER", "مدقق المدفوعات"], ["DISPATCHER", "الشحن والتوصيل"], ["CONTENT_MGR", "المحتوى والمنتجات"]];
const inp = "min-h-[44px] rounded-lg border px-3";

export function StaffManager({ users, selfId }: { users: U[]; selfId: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  async function patch(id: string, body: object) {
    const res = await fetch(`/api/v1/admin/staff/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) window.location.reload(); else setMsg((await res.json()).error ?? "تعذر الحفظ");
  }
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-end gap-2 rounded-xl border bg-white p-3" onSubmit={async (e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget);
        const res = await fetch("/api/v1/admin/staff", { method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ fullName: f.get("name"), phone: f.get("phone"), role: f.get("role"), password: f.get("password") }) });
        if (res.ok) window.location.reload(); else { const d = await res.json(); setMsg(d.error === "invalid request" ? "تحقق من البيانات (كلمة المرور 10 أحرف على الأقل)" : d.error); }
      }}>
        <input name="name" required placeholder="الاسم" className={inp} />
        <input name="phone" required placeholder="الهاتف" className={inp} dir="ltr" />
        <select name="role" className={inp}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <input name="password" type="password" required minLength={10} placeholder="كلمة مرور (10+)" className={inp} dir="ltr" autoComplete="new-password" />
        <button className="min-h-[44px] rounded-lg bg-black px-4 text-white">إضافة موظف</button>
      </form>
      <ul className="divide-y">
        {users.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-2 py-2">
            <span>{u.fullName}</span><span dir="ltr">{u.phone}</span>
            <select className={inp} value={u.role} disabled={u.id === selfId} onChange={(e) => patch(u.id, { role: e.target.value })} aria-label="الدور">
              {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <button className="min-h-[44px] rounded-lg border px-3" disabled={u.id === selfId} onClick={() => patch(u.id, { isActive: !u.isActive })}>{u.isActive ? "إيقاف" : "تفعيل"}</button>
          </li>
        ))}
      </ul>
      {msg && <p role="alert" className="text-sm text-red-600">{msg}</p>}
    </div>
  );
}

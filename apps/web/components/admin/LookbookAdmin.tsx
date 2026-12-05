"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Look = { id: string; titleAr: string; pct: number; isActive: boolean; items: string[] };
/** Lookbook manager (FR-08.1): create looks from 2-6 variants of different products, set the bundle discount, hide/show, delete. */
export function LookbookAdmin({ looks, variants }: { looks: Look[]; variants: { id: string; label: string }[] }) {
  const router = useRouter(), [sel, setSel] = useState<string[]>([]), [msg, setMsg] = useState<string | null>(null), [q, setQ] = useState("");
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const r = await fetch("/api/v1/admin/lookbooks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ titleAr: f.get("title"), bundleDiscountPct: Number(f.get("pct") || 0), variantIds: sel }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { setMsg("تم إنشاء الإطلالة ✓"); setSel([]); router.refresh(); } else setMsg(r.status === 422 ? "الإطلالة تحتاج قطعتين من منتجين مختلفين على الأقل" : r.status === 400 ? "تأكد من العنوان (حرفان على الأقل) والخصم (0 إلى 50) وعدد القطع (2 إلى 6)" : `تعذر الإنشاء: ${j.error ?? r.status}`);
  }
  async function patch(id: string, body: object) { await fetch(`/api/v1/admin/lookbooks/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); router.refresh(); }
  return (
    <div className="space-y-4" data-testid="lookbook-admin">
      <h1 className="text-xl font-bold">الإطلالات ({looks.length})</h1>
      <form onSubmit={create} className="space-y-2 rounded-xl border p-3">
        <div className="flex flex-wrap gap-2">
          <input name="title" required minLength={2} placeholder="عنوان الإطلالة" data-testid="look-title" className="min-h-[44px] flex-1 rounded border px-3" />
          <label className="flex items-center gap-2 text-sm">خصم الحزمة %<input name="pct" type="number" min={0} max={50} step={0.5} defaultValue={10} data-testid="look-pct" className="min-h-[44px] w-24 rounded border px-2" /></label>
        </div>
        <input placeholder="ابحث عن قطعة…" value={q} onChange={(e) => setQ(e.target.value)} className="min-h-[44px] w-full rounded border px-3" />
        <ul className="max-h-48 overflow-y-auto rounded border">
          {variants.filter((v) => v.label.includes(q)).slice(0, 60).map((v) => (
            <li key={v.id}><label className="flex min-h-[44px] items-center gap-2 px-2"><input type="checkbox" className="h-5 w-5" data-testid="look-variant" checked={sel.includes(v.id)} onChange={(e) => setSel(e.target.checked ? [...sel, v.id].slice(0, 6) : sel.filter((x) => x !== v.id))} />{v.label}</label></li>))}
        </ul>
        <div className="text-sm text-neutral-600">المختار: {sel.length} / 6</div>
        <button data-testid="look-create" className="min-h-[44px] rounded-lg bg-black px-4 text-white">إنشاء الإطلالة</button>
      </form>
      <p data-testid="look-admin-msg" role="status" className="min-h-[1.5rem] text-sm">{msg}</p>
      <ul className="space-y-2">
        {looks.map((l) => (
          <li key={l.id} data-testid="look-row" className="space-y-1 rounded-xl border p-3">
            <div className="flex flex-wrap items-center gap-2"><b className="flex-1">{l.titleAr}</b><span>{l.pct}%</span><span>{l.isActive ? "ظاهرة" : "مخفية"}</span>
              <button onClick={() => patch(l.id, { isActive: !l.isActive })} data-testid="look-toggle" className="min-h-[44px] rounded-lg border px-3">{l.isActive ? "إخفاء" : "إظهار"}</button>
              <button onClick={async () => { if (confirm("حذف الإطلالة؟")) { await fetch(`/api/v1/admin/lookbooks/${l.id}`, { method: "DELETE" }); router.refresh(); } }} data-testid="look-delete" className="min-h-[44px] rounded-lg border border-red-600 px-3 text-red-700">حذف</button></div>
            <div className="text-sm text-neutral-600">{l.items.join(" • ")}</div>
          </li>))}
      </ul>
    </div>
  );
}

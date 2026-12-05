"use client";
import { useState } from "react";

interface V { id: string; sku: string; size: string | null; colorName: string | null; stockQty: number; reservedQty: number }
interface P { id: string; titleAr: string; basePriceSdg: number; isActive: boolean; variants: V[] }
const inp = "min-h-[44px] rounded-lg border px-3";

async function call(url: string, method: string, body: unknown) {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export function ProductEditor({ product }: { product: P }) {
  const [msg, setMsg] = useState<string | null>(null);
  const report = (r: { ok: boolean; data: { error?: string } }) => setMsg(r.ok ? "تم الحفظ" : r.data.error ?? "تعذر الحفظ");
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{product.titleAr}</h1>
      <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget);
        report(await call(`/api/v1/admin/products/${product.id}`, "PATCH", { titleAr: f.get("titleAr"), basePriceSdg: Number(f.get("price")), isActive: f.get("active") === "on" }));
      }}>
        <input name="titleAr" defaultValue={product.titleAr} className={inp} />
        <input name="price" type="number" min="0" step="0.01" defaultValue={product.basePriceSdg} className={inp} />
        <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" name="active" defaultChecked={product.isActive} /> نشط</label>
        <button className="min-h-[44px] rounded-lg bg-black px-4 text-white">حفظ المنتج</button>
      </form>
      <h2 className="font-bold">الخيارات والمخزون</h2>
      <ul className="space-y-2">
        {product.variants.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center gap-2 rounded-xl border bg-white p-2">
            <span dir="ltr">{v.sku}</span><span>{[v.size, v.colorName].filter(Boolean).join(" / ")}</span>
            <span className="text-sm text-neutral-500">محجوز: {v.reservedQty}</span>
            <form className="mr-auto flex gap-2" onSubmit={async (e) => {
              e.preventDefault(); report(await call(`/api/v1/admin/variants/${v.id}`, "PATCH", { stockQty: Number(new FormData(e.currentTarget).get("stock")) }));
            }}>
              <input name="stock" type="number" min="0" defaultValue={v.stockQty} className={`${inp} w-24`} aria-label="المخزون" />
              <button className="min-h-[44px] rounded-lg border px-3">حفظ المخزون</button>
            </form>
          </li>
        ))}
      </ul>
      <form className="flex flex-wrap items-end gap-2 rounded-xl border bg-white p-3" onSubmit={async (e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget);
        const r = await call(`/api/v1/admin/products/${product.id}/variants`, "POST", { sku: f.get("sku"), size: f.get("size") || undefined, colorName: f.get("color") || undefined, stockQty: Number(f.get("stock") || 0) });
        report(r); if (r.ok) window.location.reload();
      }}>
        <input name="sku" required placeholder="SKU" className={inp} dir="ltr" />
        <input name="size" placeholder="المقاس" className={`${inp} w-24`} />
        <input name="color" placeholder="اللون" className={`${inp} w-28`} />
        <input name="stock" type="number" min="0" placeholder="المخزون" className={`${inp} w-28`} />
        <button className="min-h-[44px] rounded-lg bg-black px-4 text-white">إضافة خيار</button>
      </form>
      <p className="text-sm text-neutral-600">ربط الأغطية والشواحن بموديلات الهواتف يتم حالياً عبر الواجهة البرمجية (PATCH /api/v1/admin/variants/:id مع compatibleModelIds)، وواجهته الرسومية تأتي لاحقاً.</p>
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </div>
  );
}

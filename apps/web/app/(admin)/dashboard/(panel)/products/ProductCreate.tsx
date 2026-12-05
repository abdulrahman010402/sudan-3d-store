"use client";
import { useState } from "react";

const cats = [["men-tshirts", "تيشيرتات رجالي"], ["men-hoodies", "هوديز رجالي"], ["women", "نسائي"], ["kids", "أطفال"], ["fashion-accessories", "إكسسوارات ملابس"],
  ["cases", "أغطية هواتف"], ["screen-protectors", "لواصق شاشة"], ["chargers", "شواحن"], ["earphones", "سماعات"], ["stands", "حوامل"]];

export function ProductCreate() {
  const [msg, setMsg] = useState<string | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); setMsg(null);
    const cat = String(f.get("categorySlug"));
    const phone = ["cases", "screen-protectors", "chargers", "earphones", "stands"].includes(cat);
    const sub = String(f.get("subtype") || "");
    const res = await fetch("/api/v1/admin/products", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      slug: f.get("slug"), categorySlug: cat, titleAr: f.get("titleAr"), productType: phone ? "PHONE_ACC" : cat === "fashion-accessories" ? "FASHION_ACC" : "APPAREL",
      basePriceSdg: Number(f.get("price")), dynamicAttributes: phone && sub ? { accessory_subtype: sub } : {} }) });
    const d = await res.json();
    if (res.status === 201) { window.location.href = `/dashboard/products/${d.id}`; return; }
    setMsg(d.error ?? "تحقق من البيانات");
  }
  const inp = "min-h-[44px] rounded-lg border px-3";
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2 rounded-xl border bg-white p-3">
      <input name="titleAr" required placeholder="اسم المنتج" className={inp} />
      <input name="slug" required placeholder="slug-english" pattern="[a-z0-9]+(-[a-z0-9]+)*" className={inp} dir="ltr" />
      <select name="categorySlug" className={inp} required>{cats.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <input name="subtype" placeholder="نوع الإكسسوار (shockproof_case, charger, earphones...)" className={inp} dir="ltr" />
      <input name="price" type="number" min="0" step="0.01" required placeholder="السعر ج.س" className={inp} />
      <button className="min-h-[44px] rounded-lg bg-black px-4 text-white">إضافة منتج</button>
      {msg && <span className="text-sm text-red-600" role="alert">{msg}</span>}
    </form>
  );
}

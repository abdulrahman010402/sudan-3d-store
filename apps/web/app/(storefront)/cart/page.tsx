"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useCart, writeCart } from "../../../lib/cart-client";

interface Line { variantId: string; qty: number; phoneModelId?: number; titleAr?: string; size?: string | null; colorName?: string | null; unitPriceSdg?: number; lineTotalSdg?: number; error?: string }
const ERR: Record<string, string> = {
  NOT_FOUND: "المنتج لم يعد متاحاً", QTY_INVALID: "الكمية غير صحيحة", OUT_OF_STOCK: "الكمية المطلوبة غير متوفرة",
  PHONE_MODEL_REQUIRED: "اختر موديل الهاتف", INCOMPATIBLE_PHONE_MODEL: "غير متوافق مع الموديل المختار",
};

export default function CartPage() {
  const items = useCart();
  const [data, setData] = useState<{ lines: Line[]; subtotalSdg: number; discountSdg?: number } | null>(null);
  useEffect(() => {
    if (!items.length) { setData({ lines: [], subtotalSdg: 0 }); return; }
    fetch("/api/v1/cart/price", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ items }) })
      .then((r) => r.json()).then(setData);
  }, [items]);
  const setQty = (i: number, qty: number) => writeCart(items.map((x, j) => (j === i ? { ...x, qty: Math.max(1, Math.min(20, qty)) } : x)));
  return (
    <main className="mx-auto max-w-2xl space-y-3 p-4">
      <h1 className="text-2xl font-bold">السلة</h1>
      {data && data.lines.length === 0 && <p>السلة فارغة.</p>}
      {data?.lines.map((l, i) => (
        <div key={i} className="rounded-xl border bg-white p-3">
          <div className="font-medium">{l.titleAr ?? "منتج"} {[l.size, l.colorName].filter(Boolean).join(" / ")}</div>
          {l.error && <div className="text-sm text-red-600">{ERR[l.error] ?? l.error}</div>}
          <div className="mt-2 flex items-center gap-2">
            <button className="min-h-[44px] min-w-[44px] rounded border" onClick={() => setQty(i, l.qty - 1)}>−</button>
            <span>{l.qty}</span>
            <button className="min-h-[44px] min-w-[44px] rounded border" onClick={() => setQty(i, l.qty + 1)}>+</button>
            <span className="mr-auto">{l.lineTotalSdg?.toLocaleString("ar-SD")} ج.س</span>
            <button className="min-h-[44px] rounded border px-3" onClick={() => writeCart(items.filter((_, j) => j !== i))}>حذف</button>
          </div>
        </div>
      ))}
      {data && data.lines.length > 0 && <div className="text-lg font-bold">{data.discountSdg ? <div data-testid="cart-bundle" className="text-green-700">خصم الإطلالة: -{data.discountSdg.toLocaleString("ar-SD")} ج.س</div> : null}المجموع: {(data.subtotalSdg - (data.discountSdg ?? 0)).toLocaleString("ar-SD")} ج.س (قبل الشحن)</div>}
      {data && data.lines.length > 0 && !data.lines.some((l) => l.error) && (
        <Link href="/checkout" className="flex min-h-[44px] items-center justify-center rounded-lg bg-black text-white">متابعة إلى إتمام الطلب</Link>
      )}
    </main>
  );
}

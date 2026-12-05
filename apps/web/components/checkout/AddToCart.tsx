"use client";
import { useState } from "react";
import Link from "next/link";
import { DeviceBar } from "./DeviceBar";
import { useMyDevice } from "../../lib/device";
import { addToCart } from "../../lib/cart-client";

export interface PdpVariant { id: string; sku: string; size: string | null; colorName: string | null; priceSdg: number; available: number; compatibleModelIds: number[] }

/** Blocks adding a model-specific accessory until a compatible device is chosen (FR-02.2 #3). The server re-checks in /cart/price. */
export function AddToCart({ needsModel, variants }: { needsModel: boolean; variants: PdpVariant[] }) {
  const { device } = useMyDevice();
  const [variantId, setVariantId] = useState(variants.find((v) => v.available > 0)?.id ?? variants[0]?.id ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const v = variants.find((x) => x.id === variantId);
  const label = (x: PdpVariant) => [x.size, x.colorName].filter(Boolean).join(" / ") || x.sku;

  let block: string | null = null;
  if (!v) block = "لا توجد خيارات متاحة";
  else if (v.available < 1) block = "نفدت الكمية";
  else if (needsModel && !device) block = "اختر موديل هاتفك أولاً لنتأكد أن المنتج يناسبه";
  else if (needsModel && device && !v.compatibleModelIds.includes(device.modelId)) block = `هذا الخيار غير متوافق مع ${device.brandName} ${device.modelName}`;

  return (
    <div className="space-y-3">
      {needsModel && <DeviceBar />}
      <select className="min-h-[44px] w-full rounded-lg border px-3" value={variantId} onChange={(e) => setVariantId(e.target.value)} aria-label="الخيار">
        {variants.map((x) => <option key={x.id} value={x.id}>{label(x)}{x.available < 1 ? " (نفدت)" : ""}</option>)}
      </select>
      <button className="min-h-[44px] w-full rounded-lg bg-black px-4 text-white disabled:opacity-40" disabled={!!block} data-testid="add-to-cart"
        onClick={() => { addToCart({ variantId, qty: 1, phoneModelId: needsModel ? device?.modelId : undefined }); setMsg("تمت الإضافة للسلة"); }}>
        أضف للسلة
      </button>
      {block && <p className="text-sm text-amber-700" data-testid="cart-block">{block}</p>}
      {msg && <p className="text-sm text-green-700">{msg} · <Link className="underline" href="/cart">عرض السلة</Link></p>}
    </div>
  );
}

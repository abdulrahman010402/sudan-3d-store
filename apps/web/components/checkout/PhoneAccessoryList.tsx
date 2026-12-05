"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { DeviceBar } from "./DeviceBar";
import { useMyDevice } from "../../lib/device";

interface Item { slug: string; titleAr: string; priceFromSdg: number; inStock: boolean; needsModel: boolean; compatible: boolean | null }

export function PhoneAccessoryList() {
  const { device } = useMyDevice();
  const [compatibleOnly, setCompatibleOnly] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  useEffect(() => {
    const q = new URLSearchParams({ category: "phone-accessories" });
    if (device) q.set("phoneModelId", String(device.modelId));
    if (device && compatibleOnly) q.set("compatibleOnly", "true");
    fetch(`/api/v1/products?${q}`).then((r) => r.json()).then((d) => setItems(d.items ?? []));
  }, [device, compatibleOnly]);
  return (
    <div className="space-y-4">
      <DeviceBar compatibleOnly={compatibleOnly} onToggle={setCompatibleOnly} />
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {items.map((p) => (
          <li key={p.slug} className="rounded-xl border bg-white p-3">
            <Link href={`/products/${p.slug}`} className="block min-h-[44px] font-medium">{p.titleAr}</Link>
            <div className="mt-1 text-sm text-neutral-600">{p.priceFromSdg.toLocaleString("ar-SD")} ج.س</div>
            {p.compatible === true && <span className="mt-2 inline-block rounded bg-green-100 px-2 py-1 text-xs text-green-800">متوافق مع جهازك</span>}
            {p.compatible === false && <span className="mt-2 inline-block rounded bg-neutral-100 px-2 py-1 text-xs text-neutral-500">غير متوافق مع جهازك</span>}
            {!p.inStock && <span className="mr-2 text-xs text-red-600">نفدت الكمية</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

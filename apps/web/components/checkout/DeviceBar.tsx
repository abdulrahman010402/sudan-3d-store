"use client";
import { useEffect, useState } from "react";
import { saveDevice, useMyDevice } from "../../lib/device";

interface Brand { id: number; name: string; models: { id: number; modelName: string }[] }

/** "جهازك الذكي": pick brand and model once; stored in localStorage and used across the storefront. */
export function DeviceBar({ compatibleOnly, onToggle }: { compatibleOnly?: boolean; onToggle?: (v: boolean) => void }) {
  const { device, ready } = useMyDevice();
  const [brands, setBrands] = useState<Brand[]>([]);
  const [brandId, setBrandId] = useState<number | "">("");
  const [editing, setEditing] = useState(false);
  useEffect(() => { fetch("/api/v1/devices/models").then((r) => r.json()).then((d) => setBrands(d.brands ?? [])); }, []);
  if (!ready) return <div className="h-16" />;
  const models = brands.find((b) => b.id === brandId)?.models ?? [];
  const showPicker = !device || editing;
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4" data-testid="device-bar">
      <div className="mb-2 font-semibold">جهازك الذكي 📱</div>
      {showPicker ? (
        <div className="flex flex-wrap gap-2">
          <select className="min-h-[44px] rounded-lg border px-3" value={brandId} aria-label="الماركة"
            onChange={(e) => setBrandId(e.target.value ? Number(e.target.value) : "")}>
            <option value="">اختر الماركة</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <select className="min-h-[44px] rounded-lg border px-3" disabled={!brandId} aria-label="الموديل" defaultValue=""
            onChange={(e) => {
              const m = models.find((x) => x.id === Number(e.target.value)); const b = brands.find((x) => x.id === brandId);
              if (m && b) { saveDevice({ brandId: b.id, brandName: b.name, modelId: m.id, modelName: m.modelName }); setEditing(false); }
            }}>
            <option value="">اختر الموديل</option>
            {models.map((m) => <option key={m.id} value={m.id}>{m.modelName}</option>)}
          </select>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <span>{device!.brandName} {device!.modelName}</span>
          <button className="min-h-[44px] rounded-lg border px-3" onClick={() => setEditing(true)}>تغيير</button>
          <button className="min-h-[44px] rounded-lg border px-3" onClick={() => saveDevice(null)}>مسح</button>
          {onToggle && (
            <label className="flex min-h-[44px] items-center gap-2">
              <input type="checkbox" checked={!!compatibleOnly} onChange={(e) => onToggle(e.target.checked)} />
              عرض المتوافق مع جهازي فقط
            </label>
          )}
        </div>
      )}
    </div>
  );
}

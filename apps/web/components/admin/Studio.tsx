"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import CanvasInner from "../three-d/CanvasInner";

const StudioScene = dynamic(() => import("./StudioScene"), { ssr: false });
type Spot = { key: string; position: [number, number, number]; labelAr: string; descriptionAr: string };
export type StudioAsset = { id: string; glbUrl: string; posterUrl: string | null; sizeKb: number; isPrimary: boolean; camera: { position?: [number, number, number]; fov?: number; light?: number }; hotspots: { id: string; position: [number, number, number]; labelAr: string; descriptionAr: string | null }[] };
export type StudioProduct = { id: string; titleAr: string; productType: string; heroBgHex: string; isFeaturedHero: boolean; assets: StudioAsset[] };

const toSpots = (a?: StudioAsset): Spot[] => (a?.hotspots ?? []).map((h) => ({ key: h.id, position: h.position, labelAr: h.labelAr, descriptionAr: h.descriptionAr ?? "" }));

/** 3D studio (FR-08.1): upload a .glb, preview it live, set light, default camera and Hero colour, and place hotspots by clicking on the model. */
export function Studio({ product }: { product: StudioProduct }) {
  const router = useRouter();
  const [ai, setAi] = useState(0), asset = product.assets[ai];
  const [spots, setSpots] = useState<Spot[]>(toSpots(asset)), [active, setActive] = useState<string | null>(null), [placing, setPlacing] = useState(false);
  const [light, setLight] = useState(asset?.camera.light ?? 1), [bg, setBg] = useState(product.heroBgHex), [feat, setFeat] = useState(product.isFeaturedHero);
  const [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const pickAsset = (k: number) => { setAi(k); const a = product.assets[k]; setSpots(toSpots(a)); setActive(null); setLight(a?.camera.light ?? 1); setMsg(null); };
  const say = (m: string) => setMsg(m);
  async function call(url: string, method: string, body?: unknown, form?: FormData) {
    setBusy(true);
    try { const r = await fetch(url, { method, headers: form ? undefined : { "content-type": "application/json" }, body: form ?? (body ? JSON.stringify(body) : undefined) });
      const j = await r.json().catch(() => ({})); return { ok: r.ok, status: r.status, j }; } finally { setBusy(false); }
  }
  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const glb = f.get("glb");
    if (!(glb instanceof File) || !glb.size) { say("اختر ملف .glb أولاً"); return; }
    if (glb.size > 2.5 * 1024 * 1024) { say("الملف أكبر من 2.5 ميغابايت"); return; }
    if (!(f.get("poster") as File)?.size) f.delete("poster");
    const r = await call(`/api/v1/admin/products/${product.id}/assets-3d`, "POST", undefined, f);
    if (!r.ok) { say(`فشل الرفع: ${r.j.error ?? r.status}`); return; } say("تم رفع النموذج ✓"); router.refresh();
  }
  const upd = (key: string, patch: Partial<Spot>) => setSpots((s) => s.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  async function saveSpots() {
    if (!asset) return; if (spots.some((s) => !s.labelAr.trim())) { say("كل نقطة تحتاج عنواناً"); return; }
    const r = await call(`/api/v1/admin/assets-3d/${asset.id}/hotspots`, "PUT", { hotspots: spots.map((s) => ({ position: s.position, labelAr: s.labelAr, descriptionAr: s.descriptionAr || undefined })) });
    say(r.ok ? `تم حفظ ${spots.length} نقطة ✓` : `تعذر الحفظ: ${r.j.error ?? r.status}`); if (r.ok) router.refresh();
  }
  async function saveView() { if (!asset) return; const c = window.__studioCam?.(); if (!c) return; const r = await call(`/api/v1/admin/assets-3d/${asset.id}`, "PATCH", { cameraDefaults: { position: c.position, fov: c.fov, light } }); say(r.ok ? "تم حفظ زاوية الكاميرا والإضاءة ✓" : "تعذر الحفظ"); if (r.ok) router.refresh(); }
  async function saveHero() { const r = await call(`/api/v1/admin/products/${product.id}`, "PATCH", { heroBgHex: bg, isFeaturedHero: feat }); say(r.ok ? "تم حفظ إعدادات الـ Hero ✓" : r.status === 409 ? "الحد الأقصى 6 منتجات في الـ Hero" : "تعذر الحفظ"); }
  const cam = asset?.camera.position ? { position: asset.camera.position, fov: asset.camera.fov ?? 40 } : { position: [0, 0.4, 4] as [number, number, number], fov: 40 };
  // Mount-time camera only. Remounting the Canvas when the saved camera changes trips drei's Html removeChild
  // cleanup (NotFoundError), so the Canvas stays mounted and StudioScene applies camera changes imperatively.
  const camInit = useRef(cam).current;
  return (
    <div className="space-y-4" data-testid="studio">
      <h1 className="text-xl font-bold">استوديو 3D: {product.titleAr}</h1>
      <form onSubmit={upload} className="flex flex-wrap items-end gap-3 rounded-xl border p-3">
        <label className="text-sm">ملف النموذج (.glb، حتى 2.5 ميغا)<input data-testid="studio-glb" name="glb" type="file" accept=".glb" className="block min-h-[44px]" /></label>
        <label className="text-sm">صورة بديلة للوضع الخفيف (.webp)<input name="poster" type="file" accept="image/*" className="block min-h-[44px]" /></label>
        <button disabled={busy} data-testid="studio-upload" className="min-h-[44px] rounded-lg bg-black px-4 text-white">رفع</button>
      </form>
      {product.assets.length > 1 && <div role="tablist" className="flex gap-2">{product.assets.map((a, k) => <button key={a.id} role="tab" aria-selected={k === ai} onClick={() => pickAsset(k)} className={`min-h-[44px] rounded-lg border px-3 ${k === ai ? "bg-black text-white" : ""}`}>نموذج {k + 1}{a.isPrimary ? " ★" : ""}</button>)}</div>}
      {!asset ? <p>لا يوجد نموذج 3D لهذا المنتج بعد. ارفع ملف .glb للبدء.</p> : (
        <div className="grid gap-4 md:grid-cols-[1fr_20rem]">
          <div>
            <div data-testid="studio-stage" className="relative h-[420px] overflow-hidden rounded-xl" style={{ background: bg, cursor: placing ? "crosshair" : "grab" }}>
              <CanvasInner camera={camInit} onLost={() => say("فقد المتصفح سياق WebGL، أعد تحميل الصفحة")}>
                <StudioScene camera={cam} glbUrl={asset.glbUrl} productType={product.productType} bg={bg} light={light} spots={spots} active={active} placing={placing}
                  onPlace={(p) => { const k = crypto.randomUUID(); if (spots.length >= 12) { say("الحد الأقصى 12 نقطة"); return; } setSpots((s) => [...s, { key: k, position: p, labelAr: `نقطة ${s.length + 1}`, descriptionAr: "" }]); setActive(k); setPlacing(false); }} onPick={setActive} />
              </CanvasInner>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button data-testid="studio-place" aria-pressed={placing} onClick={() => setPlacing((v) => !v)} className={`min-h-[44px] rounded-lg border px-4 ${placing ? "bg-amber-400" : ""}`}>{placing ? "انقر على النموذج لوضع النقطة…" : "إضافة نقطة"}</button>
              <label className="flex items-center gap-2 text-sm">الإضاءة<input data-testid="studio-light" type="range" min={0.2} max={4} step={0.1} value={light} onChange={(e) => setLight(Number(e.target.value))} className="h-11" /> {light.toFixed(1)}</label>
              <button data-testid="studio-saveview" onClick={saveView} className="min-h-[44px] rounded-lg border px-4">حفظ الزاوية والإضاءة</button>
              {!asset.isPrimary && <button onClick={async () => { const r = await call(`/api/v1/admin/assets-3d/${asset.id}`, "PATCH", { isPrimary: true }); say(r.ok ? "أصبح النموذج الأساسي ✓" : "تعذر"); router.refresh(); }} className="min-h-[44px] rounded-lg border px-4">جعله الأساسي</button>}
              <button data-testid="studio-delete" onClick={async () => { if (!confirm("حذف هذا النموذج ونقاطه؟")) return; const r = await call(`/api/v1/admin/assets-3d/${asset.id}`, "DELETE"); say(r.ok ? "تم الحذف" : "تعذر الحذف"); setAi(0); router.refresh(); }} className="min-h-[44px] rounded-lg border border-red-600 px-4 text-red-700">حذف النموذج</button>
            </div>
            <p className="mt-1 text-xs text-neutral-600">{asset.sizeKb} KB • الإحداثيات بالفضاء الموحد للعارض (النموذج في المنتصف داخل مكعب 1.7)</p>
          </div>
          <aside className="space-y-3">
            <div className="rounded-xl border p-3">
              <h2 className="mb-2 font-bold">النقاط التفاعلية ({spots.length})</h2>
              <ul className="space-y-2" data-testid="studio-spots">
                {spots.map((s, i) => (
                  <li key={s.key} data-testid="studio-spot" className={`space-y-1 rounded-lg border p-2 ${active === s.key ? "border-amber-500 bg-amber-50" : ""}`} onClick={() => setActive(s.key)}>
                    <div className="flex items-center gap-2"><b>{i + 1}</b><input aria-label="العنوان" data-testid="studio-label" value={s.labelAr} maxLength={80} onChange={(e) => upd(s.key, { labelAr: e.target.value })} className="min-h-[44px] flex-1 rounded border px-2" />
                      <button aria-label="حذف النقطة" data-testid="studio-spot-del" onClick={(e) => { e.stopPropagation(); setSpots((x) => x.filter((y) => y.key !== s.key)); }} className="min-h-[44px] min-w-[44px] rounded border">✕</button></div>
                    <textarea aria-label="الوصف" value={s.descriptionAr} maxLength={300} onChange={(e) => upd(s.key, { descriptionAr: e.target.value })} className="w-full rounded border px-2" rows={2} />
                    <div dir="ltr" className="font-mono text-xs text-neutral-600">x {s.position[0]} • y {s.position[1]} • z {s.position[2]}</div>
                  </li>))}
              </ul>
              <button data-testid="studio-save" disabled={busy} onClick={saveSpots} className="mt-2 min-h-[44px] w-full rounded-lg bg-black px-4 text-white">حفظ النقاط</button>
            </div>
            <div className="space-y-2 rounded-xl border p-3">
              <h2 className="font-bold">الـ Hero</h2>
              <label className="flex items-center gap-2 text-sm">لون الخلفية<input data-testid="studio-bg" type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-11 w-16" /></label>
              <label className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={feat} onChange={(e) => setFeat(e.target.checked)} /> عرضه في الـ Hero (حتى 6)</label>
              <button data-testid="studio-savehero" onClick={saveHero} className="min-h-[44px] w-full rounded-lg border px-4">حفظ</button>
            </div>
          </aside>
        </div>)}
      <p data-testid="studio-msg" role="status" className="min-h-[1.5rem] text-sm">{msg}</p>
    </div>
  );
}

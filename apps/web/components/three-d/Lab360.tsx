"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addToCart } from "../../lib/cart-client";
import { SceneCanvas } from "./SceneCanvas";
import type { LabItem } from "../../lib/hero";

const LabScene = dynamic(() => import("./LabScene"), { ssr: false });
const fmt = (n: number) => n.toLocaleString("ar-SD");

/** 360 Inspector Lab (FR-01.5): dark stage, free rotation and zoom, clickable spec hotspots, colour/edition switch, Reset. Lite Mode lists the specs instead of 3D markers. */
export function Lab360({ items }: { items: LabItem[] }) {
  const router = useRouter();
  const [i, setI] = useState(0), [spot, setSpot] = useState<string | null>(null), [color, setColor] = useState<string | null>(null), [pick, setPick] = useState<string | null>(null), [msg, setMsg] = useState<string | null>(null);
  const it = items[i]!, hs = it.hotspots, cur = hs.find((h) => h.id === spot) ?? null, tint = it.colors.find((c) => c.variantId === color)?.hex ?? null;
  const select = (k: number) => { setI(k); setSpot(null); setColor(null); setPick(null); setMsg(null); };
  function buy() {
    if (it.needsModel) { router.push(`/products/${it.slug}`); return; }
    const vid = color ?? pick, o = it.options.find((x) => x.variantId === vid) ?? (it.options.length === 1 ? it.options[0] : undefined);
    if (!o) { setMsg("اختر اللون أو الإصدار أولاً"); return; }
    if (o.available < 1) { setMsg("نفدت الكمية"); return; }
    addToCart({ variantId: o.variantId, qty: 1 }); setMsg("تمت الإضافة للسلة ✓");
  }
  return (
    <section data-testid="lab" aria-label="مختبر المعاينة 360" className="bg-[#0b0b10] py-6 text-white">
      <div className="mx-auto max-w-5xl space-y-3 px-4">
        <h2 className="text-2xl font-bold">مختبر المعاينة 360°</h2>
        <div role="tablist" className="flex gap-2 overflow-x-auto">
          {items.map((p, k) => <button key={p.id} role="tab" aria-selected={k === i} data-testid="lab-tab" onClick={() => select(k)} className={`min-h-[44px] shrink-0 rounded-lg border px-3 ${k === i ? "bg-white text-black" : "border-white/40"}`}>{p.titleAr}</button>)}
        </div>
        <div className="relative">
          <SceneCanvas id="lab" title={it.titleAr} bg="#0b0b10" fg="#ffffff" posterUrl={it.posterUrl} height={360} camera={it.camera ?? { position: [0, 0.4, 4], fov: 40 }}>
            <LabScene key={it.id} glbUrl={it.glbUrl} productType={it.productType} tint={tint} hotspots={hs} active={spot} onPick={setSpot} />
          </SceneCanvas>
          <button data-testid="lab-reset" onClick={() => window.__labReset?.()} className="absolute bottom-2 end-2 min-h-[44px] rounded-lg bg-white/90 px-4 text-black">إعادة الضبط</button>
          <span className="pointer-events-none absolute bottom-2 start-2 rounded bg-black/60 px-2 py-1 text-xs">اسحب للتدوير • قرّب بالقرص</span>
        </div>
        {hs.length > 0 && (
          <div data-testid="lab-spec" role="status" className="min-h-[4.5rem] rounded-xl border border-white/20 p-3">
            {cur ? <><h3 className="font-bold text-amber-300">{hs.indexOf(cur) + 1}. {cur.labelAr}</h3><p className="text-sm text-white/80">{it.hotspots.find((h) => h.id === cur.id)?.descriptionAr}</p></> : <p className="text-sm text-white/60">اضغط على نقطة مرقمة في النموذج لعرض المواصفة</p>}
            <ul data-testid="lab-spec-list" className="mt-2 flex flex-wrap gap-2">{hs.map((h, k) => <li key={h.id}><button onClick={() => setSpot(h.id)} className="min-h-[44px] rounded-lg border border-white/30 px-3 text-sm">{k + 1}. {h.labelAr}</button></li>)}</ul>
          </div>)}
        {it.colors.length > 0 && (
          <div role="radiogroup" aria-label="اللون أو الإصدار" className="flex flex-wrap items-center gap-2">
            {it.colors.map((c) => <button key={c.variantId} role="radio" aria-checked={color === c.variantId} data-testid="lab-color" onClick={() => { setColor(c.variantId); setMsg(null); }}
              className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-3 ${color === c.variantId ? "border-white bg-white/20" : "border-white/40"}`}><span className="h-5 w-5 rounded-full border" style={{ background: c.hex }} />{c.name}</button>)}
          </div>)}
        {!it.needsModel && it.colors.length === 0 && it.options.length > 1 && (
          <div role="radiogroup" aria-label="الإصدار" className="flex flex-wrap gap-2">
            {it.options.map((o) => <button key={o.variantId} role="radio" aria-checked={pick === o.variantId} disabled={o.available < 1} onClick={() => { setPick(o.variantId); setMsg(null); }} className={`min-h-[44px] rounded-lg border px-3 ${pick === o.variantId ? "bg-white text-black" : "border-white/40"} disabled:opacity-40`}>{o.label}</button>)}
          </div>)}
        <div className="flex flex-wrap items-center gap-2">
          <span data-testid="lab-price" className="text-lg font-bold">{fmt(it.priceSdg)} ج.س</span>
          <button data-testid="lab-buy" onClick={buy} className="min-h-[44px] rounded-lg bg-amber-400 px-5 font-bold text-black">{it.needsModel ? "اختر موديل هاتفك" : "أضف للسلة"}</button>
          <Link href={`/products/${it.slug}`} className="flex min-h-[44px] items-center rounded-lg border border-white/40 px-4">التفاصيل</Link>
          <span data-testid="lab-msg" role="status" className="text-sm">{msg}</span>
        </div>
      </div>
    </section>
  );
}

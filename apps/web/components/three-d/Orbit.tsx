"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { addToCart } from "../../lib/cart-client";
import { SceneCanvas } from "./SceneCanvas";
import type { HeroProduct } from "./Hero";

const OrbitScene = dynamic(() => import("./OrbitScene"), { ssr: false });
const fmt = (n: number) => n.toLocaleString("ar-SD");
const BG = "#14213d";

/** 3D Orbit Carousel (FR-01.4): products sit on a ring in ONE canvas. The bottom "Drag the Wheel" strip turns the ring (touch or mouse, keyboard arrows too). */
export function Orbit({ items }: { items: HeroProduct[] }) {
  const router = useRouter(), n = items.length, posRef = useRef(0), strip = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(0), [paused, setPaused] = useState(false), [pick, setPick] = useState<string | null>(null), [msg, setMsg] = useState<string | null>(null);
  const drag = useRef<{ x: number; p: number } | null>(null);
  const idx = ((Math.round(pos) % n) + n) % n, it = items[idx]!;
  const set = (p: number) => { posRef.current = p; setPos(p); setPick(null); setMsg(null); };
  useEffect(() => {
    if (paused || n < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setPaused(true); return; }
    const id = setInterval(() => { if (drag.current || document.hidden) return; posRef.current += 0.012; setPos(posRef.current); }, 30);
    return () => clearInterval(id);
  }, [paused, n]);
  const onDown = (e: React.PointerEvent) => { (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, p: posRef.current }; setPaused(true); };
  const onMove = (e: React.PointerEvent) => { const d = drag.current; if (!d) return; const w = strip.current?.clientWidth ?? 300; set(d.p - ((e.clientX - d.x) / w) * n); };
  const onUp = () => { drag.current = null; set(Math.round(posRef.current)); };
  function buy() {
    if (it.needsModel) { router.push(`/products/${it.slug}`); return; }
    const o = it.options.find((x) => x.variantId === pick) ?? (it.options.length === 1 ? it.options[0] : undefined);
    if (!o) { setMsg("اختر المقاس أو الخيار أولاً"); return; }
    if (o.available < 1) { setMsg("نفدت الكمية"); return; }
    addToCart({ variantId: o.variantId, qty: 1 }); setMsg("تمت الإضافة للسلة ✓");
  }
  return (
    <section data-testid="orbit" aria-label="المدار" className="mx-auto max-w-5xl space-y-3 px-4 py-6" onKeyDown={(e) => { if (e.key === "ArrowLeft") set(Math.round(posRef.current) + 1); else if (e.key === "ArrowRight") set(Math.round(posRef.current) - 1); }}>
      <h2 className="text-2xl font-bold">المدار</h2>
      <SceneCanvas id="orbit" title={it.titleAr} bg={BG} fg="#ffffff" posterUrl={it.posterUrl} height={340} camera={{ position: [0, 1.4, 6.2], fov: 40 }}>
        <OrbitScene items={items.map((p) => ({ id: p.id, glbUrl: p.glbUrl, productType: p.productType }))} posRef={posRef} dark />
      </SceneCanvas>
      <div className="grid gap-2 rounded-2xl bg-neutral-100 p-3 text-black sm:grid-cols-2">
        <div><h3 data-testid="orbit-title" className="text-xl font-bold">{it.titleAr}</h3>
          <p data-testid="orbit-price" className="text-lg">{fmt(it.priceSdg)} ج.س{it.compareAtSdg ? <s className="ms-2 text-sm text-neutral-500">{fmt(it.compareAtSdg)}</s> : null}</p>
          <p dir="ltr" data-testid="orbit-progress" className="text-start font-mono text-sm">{String(idx + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}</p></div>
        <div className="space-y-2">
          {!it.needsModel && it.options.length > 1 && (
            <div role="radiogroup" aria-label="المقاس" className="flex flex-wrap gap-2">
              {it.options.map((o) => <button key={o.variantId} role="radio" aria-checked={pick === o.variantId} disabled={o.available < 1} onClick={() => { setPick(o.variantId); setMsg(null); }}
                className={`min-h-[44px] min-w-[44px] rounded-lg border px-3 ${pick === o.variantId ? "bg-black text-white" : "bg-white"} disabled:line-through disabled:opacity-40`}>{o.label}</button>)}
            </div>)}
          <div className="flex gap-2">
            <button data-testid="orbit-buy" onClick={buy} className="min-h-[44px] flex-1 rounded-lg bg-black px-4 font-bold text-white">{it.needsModel ? "اختر موديل هاتفك" : "أضف للسلة"}</button>
            <Link data-testid="orbit-details" href={`/products/${it.slug}`} className="flex min-h-[44px] items-center rounded-lg border bg-white px-4">التفاصيل الكاملة</Link>
          </div>
          <p data-testid="orbit-msg" role="status" className="min-h-[1.5rem] text-sm">{msg}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div ref={strip} data-testid="orbit-wheel" role="slider" tabIndex={0} aria-label="اسحب العجلة" aria-valuemin={1} aria-valuemax={n} aria-valuenow={idx + 1}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} style={{ touchAction: "none", backgroundPosition: `${-pos * 40}px 0`, backgroundImage: "repeating-linear-gradient(90deg,#888 0 2px,transparent 2px 20px)" }}
          className="flex h-14 flex-1 cursor-grab select-none items-center justify-center rounded-full border bg-white text-sm text-neutral-600">اسحب العجلة ⟷</div>
        <button data-testid="orbit-pause" aria-pressed={paused} onClick={() => setPaused((v) => !v)} className="min-h-[56px] rounded-lg border px-4">{paused ? "تشغيل" : "إيقاف مؤقت"}</button>
      </div>
    </section>
  );
}

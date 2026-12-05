"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { addToCart } from "../../lib/cart-client";
import { setModal } from "./contextBudget";
import { ModelViewer } from "./ModelViewer";
import type { HeroProduct } from "./Hero";

const fmt = (n: number) => n.toLocaleString("ar-SD");
const pad = (n: number) => String(n).padStart(2, "0");
const tick = (on: boolean) => {
  if (!on) return;
  try { const A = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext, c = new A(), o = c.createOscillator(), g = c.createGain();
    o.frequency.value = 520; g.gain.value = 0.04; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.05); setTimeout(() => c.close(), 200); } catch { /* sound is optional */ }
};

/** Interactive Hang Rail (FR-01.2). Garments hang from a bar with a price tag; the rail scrolls by drag/swipe and drifts slowly until paused.
 *  Clicking a piece opens a quick view with ONE 3D viewer (drag to rotate 360), sizes and add-to-cart. The rail itself is light DOM, so it costs no WebGL context. */
export function HangRail({ kind, items }: { kind: "apparel" | "bags"; items: HeroProduct[] }) {
  const router = useRouter(), box = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false), [sound, setSound] = useState(false), [replay, setReplay] = useState(0), [cur, setCur] = useState(0);
  const [open, setOpen] = useState<HeroProduct | null>(null), [pick, setPick] = useState<string | null>(null), [msg, setMsg] = useState<string | null>(null), [reduce, setReduce] = useState(false);
  const n = items.length, title = kind === "apparel" ? "على الشريط" : "شريط الحقائب والإكسسوارات";
  useEffect(() => { const m = window.matchMedia("(prefers-reduced-motion: reduce)"); setReduce(m.matches); if (m.matches) setPaused(true); }, []);
  const centered = useCallback(() => {
    const el = box.current; if (!el) return;
    const cr = el.getBoundingClientRect(), rtl = getComputedStyle(el).direction === "rtl", edge = rtl ? cr.right : cr.left; let best = 0, bd = Infinity;
    Array.from(el.children).forEach((c, k) => { const r = (c as HTMLElement).getBoundingClientRect(), d = Math.abs((rtl ? r.right : r.left) - edge); if (d < bd) { bd = d; best = k; } });
    setCur(best);
  }, []);
  useEffect(() => { // slow drift toward the end, stops when paused, hidden, or the quick view is open
    if (paused || open || n < 2) return;
    const id = setInterval(() => { const el = box.current; if (!el || document.hidden) return; const max = el.scrollWidth - el.clientWidth; const dir = getComputedStyle(el).direction === "rtl" ? -1 : 1;
      if (Math.abs(el.scrollLeft) >= max - 2) el.scrollTo({ left: 0, behavior: "smooth" }); else el.scrollBy({ left: dir * 3 }); }, 30);
    return () => clearInterval(id);
  }, [paused, open, n]);
  useEffect(() => { if (!open) return; setModal(true); return () => setModal(false); }, [open]);
  useEffect(() => { if (!open) return; const f = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null); window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, [open]);

  function add() {
    if (!open) return;
    if (open.needsModel) { router.push(`/products/${open.slug}`); return; }
    const o = open.options.find((x) => x.variantId === pick) ?? (open.options.length === 1 ? open.options[0] : undefined);
    if (!o) { setMsg("اختر المقاس أو الخيار أولاً"); return; }
    if (o.available < 1) { setMsg("نفدت الكمية"); return; }
    addToCart({ variantId: o.variantId, qty: 1 }); tick(sound); setMsg("تمت الإضافة للسلة ✓");
  }
  const dark = open ? open.bgHex < "#888888" : false;
  return (
    <section data-testid={`rail-${kind}`} aria-label={title} className="mx-auto max-w-5xl px-4 py-6">
      <h2 className="mb-2 text-2xl font-bold">{title}</h2>
      <div className="relative">
        <div className="h-2 rounded-full bg-neutral-700" aria-hidden />
        <div ref={box} key={replay} data-testid="rail-track" onScroll={centered} onPointerDown={() => setPaused(true)} tabIndex={0} aria-label="اسحب لتمرير الشريط"
          className="rail-track -mt-1 flex gap-4 overflow-x-auto pb-4 pt-0" style={{ scrollbarWidth: "none" }}>
          {items.map((p, k) => (
            <button key={p.id} data-testid="rail-item" onClick={() => { setOpen(p); setPick(null); setMsg(null); tick(sound); }}
              className="rail-hang group flex w-44 shrink-0 flex-col items-center text-start" style={{ animationDelay: reduce ? "0s" : `${k * 90}ms` }}>
              <svg width="48" height="26" viewBox="0 0 48 26" aria-hidden><path d="M24 2c4 0 6 3 3 6l-3 3M24 11L3 23h42z" fill="none" stroke="#888" strokeWidth="2" /></svg>
              <div className="flex h-44 w-44 items-center justify-center overflow-hidden rounded-lg" style={{ background: p.bgHex }}>
                {p.posterUrl /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={p.posterUrl} alt={p.titleAr} loading="lazy" className="h-full w-full object-contain" /> : <span className="px-2 text-center text-sm" style={{ color: "#fff" }}>{p.titleAr}</span>}
              </div>
              <div className="-mt-2 rounded border bg-white px-3 py-1 text-center shadow">
                <div className="text-sm font-bold text-black">{p.titleAr}</div>
                <div className="text-sm text-black" data-testid="rail-price">{fmt(p.priceSdg)} ج.س{p.compareAtSdg ? <s className="ms-1 text-xs text-neutral-500">{fmt(p.compareAtSdg)}</s> : null}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
      <div data-testid="rail-controls" className="mt-1 flex flex-wrap items-center justify-between gap-2" role="group" aria-label="تحكم الشريط">
        <span data-testid="rail-progress" dir="ltr" className="min-h-[44px] content-center px-2 font-mono">{pad(cur + 1)} / {pad(n)}</span>
        <button data-testid="rail-pause" aria-pressed={paused} onClick={() => setPaused((v) => !v)} className="min-h-[44px] rounded-lg border px-4">{paused ? "تشغيل الشريط" : "إيقاف الشريط"}</button>
        <button data-testid="rail-sound" aria-pressed={sound} onClick={() => { setSound((v) => !v); tick(!sound); }} className="min-h-[44px] rounded-lg border px-4">{sound ? "الصوت: يعمل" : "الصوت: مكتوم"}</button>
        <button data-testid="rail-replay" onClick={() => { setReplay((v) => v + 1); setCur(0); setPaused(reduce); tick(sound); }} className="min-h-[44px] rounded-lg border px-4">إعادة العرض</button>
      </div>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={open.titleAr} data-testid="rail-modal" className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onClick={() => setOpen(null)}>
          <div className="max-h-[95vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-2xl bg-white p-4 text-black sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between"><h3 className="text-xl font-bold">{open.titleAr}</h3><button data-testid="rail-close" onClick={() => setOpen(null)} className="min-h-[44px] min-w-[44px] rounded-lg border" aria-label="إغلاق">✕</button></div>
            <ModelViewer id={`rail-qv-${kind}`} title={open.titleAr} bg={open.bgHex} productType={open.productType} asset={{ glbUrl: open.glbUrl, posterUrl: open.posterUrl, camera: open.camera ?? undefined }} height={280} modal />
            <p className="text-lg font-bold">{fmt(open.priceSdg)} ج.س{open.compareAtSdg ? <s className="ms-2 text-sm text-neutral-500">{fmt(open.compareAtSdg)}</s> : null}</p>
            {!open.needsModel && open.options.length > 1 && (
              <div role="radiogroup" aria-label="المقاس" className="flex flex-wrap gap-2">
                {open.options.map((o) => <button key={o.variantId} role="radio" aria-checked={pick === o.variantId} disabled={o.available < 1} onClick={() => { setPick(o.variantId); setMsg(null); }}
                  className={`min-h-[44px] min-w-[44px] rounded-lg border px-3 ${pick === o.variantId ? "bg-black text-white" : ""} disabled:line-through disabled:opacity-40`}>{o.label}</button>)}
              </div>
            )}
            <div className="flex gap-2">
              <button data-testid="rail-add" onClick={add} className="min-h-[44px] flex-1 rounded-lg bg-black px-4 font-bold text-white">{open.needsModel ? "اختر موديل هاتفك" : "أضف للسلة"}</button>
              <Link href={`/products/${open.slug}`} className="flex min-h-[44px] items-center rounded-lg border px-4">التفاصيل</Link>
              {msg === "تمت الإضافة للسلة ✓" && <Link href="/cart" data-testid="rail-cart" className="flex min-h-[44px] items-center rounded-lg border px-4">السلة</Link>}
            </div>
            <p data-testid="rail-msg" role="status" className="min-h-[1.5rem] text-sm">{msg}</p>
          </div>
        </div>
      )}
      <style>{`.rail-track::-webkit-scrollbar{display:none}.rail-hang{transform-origin:top center;animation:railIn .7s ease-out both}.rail-hang:hover{animation:railSwing 1.2s ease-in-out}@keyframes railIn{from{opacity:0;transform:translateY(-40px) rotate(-6deg)}to{opacity:1;transform:none}}@keyframes railSwing{0%,100%{transform:rotate(0)}30%{transform:rotate(4deg)}65%{transform:rotate(-3deg)}}@media (prefers-reduced-motion:reduce){.rail-hang{animation:none!important}}`}</style>
    </section>
  );
}

"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { readableText, shade } from "@store/shared";
import { addToCart } from "../../lib/cart-client";
import { SceneCanvas } from "./SceneCanvas";

const HeroScene = dynamic(() => import("./HeroScene"), { ssr: false });
export type HeroProduct = {
  id: string; slug: string; titleAr: string; productType: string; bgHex: string; priceSdg: number; compareAtSdg: number | null; discountPct: number; needsModel: boolean;
  options: { variantId: string; label: string; available: number; priceSdg: number }[]; glbUrl: string | null; posterUrl: string | null; camera: { position?: [number, number, number]; fov?: number } | null;
};
const fmt = (n: number) => n.toLocaleString("ar-SD");
const pad = (n: number) => String(n).padStart(2, "0");

/** Dynamic Color-Shifting Hero (FR-01.1): the background takes the product's colour, the text colour is chosen for WCAG AA, one WebGL canvas serves all products. */
export function Hero({ items }: { items: HeroProduct[] }) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [reduce, setReduce] = useState(false);
  useEffect(() => { setReduce(window.matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);
  const n = items.length, it = items[i]!, fg = readableText(it.bgHex);
  const go = (k: number) => { setI((v) => (v + k + n) % n); setPick(null); setMsg(null); };
  const to = (k: number) => { setI(k); setPick(null); setMsg(null); };
  const multi = it.options.length > 1;
  function buy() {
    if (it.needsModel) { router.push(`/products/${it.slug}`); return; }
    const opt = it.options.find((o) => o.variantId === pick) ?? (it.options.length === 1 ? it.options[0] : undefined);
    if (!opt) { setMsg("اختر المقاس أو الخيار أولاً"); return; }
    if (opt.available < 1) { setMsg("نفدت الكمية"); return; }
    addToCart({ variantId: opt.variantId, qty: 1 }); router.push("/cart");
  }
  return (
    <section data-testid="hero" tabIndex={0} aria-roledescription="carousel" aria-label="منتجات مميزة"
      onKeyDown={(e) => { if (e.key === "ArrowLeft") go(1); else if (e.key === "ArrowRight") go(-1); }}
      className="overflow-hidden outline-none" style={{ background: it.bgHex, color: fg, transition: "background-color .6s ease, color .6s ease" }}>
      <div className="mx-auto grid max-w-5xl md:grid-cols-2">
        <div className="relative" style={{ background: `radial-gradient(circle at 50% 45%, ${shade(it.bgHex, 0.22)} 0%, ${it.bgHex} 70%)`, transition: "background .6s ease" }}>
          <SceneCanvas id="hero" title={it.titleAr} bg="transparent" fg={fg} posterUrl={it.posterUrl} height={380} camera={it.camera}>
            <HeroScene items={items.map((p) => ({ id: p.id, glbUrl: p.glbUrl, productType: p.productType, dark: readableText(p.bgHex) === "#ffffff" }))} index={i} reduceMotion={reduce} />
          </SceneCanvas>
        </div>
        <div className="space-y-4 p-5" data-testid="hero-text">
          <div className="text-sm" data-testid="hero-progress" aria-live="polite">{pad(i + 1)} / {pad(n)}</div>
          <h2 className="text-3xl font-bold" data-testid="hero-title">{it.titleAr}</h2>
          <div className="flex items-baseline gap-3" data-testid="hero-price">
            <span className="text-2xl font-bold">{fmt(it.priceSdg)} ج.س</span>
            {it.compareAtSdg && <><s className="text-lg">{fmt(it.compareAtSdg)}</s><span className="rounded border px-2 text-sm" style={{ borderColor: fg }}>خصم {it.discountPct}%</span></>}
          </div>
          {!it.needsModel && multi && (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="المقاس">
              {it.options.map((o) => (
                <button key={o.variantId} role="radio" aria-checked={pick === o.variantId} disabled={o.available < 1} onClick={() => { setPick(o.variantId); setMsg(null); }}
                  className="min-h-[44px] min-w-[44px] rounded-lg border-2 px-3 disabled:line-through disabled:opacity-100" style={{ borderColor: fg, background: pick === o.variantId ? fg : "transparent", color: pick === o.variantId ? it.bgHex : fg }}>{o.label}</button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={buy} data-testid="hero-buy" className="min-h-[44px] rounded-lg px-6 font-bold" style={{ background: fg, color: it.bgHex }}>{it.needsModel ? "اختر موديل هاتفك" : "اشترِ الآن"}</button>
            <Link href={`/products/${it.slug}`} className="flex min-h-[44px] items-center rounded-lg border-2 px-4" style={{ borderColor: fg }}>التفاصيل</Link>
          </div>
          {msg && <p role="alert" className="text-sm font-bold" data-testid="hero-msg">{msg}</p>}
          <div className="flex items-center gap-2" data-testid="hero-controls">
            <button aria-label="السابق" onClick={() => go(-1)} className="min-h-[44px] min-w-[44px] rounded-full border-2 text-xl" style={{ borderColor: fg }}>→</button>
            <button aria-label="التالي" onClick={() => go(1)} data-testid="hero-next" className="min-h-[44px] min-w-[44px] rounded-full border-2 text-xl" style={{ borderColor: fg }}>←</button>
            <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="المنتجات المميزة">
              {items.map((p, k) => (
                <button key={p.id} role="tab" aria-selected={k === i} aria-label={p.titleAr} onClick={() => to(k)} data-testid="hero-thumb"
                  className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 text-xs" style={{ borderColor: k === i ? fg : "transparent", background: p.bgHex, color: readableText(p.bgHex), outline: `1px solid ${fg}` }}>
                  {p.posterUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={p.posterUrl} alt="" loading="lazy" className="h-full w-full object-cover" /> : p.titleAr.slice(0, 2)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

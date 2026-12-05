"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { addToCart } from "../../lib/cart-client";
import { useMyDevice } from "../../lib/device";
import { DeviceBar } from "../checkout/DeviceBar";
import type { LookItem } from "../../lib/hero";

const fmt = (n: number) => n.toLocaleString("ar-SD");

/** "Try the Look" (FR-01.3): a horizontal strip with depth of field (the centred look is sharp and large, the others shrink and blur). Opening a look
 *  shows a drawer with every piece, a size per piece, and "add the whole look" (bundle discount, applied by the server) or "add selected only". */
export function TryTheLook({ looks }: { looks: LookItem[] }) {
  const track = useRef<HTMLDivElement>(null), [open, setOpen] = useState<LookItem | null>(null);
  const [sel, setSel] = useState<Record<string, boolean>>({}), [pick, setPick] = useState<Record<string, string>>({}), [msg, setMsg] = useState<string | null>(null);
  const { device } = useMyDevice();
  const dof = useCallback(() => {
    const el = track.current; if (!el) return;
    const cr = el.getBoundingClientRect(), mid = cr.left + cr.width / 2;
    Array.from(el.children).forEach((c) => { const h = c as HTMLElement, r = h.getBoundingClientRect(), d = Math.min(1, Math.abs(r.left + r.width / 2 - mid) / (cr.width / 2));
      h.style.transform = `scale(${1 - 0.14 * d})`; h.style.filter = `blur(${(d * 2.2).toFixed(1)}px)`; h.style.opacity = String(1 - 0.35 * d); });
  }, []);
  useEffect(() => { dof(); const t = setTimeout(dof, 400); window.addEventListener("resize", dof); return () => { clearTimeout(t); window.removeEventListener("resize", dof); }; }, [dof, looks]);
  useEffect(() => { if (!open) return; const f = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null); window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, [open]);
  function openLook(l: LookItem) { setOpen(l); setSel(Object.fromEntries(l.pieces.map((p) => [p.id, true]))); setPick(Object.fromEntries(l.pieces.map((p) => [p.id, p.variantId]))); setMsg(null); }
  const chosen = open ? open.pieces.filter((p) => sel[p.id]) : [], all = !!open && chosen.length === open.pieces.length;
  const price = (p: LookItem["pieces"][number]) => p.options.find((o) => o.variantId === pick[p.id])?.priceSdg ?? p.priceSdg;
  const sum = chosen.reduce((a, p) => a + price(p), 0), shown = open && all ? Math.round(sum * (1 - open.bundleDiscountPct / 100) * 100) / 100 : sum;
  function add() {
    if (!open) return;
    if (!chosen.length) { setMsg("اختر قطعة واحدة على الأقل"); return; }
    for (const p of chosen) {
      const o = p.options.find((x) => x.variantId === pick[p.id]);
      if (!o) { setMsg(`اختر المقاس: ${p.titleAr}`); return; }
      if (o.available < 1) { setMsg(`نفدت الكمية: ${p.titleAr} (${o.label})`); return; }
      if (p.needsModel && !device) { setMsg("اختر موديل هاتفك أولاً"); return; }
    }
    for (const p of chosen) addToCart({ variantId: pick[p.id]!, qty: 1, ...(p.needsModel && device ? { phoneModelId: device.modelId } : {}), lookbookId: open.id });
    setMsg(all ? "أُضيفت الإطلالة كاملة ✓" : `أُضيفت ${chosen.length} قطع ✓`);
  }
  return (
    <section data-testid="looks" aria-label="جرّب الإطلالة" className="mx-auto max-w-5xl px-4 py-6">
      <h2 className="mb-2 text-2xl font-bold">جرّب الإطلالة</h2>
      <div ref={track} data-testid="looks-track" onScroll={dof} className="flex gap-4 overflow-x-auto py-4" style={{ scrollbarWidth: "none" }}>
        {looks.map((l) => (
          <button key={l.id} data-testid="look-card" onClick={() => openLook(l)} className="w-60 shrink-0 text-start transition-[transform,filter,opacity] duration-200">
            <div className="grid h-72 grid-cols-2 gap-1 overflow-hidden rounded-2xl bg-neutral-200 p-1">
              {l.modelImageUrl /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={l.modelImageUrl} alt={l.titleAr} loading="lazy" className="col-span-2 h-full w-full rounded-xl object-cover" />
                : l.pieces.slice(0, 4).map((p) => <div key={p.id} className="flex items-center justify-center rounded-xl p-1 text-center text-xs text-white" style={{ background: p.bgHex }}>{p.posterUrl /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={p.posterUrl} alt={p.titleAr} className="h-full w-full object-contain" /> : p.titleAr}</div>)}
            </div>
            <div className="mt-2 font-bold">{l.titleAr}</div>
            <div className="text-sm">{l.pieces.length} قطع • {fmt(l.bundleTotalSdg)} ج.س{l.bundleDiscountPct > 0 && <span className="ms-2 rounded bg-green-700 px-1 text-white">وفّر {l.bundleDiscountPct}%</span>}</div>
          </button>
        ))}
      </div>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={() => setOpen(null)}>
          <aside role="dialog" aria-modal="true" aria-label={open.titleAr} data-testid="look-drawer" onClick={(e) => e.stopPropagation()} className="h-full w-full max-w-md space-y-3 overflow-y-auto bg-white p-4 text-black">
            <div className="flex items-center justify-between"><h3 className="text-xl font-bold">{open.titleAr}</h3><button data-testid="look-close" aria-label="إغلاق" onClick={() => setOpen(null)} className="min-h-[44px] min-w-[44px] rounded-lg border">✕</button></div>
            {open.pieces.map((p) => (
              <div key={p.id} data-testid="look-piece" className="space-y-2 rounded-xl border p-3">
                <label className="flex min-h-[44px] items-center gap-3"><input type="checkbox" className="h-6 w-6" checked={!!sel[p.id]} onChange={(e) => { setSel({ ...sel, [p.id]: e.target.checked }); setMsg(null); }} aria-label={`تضمين ${p.titleAr}`} />
                  <span className="flex-1 font-bold">{p.titleAr}</span><span>{fmt(price(p))} ج.س</span></label>
                {p.options.length > 1 && (
                  <div role="radiogroup" aria-label={`المقاس: ${p.titleAr}`} className="flex flex-wrap gap-2">
                    {p.options.map((o) => <button key={o.variantId} role="radio" aria-checked={pick[p.id] === o.variantId} disabled={o.available < 1} onClick={() => { setPick({ ...pick, [p.id]: o.variantId }); setMsg(null); }}
                      className={`min-h-[44px] min-w-[44px] rounded-lg border px-3 ${pick[p.id] === o.variantId ? "bg-black text-white" : ""} disabled:line-through disabled:opacity-40`}>{o.label}</button>)}
                  </div>)}
                {p.needsModel && <p className="text-sm text-neutral-600">يلزم اختيار موديل هاتفك{device ? `: ${device.brandName} ${device.modelName}` : ""}</p>}
                <Link href={`/products/${p.slug}`} className="text-sm underline">التفاصيل</Link>
              </div>))}
            {chosen.some((p) => p.needsModel) && <DeviceBar />}
            <div data-testid="look-total" className="text-lg font-bold">{fmt(shown)} ج.س {all && open.bundleDiscountPct > 0 ? <span className="text-green-700">(بعد خصم الإطلالة {open.bundleDiscountPct}%)</span> : open.bundleDiscountPct > 0 ? <span className="text-sm font-normal text-neutral-600">(الخصم للإطلالة الكاملة فقط)</span> : null}</div>
            <button data-testid="look-add" onClick={add} className="min-h-[48px] w-full rounded-lg bg-black px-4 font-bold text-white">{all ? "أضف الإطلالة كاملة للسلة" : "أضف القطع المختارة"}</button>
            <p data-testid="look-msg" role="status" className="min-h-[1.5rem] text-sm">{msg}</p>
            {msg?.includes("✓") && <Link href="/cart" data-testid="look-cart" className="flex min-h-[44px] items-center justify-center rounded-lg border">اذهب إلى السلة</Link>}
          </aside>
        </div>
      )}
    </section>
  );
}

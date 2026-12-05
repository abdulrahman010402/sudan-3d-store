"use client";
import { useEffect, useMemo, useState } from "react";
import { useCart, writeCart } from "../../../lib/cart-client";

interface Zone { id: number; stateNameAr: string; cityNameAr: string; neighborhoodAr: string; zoneType: string; codAllowed: boolean }
interface Quote { shippingFeeSdg: number; allowedPolicies: ("COD" | "PREPAID_FULL")[]; estimatedDays: string }
const ERR: Record<string, string> = { OUT_OF_STOCK: "الكمية غير متوفرة", PHONE_MODEL_REQUIRED: "اختر موديل الهاتف", INCOMPATIBLE_PHONE_MODEL: "غير متوافق مع الموديل", NOT_FOUND: "منتج غير متاح", QTY_INVALID: "كمية غير صحيحة" };

export default function CheckoutPage() {
  const items = useCart();
  const [zones, setZones] = useState<Zone[]>([]);
  const [state, setState] = useState(""); const [city, setCity] = useState(""); const [zoneId, setZoneId] = useState<number | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [policy, setPolicy] = useState<"COD" | "PREPAID_FULL" | "">("");
  const [subtotal, setSubtotal] = useState(0);
  const [bundle, setBundle] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => { fetch("/api/v1/shipping/zones").then((r) => r.json()).then((d) => setZones(d.zones ?? [])); }, []);
  useEffect(() => {
    if (!items.length) return;
    fetch("/api/v1/cart/price", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ items }) })
      .then((r) => r.json()).then((d) => { setSubtotal(d.subtotalSdg ?? 0); setBundle(d.discountSdg ?? 0); });
  }, [items]);
  useEffect(() => {
    setQuote(null); setPolicy("");
    if (!zoneId) return;
    fetch("/api/v1/shipping/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ zoneId }) })
      .then((r) => r.json()).then((q: Quote) => { setQuote(q); setPolicy(q.allowedPolicies.includes("COD") ? "COD" : "PREPAID_FULL"); });
  }, [zoneId]);

  const states = useMemo(() => [...new Set(zones.map((z) => z.stateNameAr))], [zones]);
  const cities = useMemo(() => [...new Set(zones.filter((z) => z.stateNameAr === state).map((z) => z.cityNameAr))], [zones, state]);
  const areas = useMemo(() => zones.filter((z) => z.stateNameAr === state && z.cityNameAr === city), [zones, state, city]);
  // City with a single zone and no neighborhood (Zone B) is selected automatically.
  useEffect(() => { if (areas.length === 1 && !areas[0]!.neighborhoodAr) setZoneId(areas[0]!.id); else setZoneId(null); }, [areas]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!zoneId || !policy) return;
    setBusy(true); setErrors([]);
    const f = new FormData(e.currentTarget);
    const res = await fetch("/api/v1/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      items, zoneId, paymentPolicy: policy, guestName: f.get("name"), guestPhone: f.get("phone"),
      guestWhatsapp: f.get("whatsapp") || undefined, addressDetails: f.get("address") }) });
    const d = await res.json();
    if (res.status === 201) { writeCart([]); window.location.href = d.trackUrl; return; }
    setErrors(d.lines?.map((l: { error: string }) => ERR[l.error] ?? l.error) ?? [d.fields ? "تحقق من البيانات المدخلة (الاسم، الهاتف، العنوان)" : d.error ?? "حدث خطأ"]);
    setBusy(false);
  }

  if (!items.length) return <main className="p-4">السلة فارغة.</main>;
  const inp = "min-h-[44px] w-full rounded-lg border px-3";
  return (
    <main className="mx-auto max-w-xl space-y-3 p-4">
      <h1 className="text-2xl font-bold">إتمام الطلب</h1>
      <form onSubmit={submit} className="space-y-3">
        <input name="name" required placeholder="الاسم" className={inp} />
        <input name="phone" required inputMode="tel" placeholder="رقم الهاتف (مثال 0912345678)" className={inp} dir="ltr" />
        <input name="whatsapp" inputMode="tel" placeholder="واتساب (اختياري)" className={inp} dir="ltr" />
        <select className={inp} value={state} onChange={(e) => { setState(e.target.value); setCity(""); }} aria-label="الولاية" required>
          <option value="">الولاية</option>{states.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className={inp} value={city} onChange={(e) => setCity(e.target.value)} disabled={!state} aria-label="المدينة" required>
          <option value="">المدينة</option>{cities.map((c) => <option key={c}>{c}</option>)}
        </select>
        {areas.length > 1 && (
          <select className={inp} value={zoneId ?? ""} onChange={(e) => setZoneId(Number(e.target.value) || null)} aria-label="الحي" required>
            <option value="">الحي</option>{areas.map((z) => <option key={z.id} value={z.id}>{z.neighborhoodAr}</option>)}
          </select>
        )}
        <textarea name="address" required minLength={3} placeholder="العنوان بالتفصيل أو أقرب معلم" className={inp} rows={3} />
        {quote && (
          <fieldset className="space-y-2 rounded-lg border p-3">
            <legend className="px-1">طريقة الدفع</legend>
            {quote.allowedPolicies.includes("COD") && (
              <label className="flex min-h-[44px] items-center gap-2"><input type="radio" checked={policy === "COD"} onChange={() => setPolicy("COD")} /> الدفع عند الاستلام</label>
            )}
            <label className="flex min-h-[44px] items-center gap-2"><input type="radio" checked={policy === "PREPAID_FULL"} onChange={() => setPolicy("PREPAID_FULL")} /> دفع مسبق كامل (الطلب + الشحن)</label>
            {!quote.allowedPolicies.includes("COD") && <p className="text-sm text-amber-700">الدفع عند الاستلام متاح داخل عطبرة فقط. هذه المنطقة تتطلب دفعاً مسبقاً.</p>}
            <p className="text-sm text-neutral-600">التوصيل: {quote.estimatedDays}</p>
          </fieldset>
        )}
        {quote && (
          <div className="rounded-lg bg-neutral-100 p-3 text-sm">
            <div>المنتجات: {subtotal.toLocaleString("ar-SD")} ج.س</div>
            {bundle > 0 && <div data-testid="checkout-bundle" className="text-green-700">خصم الإطلالة: -{bundle.toLocaleString("ar-SD")} ج.س</div>}
            <div>الشحن: {quote.shippingFeeSdg.toLocaleString("ar-SD")} ج.س</div>
            <div className="font-bold">الإجمالي: {(subtotal - bundle + quote.shippingFeeSdg).toLocaleString("ar-SD")} ج.س</div>
          </div>
        )}
        {errors.map((m, i) => <p key={i} className="text-sm text-red-600" role="alert">{m}</p>)}
        <button disabled={busy || !zoneId || !policy} className="min-h-[44px] w-full rounded-lg bg-black text-white disabled:opacity-40" data-testid="place-order">تأكيد الطلب</button>
      </form>
    </main>
  );
}

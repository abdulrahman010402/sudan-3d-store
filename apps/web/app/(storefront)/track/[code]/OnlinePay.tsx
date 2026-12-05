"use client";
import { useState } from "react";

export function OnlinePay({ code, token, providers }: { code: string; token: string; providers: { provider: string; displayNameAr: string }[] }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function go(provider: string) {
    setBusy(true); setErr(null);
    const r = await fetch(`/api/v1/orders/${code}/pay-online`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, provider }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.checkoutUrl) { window.location.href = j.checkoutUrl; return; }
    setErr(j.error ?? "تعذر بدء الدفع"); setBusy(false);
  }
  return (
    <div className="space-y-2 rounded-xl border bg-white p-3">
      <div className="font-bold">ادفع إلكترونياً (تأكيد فوري)</div>
      <div className="flex flex-wrap gap-2">{providers.map((p) => <button key={p.provider} disabled={busy} onClick={() => go(p.provider)} className="min-h-[44px] rounded-lg bg-black px-4 text-white disabled:opacity-50">{p.displayNameAr}</button>)}</div>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
    </div>
  );
}

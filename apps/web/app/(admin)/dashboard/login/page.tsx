"use client";
import { useState } from "react";

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError(null);
    const f = new FormData(e.currentTarget);
    const res = await fetch("/api/v1/auth/login", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ phone: f.get("phone"), password: f.get("password") }) });
    if (res.ok) { window.location.href = "/dashboard"; return; }
    setError(res.status === 429 ? "محاولات كثيرة، حاول لاحقاً" : "رقم الهاتف أو كلمة المرور غير صحيحة");
    setBusy(false);
  }
  return (
    <main className="mx-auto mt-16 max-w-sm space-y-3 p-4">
      <h1 className="text-2xl font-bold">دخول الموظفين</h1>
      <form onSubmit={submit} className="space-y-3">
        <input name="phone" inputMode="tel" autoComplete="username" placeholder="رقم الهاتف" required className="min-h-[44px] w-full rounded-lg border px-3" dir="ltr" />
        <input name="password" type="password" autoComplete="current-password" placeholder="كلمة المرور" required className="min-h-[44px] w-full rounded-lg border px-3" dir="ltr" />
        <button disabled={busy} className="min-h-[44px] w-full rounded-lg bg-black text-white disabled:opacity-50">دخول</button>
      </form>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
    </main>
  );
}

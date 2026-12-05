"use client";
import { useEffect, useState } from "react";

interface Method { provider: string; displayNameAr: string; accountName: string; accountNumber: string; instructionsAr: string | null; placeholder: boolean }

/** Shrinks the photo before upload (3G friendly, doc NFR): max 1600px, JPEG 0.8. Falls back to the original file. */
async function compress(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.8));
    return blob && blob.size < file.size ? new File([blob], "receipt.jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}
const ERR: Record<number, string> = { 409: "رقم العملية مستخدم من قبل أو حالة الطلب لا تسمح بالرفع", 413: "الصورة كبيرة (الحد 5 ميجا)", 415: "ارفع صورة JPG أو PNG أو WebP", 400: "تحقق من رقم العملية والاسم" };

export function PaymentProofForm({ code, token, total }: { code: string; token: string; total: number }) {
  const [methods, setMethods] = useState<Method[]>([]);
  const [provider, setProvider] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { fetch("/api/v1/payment-methods").then((r) => r.json()).then((d) => { setMethods(d.methods ?? []); setProvider(d.methods?.[0]?.provider ?? ""); }); }, []);
  const m = methods.find((x) => x.provider === provider);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr(null);
    const f = new FormData(e.currentTarget); const file = f.get("receipt") as File;
    const body = new FormData();
    body.set("token", token); body.set("provider", provider); body.set("txRef", String(f.get("txRef"))); body.set("senderName", String(f.get("senderName")));
    body.set("receipt", await compress(file));
    const res = await fetch(`/api/v1/orders/${code}/payment-proof`, { method: "POST", body });
    if (res.ok) { window.location.reload(); return; }
    setErr(ERR[res.status] ?? "تعذر الرفع، حاول مرة أخرى"); setBusy(false);
  }
  const inp = "min-h-[44px] w-full rounded-lg border px-3";
  if (!methods.length) return <p className="text-sm text-amber-700">طرق الدفع الإلكتروني غير مفعّلة بعد. تواصل مع المتجر.</p>;
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border bg-white p-3" data-testid="proof-form">
      <h2 className="font-bold">ادفع {total.toLocaleString("ar-SD")} ج.س ثم ارفع الإشعار</h2>
      <select className={inp} value={provider} onChange={(e) => setProvider(e.target.value)} aria-label="طريقة الدفع">
        {methods.map((x) => <option key={x.provider} value={x.provider}>{x.displayNameAr}</option>)}
      </select>
      {m && (
        <div className="rounded-lg bg-neutral-100 p-3 text-sm">
          <div>اسم الحساب: {m.accountName}</div><div dir="ltr" className="text-right">رقم الحساب: {m.accountNumber}</div>
          {m.instructionsAr && <div className="mt-1">{m.instructionsAr}</div>}
          {m.placeholder && <div className="mt-1 text-red-600">تنبيه: بيانات تجريبية، لا تحوّل أموالاً حقيقية.</div>}
        </div>
      )}
      <input name="txRef" required placeholder="رقم العملية من الإشعار" className={inp} dir="ltr" />
      <input name="senderName" required placeholder="اسم المرسل" className={inp} />
      <input name="receipt" type="file" accept="image/*" required className={inp} />
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <button disabled={busy} className="min-h-[44px] w-full rounded-lg bg-black text-white disabled:opacity-40">رفع الإشعار</button>
    </form>
  );
}

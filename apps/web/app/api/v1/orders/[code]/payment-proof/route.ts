import { json } from "../../../../../../lib/api";
import { MAX_RECEIPT_BYTES, submitPaymentProof } from "../../../../../../lib/payments";

export const dynamic = "force-dynamic";

/** POST multipart: token (or ?token=), provider, txRef, senderName, receipt (image). Guest auth is the tracking token. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const form = await req.formData().catch(() => null);
  if (!form) return json({ error: "multipart form required" }, 400);
  const token = String(form.get("token") ?? new URL(req.url).searchParams.get("token") ?? "");
  const file = form.get("receipt");
  if (!(file instanceof File)) return json({ error: "receipt file required" }, 400);
  if (file.size > MAX_RECEIPT_BYTES) return json({ error: "receipt image must be 1 byte to 5 MB" }, 413);
  const r = await submitPaymentProof({ code, token, provider: String(form.get("provider") ?? ""), txRef: String(form.get("txRef") ?? ""),
    senderName: String(form.get("senderName") ?? ""), file: Buffer.from(await file.arrayBuffer()) });
  return r.ok ? json({ ok: true, status: "PAYMENT_UNDER_REVIEW" }, 201) : json({ error: r.error }, r.status);
}

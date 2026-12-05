import { json, readJson } from "../../../../../../lib/api";
import { startOnlinePayment } from "../../../../../../lib/gateway-payments";

export const dynamic = "force-dynamic";

/** POST { token, provider: "SYBERPAY" | "MYCASHI" } -> { checkoutUrl }. The order is confirmed later by the signed webhook, never by this call. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await readJson(req);
  if (!b || typeof b.token !== "string" || typeof b.provider !== "string") return json({ error: "token and provider required" }, 400);
  const r = await startOnlinePayment(code, b.token, b.provider);
  return r.ok ? json({ ok: true, checkoutUrl: r.checkoutUrl }, 201) : json({ error: r.error }, r.status);
}

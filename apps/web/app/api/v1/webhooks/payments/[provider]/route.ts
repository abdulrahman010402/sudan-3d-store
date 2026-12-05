import { json } from "../../../../../../lib/api";
import { handleGatewayWebhook } from "../../../../../../lib/gateway-payments";

export const dynamic = "force-dynamic";

/** Gateway callback, HMAC-SHA256 signed (x-timestamp, x-signature). The raw body is what is signed, so it is read as text. */
export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const raw = await req.text();
  if (raw.length > 20_000) return json({ error: "too large" }, 413);
  const r = await handleGatewayWebhook(provider, raw, req.headers);
  return json(r.body, r.status);
}

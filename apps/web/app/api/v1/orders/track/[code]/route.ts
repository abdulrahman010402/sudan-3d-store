import { json } from "../../../../../../lib/api";
import { trackOrder } from "../../../../../../lib/orders";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const o = await trackOrder(code, token);
  return o ? json(o) : json({ error: "not found" }, 404);
}

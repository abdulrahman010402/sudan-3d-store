import { orderActionSchema } from "@store/shared";
import { guard, json, readJson } from "../../../../../../../lib/api";
import { applyAction } from "../../../../../../../lib/fulfillment";

export const dynamic = "force-dynamic";

/** POST {action: PREPARE|DELIVER|DELIVERY_FAILED|CANCEL, reason?}. Needs orders:fulfill (dispatcher or owner). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("orders:fulfill"); if (a instanceof Response) return a;
  const { id } = await params;
  const p = orderActionSchema.safeParse(await readJson(req));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !p.success) return json({ error: "invalid request (a cancellation needs a reason)" }, 400);
  const r = await applyAction(id, a.id, p.data.action, p.data.reason);
  return r.ok ? json({ ok: true, status: r.status }) : json({ error: r.error }, r.status);
}

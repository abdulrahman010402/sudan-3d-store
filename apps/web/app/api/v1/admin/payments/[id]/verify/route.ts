import { paymentDecisionSchema } from "@store/shared";
import { guard, json, readJson } from "../../../../../../../lib/api";
import { decidePayment } from "../../../../../../../lib/payments";

export const dynamic = "force-dynamic";

/** PATCH {decision:"APPROVE"} or {decision:"REJECT", reason}. Needs payments:verify (verifier or owner). Reject requires a reason. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("payments:verify"); if (a instanceof Response) return a;
  const { id } = await params;
  const d = paymentDecisionSchema.safeParse(await readJson(req));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !d.success) return json({ error: "invalid request (a rejection needs a reason)" }, 400);
  const r = await decidePayment(id, a.id, d.data);
  return r.ok ? json({ ok: true, orderStatus: r.orderStatus }) : json({ error: r.error }, r.status);
}

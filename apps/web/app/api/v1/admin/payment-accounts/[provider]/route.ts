import { prisma } from "@store/database";
import { paymentAccountUpdateSchema, MANUAL_PROVIDERS } from "@store/shared";
import { audit, guard, json, readJson } from "../../../../../../lib/api";

export const dynamic = "force-dynamic";

/** Owner only (settings:manage). The verifier role can never change account numbers (FR-07.1). */
export async function PATCH(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const a = await guard("settings:manage"); if (a instanceof Response) return a;
  const { provider } = await params;
  const p = paymentAccountUpdateSchema.safeParse(await readJson(req));
  if (!(MANUAL_PROVIDERS as readonly string[]).includes(provider) || !p.success) return json({ error: "invalid request" }, 400);
  const before = await prisma.paymentAccount.findUnique({ where: { provider: provider as (typeof MANUAL_PROVIDERS)[number] } });
  if (!before) return json({ error: "not found" }, 404);
  const realNumber = p.data.accountNumber && !p.data.accountNumber.toUpperCase().startsWith("PLACEHOLDER");
  await prisma.paymentAccount.update({ where: { id: before.id }, data: { ...p.data, ...(realNumber ? { isPlaceholder: false } : {}) } });
  await audit(a.id, "payment_account.update", "payment_account", before.id, { provider, fields: Object.keys(p.data) });
  return json({ ok: true });
}

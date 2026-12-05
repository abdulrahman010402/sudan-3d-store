import { prisma } from "@store/database";
import { getStorage } from "@store/core";
import { audit, guard, json } from "../../../../../../../lib/api";

export const dynamic = "force-dynamic";

/** Returns a 5 minute signed URL for the receipt image (doc 7.1 #3). Each view is audit-logged. */
export async function GET(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("payments:view"); if (a instanceof Response) return a;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "not found" }, 404);
  const p = await prisma.paymentTransaction.findUnique({ where: { id }, select: { receiptImageKey: true } });
  if (!p?.receiptImageKey) return json({ error: "not found" }, 404);
  await audit(a.id, "payment.receipt_view", "payment", id);
  return json({ url: await getStorage().signedUrl(p.receiptImageKey, 300), expiresInSeconds: 300 });
}

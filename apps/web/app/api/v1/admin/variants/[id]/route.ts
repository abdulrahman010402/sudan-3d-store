import { prisma } from "@store/database";
import { variantUpdateSchema } from "@store/shared";
import { audit, guard, json, readJson } from "../../../../../../lib/api";

export const dynamic = "force-dynamic";

/** Edit price, attributes, compatibility and absolute stock. Stock can never drop below what is reserved by open orders. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const { id } = await params;
  const v = variantUpdateSchema.safeParse(await readJson(req));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !v.success) return json({ error: "invalid request" }, 400);
  const before = await prisma.productVariant.findUnique({ where: { id } });
  if (!before) return json({ error: "not found" }, 404);
  const { stockQty, compatibleModelIds, ...rest } = v.data;

  if (compatibleModelIds) {
    const known = await prisma.phoneModel.count({ where: { id: { in: compatibleModelIds } } });
    if (known !== new Set(compatibleModelIds).size) return json({ error: "unknown phone model id" }, 400);
  }
  const result = await prisma.$transaction(async (tx) => {
    if (stockQty !== undefined) {
      // Atomic guard: do not go below reserved_qty.
      const n = await tx.$executeRaw`UPDATE product_variants SET stock_qty = ${stockQty} WHERE id = ${id}::uuid AND reserved_qty <= ${stockQty}`;
      if (n !== 1) return "STOCK_BELOW_RESERVED" as const;
    }
    if (Object.keys(rest).length) await tx.productVariant.update({ where: { id }, data: rest });
    if (compatibleModelIds) {
      await tx.variantPhoneModel.deleteMany({ where: { variantId: id } });
      await tx.variantPhoneModel.createMany({ data: [...new Set(compatibleModelIds)].map((phoneModelId) => ({ variantId: id, phoneModelId })) });
    }
    return "OK" as const;
  });
  if (result !== "OK") return json({ error: "stock cannot be lower than reserved quantity", reservedQty: before.reservedQty }, 409);
  await audit(a.id, "variant.update", "variant", id, { stockFrom: before.stockQty, ...v.data });
  return json({ ok: true });
}

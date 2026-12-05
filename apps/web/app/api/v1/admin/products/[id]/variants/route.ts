import { prisma } from "@store/database";
import { variantCreateSchema } from "@store/shared";
import { audit, guard, json, readJson } from "../../../../../../../lib/api";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const { id } = await params;
  const v = variantCreateSchema.safeParse(await readJson(req));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !v.success) return json({ error: "invalid request" }, 400);
  if (!(await prisma.product.findUnique({ where: { id }, select: { id: true } }))) return json({ error: "product not found" }, 404);
  if (await prisma.productVariant.findUnique({ where: { sku: v.data.sku } })) return json({ error: "sku already used" }, 409);
  const known = await prisma.phoneModel.count({ where: { id: { in: v.data.compatibleModelIds } } });
  if (known !== new Set(v.data.compatibleModelIds).size) return json({ error: "unknown phone model id" }, 400);
  const { compatibleModelIds, ...rest } = v.data;
  const variant = await prisma.productVariant.create({
    data: { ...rest, productId: id, compatibleModels: { create: [...new Set(compatibleModelIds)].map((phoneModelId) => ({ phoneModelId })) } },
  });
  await audit(a.id, "variant.create", "variant", variant.id, { sku: variant.sku, stockQty: variant.stockQty });
  return json({ id: variant.id }, 201);
}

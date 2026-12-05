import { prisma } from "@store/database";
import { lookbookSchema } from "@store/shared";
import { audit, guard, json, readJson } from "../../../../../lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const rows = await prisma.lookbook.findMany({ orderBy: { titleAr: "asc" }, include: { items: { orderBy: { sortOrder: "asc" }, include: { variant: { include: { product: { select: { titleAr: true, slug: true } } } } } } } });
  return json({ lookbooks: rows.map((l) => ({ id: l.id, titleAr: l.titleAr, modelImageUrl: l.modelImageUrl, bundleDiscountPct: Number(l.bundleDiscountPct), isActive: l.isActive,
    items: l.items.map((i) => ({ variantId: i.variantId, productTitleAr: i.variant.product.titleAr, sku: i.variant.sku })) })) });
}

/** A look needs 2-6 variants from at least 2 different products (the bundle discount is per product). */
export async function POST(req: Request) {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const p = lookbookSchema.safeParse(await readJson(req)); if (!p.success) return json({ error: "invalid request" }, 400);
  const vs = await prisma.productVariant.findMany({ where: { id: { in: p.data.variantIds } }, select: { id: true, productId: true } });
  if (vs.length !== new Set(p.data.variantIds).size) return json({ error: "variant not found" }, 404);
  if (new Set(vs.map((v) => v.productId)).size < 2) return json({ error: "a look needs at least 2 different products" }, 422);
  const l = await prisma.lookbook.create({ data: { titleAr: p.data.titleAr, modelImageUrl: p.data.modelImageUrl ?? null, bundleDiscountPct: p.data.bundleDiscountPct, isActive: p.data.isActive, items: { create: p.data.variantIds.map((variantId, sortOrder) => ({ variantId, sortOrder })) } } });
  await audit(a.id, "lookbook.create", "lookbook", l.id, { items: p.data.variantIds.length });
  return json({ id: l.id }, 201);
}

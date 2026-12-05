import { prisma, type Prisma } from "@store/database";
import { requiresPhoneModel, compatibilityFor } from "@store/core";

export async function categoryIdsFor(slug: string): Promise<string[] | null> {
  const all = await prisma.category.findMany({ select: { id: true, slug: true, parentId: true } });
  const root = all.find((c) => c.slug === slug);
  if (!root) return null;
  const out = [root.id];
  for (let i = 0; i < out.length; i++) for (const c of all) if (c.parentId === out[i]) out.push(c.id);
  return out;
}

export interface ListParams { category?: string; phoneModelId?: number; size?: string; sort?: string; compatibleOnly?: boolean; q?: string }

export async function listProducts(p: ListParams) {
  const where: Prisma.ProductWhereInput = { isActive: true };
  if (p.category) {
    const ids = await categoryIdsFor(p.category);
    if (!ids) return null;
    where.categoryId = { in: ids };
  }
  if (p.size) where.variants = { some: { size: p.size } };
  if (p.q) where.OR = [{ titleAr: { contains: p.q, mode: "insensitive" } }, { titleEn: { contains: p.q, mode: "insensitive" } }];
  const rows = await prisma.product.findMany({
    where,
    include: { variants: { include: { compatibleModels: { select: { phoneModelId: true } } } } },
    orderBy: p.sort === "price_asc" ? { basePriceSdg: "asc" } : p.sort === "price_desc" ? { basePriceSdg: "desc" } : { createdAt: "desc" },
  });
  const items = rows.map((r) => {
    const needsModel = requiresPhoneModel(r.productType, r.dynamicAttributes);
    const ids = [...new Set(r.variants.flatMap((v) => v.compatibleModels.map((m) => m.phoneModelId)))];
    const prices = r.variants.map((v) => Number(v.priceOverrideSdg ?? r.basePriceSdg));
    return {
      id: r.id, slug: r.slug, titleAr: r.titleAr, titleEn: r.titleEn, productType: r.productType, heroBgHex: r.heroBgHex,
      basePriceSdg: Number(r.basePriceSdg), priceFromSdg: prices.length ? Math.min(...prices) : Number(r.basePriceSdg),
      inStock: r.variants.some((v) => v.stockQty - v.reservedQty > 0),
      needsModel, compatible: compatibilityFor(needsModel, p.phoneModelId, ids),
    };
  });
  // Generic accessories (compatible === null) stay visible when filtering (FR-02.2 #2).
  return p.compatibleOnly && p.phoneModelId !== undefined ? items.filter((i) => i.compatible !== false) : items;
}

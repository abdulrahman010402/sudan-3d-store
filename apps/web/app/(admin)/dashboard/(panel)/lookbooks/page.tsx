import { prisma } from "@store/database";
import { requirePermission } from "../../../../../lib/auth";
import { LookbookAdmin } from "../../../../../components/admin/LookbookAdmin";

export const dynamic = "force-dynamic";

export default async function LookbooksPage() {
  await requirePermission("catalog:manage");
  const [looks, variants] = await Promise.all([
    prisma.lookbook.findMany({ orderBy: { titleAr: "asc" }, include: { items: { orderBy: { sortOrder: "asc" }, include: { variant: { include: { product: { select: { titleAr: true } } } } } } } }),
    prisma.productVariant.findMany({ where: { product: { isActive: true } }, orderBy: [{ product: { titleAr: "asc" } }, { sku: "asc" }], take: 500, include: { product: { select: { titleAr: true } } } }),
  ]);
  return <LookbookAdmin looks={looks.map((l) => ({ id: l.id, titleAr: l.titleAr, pct: Number(l.bundleDiscountPct), isActive: l.isActive, items: l.items.map((i) => `${i.variant.product.titleAr} (${i.variant.size ?? i.variant.sku})`) }))}
    variants={variants.map((v) => ({ id: v.id, label: `${v.product.titleAr} (${[v.size, v.colorName].filter(Boolean).join(" / ") || v.sku})` }))} />;
}

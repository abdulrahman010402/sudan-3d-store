import { NextResponse } from "next/server";
import { prisma } from "@store/database";
import { requiresPhoneModel } from "@store/core";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await prisma.product.findFirst({
    where: { slug, isActive: true },
    include: { category: true, assets3d: { where: { isPrimary: true } },
      variants: { orderBy: { sku: "asc" }, include: { compatibleModels: { select: { phoneModelId: true } } } } },
  });
  if (!p) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({
    id: p.id, slug: p.slug, titleAr: p.titleAr, titleEn: p.titleEn, productType: p.productType, heroBgHex: p.heroBgHex,
    category: { slug: p.category.slug, nameAr: p.category.nameAr }, dynamicAttributes: p.dynamicAttributes,
    basePriceSdg: Number(p.basePriceSdg), compareAtPriceSdg: p.compareAtPriceSdg ? Number(p.compareAtPriceSdg) : null,
    needsModel: requiresPhoneModel(p.productType, p.dynamicAttributes),
    asset3d: p.assets3d[0] ? { glbUrl: p.assets3d[0].glbUrl, posterWebpUrl: p.assets3d[0].posterWebpUrl } : null,
    variants: p.variants.map((v) => ({
      id: v.id, sku: v.sku, size: v.size, colorName: v.colorName, colorHex: v.colorHex,
      priceSdg: Number(v.priceOverrideSdg ?? p.basePriceSdg), available: Math.max(0, v.stockQty - v.reservedQty),
      compatibleModelIds: v.compatibleModels.map((m) => m.phoneModelId),
    })),
  });
}

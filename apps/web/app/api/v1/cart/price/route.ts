import { NextResponse } from "next/server";
import { prisma } from "@store/database";
import { cartPriceRequestSchema } from "@store/shared";
import { bundleDiscount } from "../../../../../lib/bundle";
import { evaluateCartLine, requiresPhoneModel, sumMoney } from "@store/core";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/cart/price : guest cart, priced on the server only (client prices are ignored).
 * Returns per-line errors (never silently drops a line) and a subtotal over the valid lines.
 */
export async function POST(req: Request) {
  const parsed = cartPriceRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid request" }, { status: 400 });
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: parsed.data.items.map((i) => i.variantId) }, product: { isActive: true } },
    include: { product: true, compatibleModels: { select: { phoneModelId: true } } },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  const lines = parsed.data.items.map((i) => {
    const v = byId.get(i.variantId);
    if (!v) return { variantId: i.variantId, qty: i.qty, error: "NOT_FOUND" as const };
    const error = evaluateCartLine({
      needsModel: requiresPhoneModel(v.product.productType, v.product.dynamicAttributes),
      phoneModelId: i.phoneModelId, compatibleModelIds: v.compatibleModels.map((m) => m.phoneModelId),
      available: v.stockQty - v.reservedQty, qty: i.qty,
    });
    const unit = Number(v.priceOverrideSdg ?? v.product.basePriceSdg);
    return {
      variantId: v.id, qty: i.qty, phoneModelId: i.phoneModelId, titleAr: v.product.titleAr, slug: v.product.slug,
      sku: v.sku, size: v.size, colorName: v.colorName, unitPriceSdg: unit, lineTotalSdg: sumMoney([unit * i.qty]),
      error: error ?? undefined,
    };
  });
  const ok = lines.filter((l) => !l.error);
  const bundle = await bundleDiscount(parsed.data.items.filter((i) => ok.some((l) => l.variantId === i.variantId)).map((i) => ({ variantId: i.variantId, qty: i.qty, lookbookId: i.lookbookId })),
    new Map(variants.map((v) => [v.id, { price: Number(v.priceOverrideSdg ?? v.product.basePriceSdg), productId: v.productId }])));
  return NextResponse.json({
    lines, subtotalSdg: sumMoney(ok.map((l) => ("lineTotalSdg" in l ? (l.lineTotalSdg as number) : 0))), discountSdg: bundle.discountSdg, bundles: bundle.applied, hasErrors: ok.length !== lines.length,
  });
}

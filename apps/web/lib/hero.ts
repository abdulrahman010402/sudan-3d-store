import { prisma } from "@store/database";
import { requiresPhoneModel } from "@store/core";

export const MAX_HERO = 6;
export const heroSlotFree = async () => (await prisma.product.count({ where: { isFeaturedHero: true, isActive: true } })) < MAX_HERO;

type Row = Awaited<ReturnType<typeof prisma.product.findMany<{ include: { variants: true; assets3d: true } }>>>[number];
export type HeroItem = {
  id: string; slug: string; titleAr: string; productType: string; bgHex: string; priceSdg: number; compareAtSdg: number | null; discountPct: number;
  needsModel: boolean; options: { variantId: string; label: string; available: number; priceSdg: number }[];
  glbUrl: string | null; posterUrl: string | null; camera: { position?: [number, number, number]; fov?: number } | null;
};

/** 4-6 star products for the Hero (doc 3.1). Flagged products first; if fewer than 4 are flagged, the newest products fill up to 4 so the Hero is never empty. */
export async function getHeroItems(): Promise<HeroItem[]> {
  const include = { variants: { orderBy: { sku: "asc" as const } }, assets3d: { where: { isPrimary: true }, take: 1 } };
  const flagged = await prisma.product.findMany({ where: { isActive: true, isFeaturedHero: true }, orderBy: { createdAt: "asc" }, take: MAX_HERO, include });
  let rows = flagged;
  if (flagged.length < 4) {
    const fill = await prisma.product.findMany({ where: { isActive: true, id: { notIn: flagged.map((p) => p.id) }, variants: { some: {} } }, orderBy: { createdAt: "desc" }, take: 4 - flagged.length, include });
    rows = [...flagged, ...fill];
  }
  return rows.map(toHeroItem);
}

export function toHeroItem(p: Row): HeroItem {
  {
    const options = p.variants.map((v) => ({ variantId: v.id, label: [v.size, v.colorName].filter(Boolean).join(" / ") || v.sku, available: Math.max(0, v.stockQty - v.reservedQty), priceSdg: Number(v.priceOverrideSdg ?? p.basePriceSdg) }));
    const live = options.filter((o) => o.available > 0), price = Math.min(...(live.length ? live : options).map((o) => o.priceSdg), Number(p.basePriceSdg));
    const cmp = p.compareAtPriceSdg ? Number(p.compareAtPriceSdg) : null, a = p.assets3d[0];
    return { id: p.id, slug: p.slug, titleAr: p.titleAr, productType: p.productType, bgHex: p.heroBgHex ?? "#1f2937", priceSdg: price, compareAtSdg: cmp && cmp > price ? cmp : null,
      discountPct: cmp && cmp > price ? Math.round((1 - price / cmp) * 100) : 0, needsModel: requiresPhoneModel(p.productType, p.dynamicAttributes), options,
      glbUrl: a?.glbUrl ?? null, posterUrl: a?.posterWebpUrl ?? null, camera: (a?.cameraDefaults as HeroItem["camera"]) ?? null };
  }
}


/** Items for the Apparel Rail (APPAREL) or the Bag & Accessory Rail (FASHION_ACC): newest in-stock-able products with variants, max 12. */
export async function getRailItems(kind: "apparel" | "bags", take = 12): Promise<HeroItem[]> {
  const rows = await prisma.product.findMany({
    where: { isActive: true, productType: kind === "apparel" ? "APPAREL" : "FASHION_ACC", variants: { some: {} } }, orderBy: { createdAt: "desc" }, take,
    include: { variants: { orderBy: { sku: "asc" } }, assets3d: { where: { isPrimary: true }, take: 1 } },
  });
  return rows.map(toHeroItem);
}

/** Orbit Carousel items (FR-01.4): shoes, watches, earphones and the newest accessories. Max 8, newest first. */
export async function getOrbitItems(take = 8): Promise<HeroItem[]> {
  const rows = await prisma.product.findMany({
    where: { isActive: true, variants: { some: {} }, OR: [{ productType: "FASHION_ACC" }, ...["shoes", "watch", "smartwatch", "earphones"].map((s) => ({ dynamicAttributes: { path: ["accessory_subtype"], equals: s } }))] },
    orderBy: { createdAt: "desc" }, take, include: { variants: { orderBy: { sku: "asc" } }, assets3d: { where: { isPrimary: true }, take: 1 } },
  });
  return rows.map(toHeroItem);
}

export type LabItem = HeroItem & { hotspots: { id: string; position: [number, number, number]; labelAr: string; descriptionAr: string | null }[]; colors: { variantId: string; name: string; hex: string }[] };
/** 360 Lab items (FR-01.5): phone accessories and fine accessories, newest 6, with hotspots and colour variants. */
export async function getLabItems(take = 6): Promise<LabItem[]> {
  const rows = await prisma.product.findMany({
    where: { isActive: true, variants: { some: {} }, productType: { in: ["PHONE_ACC", "FASHION_ACC"] } }, orderBy: { createdAt: "desc" }, take,
    include: { variants: { orderBy: { sku: "asc" } }, assets3d: { where: { isPrimary: true }, take: 1, include: { hotspots: { orderBy: { id: "asc" } } } } },
  });
  return rows.map((p) => ({
    ...toHeroItem(p), hotspots: (p.assets3d[0]?.hotspots ?? []).map((h) => ({ id: h.id, position: [h.posX, h.posY, h.posZ] as [number, number, number], labelAr: h.labelAr, descriptionAr: h.descriptionAr })),
    colors: p.variants.filter((v) => v.colorHex).map((v) => ({ variantId: v.id, name: v.colorName ?? v.sku, hex: v.colorHex! })),
  }));
}

export type LookItem = { id: string; titleAr: string; modelImageUrl: string | null; bundleDiscountPct: number; pieces: (HeroItem & { variantId: string })[]; bundleTotalSdg: number; fullTotalSdg: number };
/** Active looks for "Try the Look" (FR-01.3), newest 8. Each piece has all its variants so the drawer can pick a size; `variantId` is the look's default. */
export async function getLookItems(take = 8): Promise<LookItem[]> {
  const rows = await prisma.lookbook.findMany({ where: { isActive: true }, take, orderBy: { id: "desc" },
    include: { items: { orderBy: { sortOrder: "asc" }, include: { variant: { include: { product: { include: { variants: { orderBy: { sku: "asc" } }, assets3d: { where: { isPrimary: true }, take: 1 } } } } } } } } });
  return rows.filter((l) => l.items.length >= 2 && l.items.every((i) => i.variant.product.isActive)).map((l) => {
    const pieces = l.items.map((i) => ({ ...toHeroItem(i.variant.product), variantId: i.variantId }));
    const full = pieces.reduce((a, p) => a + (p.options.find((o) => o.variantId === p.variantId)?.priceSdg ?? p.priceSdg), 0), pct = Number(l.bundleDiscountPct);
    return { id: l.id, titleAr: l.titleAr, modelImageUrl: l.modelImageUrl, bundleDiscountPct: pct, pieces, fullTotalSdg: full, bundleTotalSdg: Math.round(full * (1 - pct / 100) * 100) / 100 };
  });
}

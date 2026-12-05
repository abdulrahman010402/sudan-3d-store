import { NextResponse } from "next/server";
import { prisma } from "@store/database";
import { getHeroItems, getRailItems, getOrbitItems, getLabItems, getLookItems } from "../../../../../lib/hero";

export const dynamic = "force-dynamic";

/** Phase 1 version: hero + featured + category tree. Lookbooks/Orbit/Lab sections come with the 3D phase. Redis caching is added with Phase 3. */
export async function GET() {
  const [hero, heroes, apparelRail, bagRail, orbit, lab, looks, categories, latest] = await Promise.all([
    prisma.product.findFirst({ where: { isActive: true, isFeaturedHero: true }, select: { slug: true, titleAr: true, heroBgHex: true, basePriceSdg: true } }),
    getHeroItems(), getRailItems("apparel"), getRailItems("bags"), getOrbitItems(), getLabItems(), getLookItems(),
    prisma.category.findMany({ where: { parentId: null }, select: { slug: true, nameAr: true, displayMode: true } }),
    prisma.product.findMany({ where: { isActive: true }, orderBy: { createdAt: "desc" }, take: 8, select: { slug: true, titleAr: true, basePriceSdg: true, productType: true } }),
  ]);
  return NextResponse.json({ hero, heroes, orbit, lab, looks, rails: { apparel: apparelRail, bags: bagRail }, categories, latest });
}

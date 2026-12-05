import { prisma } from "@store/database";
import { productCreateSchema } from "@store/shared";
import { heroSlotFree, MAX_HERO } from "../../../../../lib/hero";
import { audit, guard, json, readJson } from "../../../../../lib/api";

export const dynamic = "force-dynamic";

/** Staff list of all products incl. inactive. Requires catalog:manage. */
export async function GET() {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const products = await prisma.product.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, slug: true, titleAr: true, productType: true, basePriceSdg: true, isActive: true, _count: { select: { variants: true } } },
  });
  return json({ products });
}

export async function POST(req: Request) {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const p = productCreateSchema.safeParse(await readJson(req));
  if (!p.success) return json({ error: "invalid request", issues: p.error.issues }, 400);
  const [category, vendor] = await Promise.all([
    prisma.category.findUnique({ where: { slug: p.data.categorySlug } }),
    prisma.vendor.findFirst({ where: { isDefault: true } }),
  ]);
  if (!category) return json({ error: "category not found" }, 404);
  if (!vendor) return json({ error: "default vendor missing" }, 500);
  if (await prisma.product.findUnique({ where: { slug: p.data.slug } })) return json({ error: "slug already used" }, 409);
  const d = p.data;
  if (d.isFeaturedHero && d.isActive && !(await heroSlotFree())) return json({ error: `at most ${MAX_HERO} featured products` }, 409);
  const product = await prisma.product.create({
    data: { slug: d.slug, vendorId: vendor.id, categoryId: category.id, titleAr: d.titleAr, titleEn: d.titleEn, productType: d.productType,
      basePriceSdg: d.basePriceSdg, compareAtPriceSdg: d.compareAtPriceSdg, heroBgHex: d.heroBgHex, isFeaturedHero: d.isFeaturedHero, dynamicAttributes: d.dynamicAttributes as object, isActive: d.isActive },
  });
  await audit(a.id, "product.create", "product", product.id, { slug: d.slug });
  return json({ id: product.id, slug: product.slug }, 201);
}

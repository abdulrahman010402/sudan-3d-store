import { prisma } from "@store/database";
import { productUpdateSchema } from "@store/shared";
import { heroSlotFree, MAX_HERO } from "../../../../../../lib/hero";
import { audit, guard, json, readJson } from "../../../../../../lib/api";

export const dynamic = "force-dynamic";
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export async function GET(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const { id } = await params;
  if (!isUuid(id)) return json({ error: "not found" }, 404);
  const p = await prisma.product.findUnique({ where: { id }, include: { variants: { orderBy: { sku: "asc" }, include: { compatibleModels: { select: { phoneModelId: true } } } } } });
  return p ? json(p) : json({ error: "not found" }, 404);
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const { id } = await params;
  const p = productUpdateSchema.safeParse(await readJson(req));
  if (!isUuid(id) || !p.success) return json({ error: "invalid request" }, 400);
  const exists = await prisma.product.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return json({ error: "not found" }, 404);
  const d = p.data;
  if (d.isFeaturedHero === true || d.isActive === true) {
    const cur = await prisma.product.findUnique({ where: { id }, select: { isFeaturedHero: true, isActive: true } });
    const willShow = (d.isFeaturedHero ?? cur!.isFeaturedHero) && (d.isActive ?? cur!.isActive), showsNow = cur!.isFeaturedHero && cur!.isActive;
    if (willShow && !showsNow && !(await heroSlotFree())) return json({ error: `at most ${MAX_HERO} featured products` }, 409);
  }
  await prisma.product.update({ where: { id }, data: { ...d, dynamicAttributes: d.dynamicAttributes as object | undefined } });
  await audit(a.id, "product.update", "product", id, { fields: Object.keys(d) });
  return json({ ok: true });
}

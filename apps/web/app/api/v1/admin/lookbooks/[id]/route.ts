import { prisma } from "@store/database";
import { lookbookUpdateSchema } from "@store/shared";
import { audit, guard, json, readJson } from "../../../../../../lib/api";

export const dynamic = "force-dynamic";
const ok = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const { id } = await params; if (!ok(id)) return json({ error: "not found" }, 404);
  const p = lookbookUpdateSchema.safeParse(await readJson(req)); if (!p.success) return json({ error: "invalid request" }, 400);
  if (!(await prisma.lookbook.findUnique({ where: { id }, select: { id: true } }))) return json({ error: "not found" }, 404);
  const { variantIds, ...rest } = p.data;
  if (variantIds) {
    const vs = await prisma.productVariant.findMany({ where: { id: { in: variantIds } }, select: { productId: true } });
    if (vs.length !== new Set(variantIds).size) return json({ error: "variant not found" }, 404);
    if (new Set(vs.map((v) => v.productId)).size < 2) return json({ error: "a look needs at least 2 different products" }, 422);
  }
  await prisma.$transaction([
    prisma.lookbook.update({ where: { id }, data: rest }),
    ...(variantIds ? [prisma.lookbookItem.deleteMany({ where: { lookbookId: id } }), prisma.lookbookItem.createMany({ data: variantIds.map((variantId, sortOrder) => ({ lookbookId: id, variantId, sortOrder })) })] : []),
  ]);
  await audit(a.id, "lookbook.update", "lookbook", id, { fields: Object.keys(p.data) });
  return json({ ok: true });
}

export async function DELETE(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const { id } = await params; if (!ok(id)) return json({ error: "not found" }, 404);
  if (!(await prisma.lookbook.findUnique({ where: { id }, select: { id: true } }))) return json({ error: "not found" }, 404);
  await prisma.lookbook.delete({ where: { id } }); await audit(a.id, "lookbook.delete", "lookbook", id, {});
  return json({ ok: true });
}

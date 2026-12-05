import { z } from "zod";
import { prisma } from "@store/database";
import { audit, guard, json, readJson } from "../../../../../../lib/api";

export const dynamic = "force-dynamic";

/** Remove a 3D asset and its hotspots (catalog:manage). If it was primary, the oldest remaining asset becomes primary. */
export async function DELETE(_r: Request, { params }: { params: Promise<{ assetId: string }> }) {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const { assetId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(assetId)) return json({ error: "not found" }, 404);
  const asset = await prisma.product3DAsset.findUnique({ where: { id: assetId } });
  if (!asset) return json({ error: "not found" }, 404);
  await prisma.$transaction(async (tx) => {
    await tx.product3DAsset.delete({ where: { id: assetId } });
    if (asset.isPrimary) { const next = await tx.product3DAsset.findFirst({ where: { productId: asset.productId }, orderBy: { id: "asc" } }); if (next) await tx.product3DAsset.update({ where: { id: next.id }, data: { isPrimary: true } }); }
  });
  await audit(a.id, "asset3d.delete", "product", asset.productId, { assetId });
  return json({ ok: true });
}

const n = (a: number, b: number) => z.number().finite().min(a).max(b);
const patchSchema = z.object({
  isPrimary: z.literal(true).optional(),
  cameraDefaults: z.object({ position: z.tuple([n(-50, 50), n(-50, 50), n(-50, 50)]).optional(), fov: n(10, 100).optional(), light: n(0.2, 4).optional() }).strict().optional(),
}).refine((v) => v.isPrimary || v.cameraDefaults, "nothing to change");

/** Studio settings (catalog:manage): make this asset the primary one, and/or save its default camera ({position, fov}) and light level (0.2-4). */
export async function PATCH(req: Request, { params }: { params: Promise<{ assetId: string }> }) {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const { assetId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(assetId)) return json({ error: "not found" }, 404);
  const p = patchSchema.safeParse(await readJson(req)); if (!p.success) return json({ error: "invalid request" }, 400);
  const asset = await prisma.product3DAsset.findUnique({ where: { id: assetId } });
  if (!asset) return json({ error: "not found" }, 404);
  await prisma.$transaction(async (tx) => {
    if (p.data.isPrimary) { await tx.product3DAsset.updateMany({ where: { productId: asset.productId }, data: { isPrimary: false } }); await tx.product3DAsset.update({ where: { id: assetId }, data: { isPrimary: true } }); }
    if (p.data.cameraDefaults) await tx.product3DAsset.update({ where: { id: assetId }, data: { cameraDefaults: { ...(asset.cameraDefaults as object), ...p.data.cameraDefaults } } });
  });
  await audit(a.id, "asset3d.update", "product", asset.productId, { assetId, fields: Object.keys(p.data) });
  return json({ ok: true });
}

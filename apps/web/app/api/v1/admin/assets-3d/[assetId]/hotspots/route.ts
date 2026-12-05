import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "@store/database";
import { audit, guard, json, readJson } from "../../../../../../../lib/api";

export const dynamic = "force-dynamic";
export const MAX_HOTSPOTS = 12;
const coord = z.number().finite().min(-10).max(10);
const body = z.object({ hotspots: z.array(z.object({ position: z.tuple([coord, coord, coord]), labelAr: z.string().trim().min(1).max(80), descriptionAr: z.string().trim().max(300).optional() })).max(MAX_HOTSPOTS) });

/** Reads sort hotspots by id, so the first 4 hex digits carry the position in the list (keeps the numbering 1..n stable without a schema change). */
const orderedId = (k: number) => k.toString(16).padStart(4, "0") + randomUUID().slice(4);

/** Replace all hotspots of an asset at once (catalog:manage). Positions are in the viewer's normalised space (model centred, fitted to a 1.7-unit box). */
export async function PUT(req: Request, { params }: { params: Promise<{ assetId: string }> }) {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const { assetId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(assetId)) return json({ error: "not found" }, 404);
  const p = body.safeParse(await readJson(req)); if (!p.success) return json({ error: "invalid request" }, 400);
  const asset = await prisma.product3DAsset.findUnique({ where: { id: assetId }, select: { id: true, productId: true } });
  if (!asset) return json({ error: "not found" }, 404);
  await prisma.$transaction([
    prisma.hotspot3D.deleteMany({ where: { assetId } }),
    prisma.hotspot3D.createMany({ data: p.data.hotspots.map((h, k) => ({ id: orderedId(k), assetId, posX: h.position[0], posY: h.position[1], posZ: h.position[2], labelAr: h.labelAr, descriptionAr: h.descriptionAr ?? null })) }),
  ]);
  await audit(a.id, "asset3d.hotspots", "product", asset.productId, { assetId, count: p.data.hotspots.length });
  return json({ ok: true, count: p.data.hotspots.length });
}

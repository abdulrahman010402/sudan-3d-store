import { prisma } from "@store/database";
import { json } from "../../../../../../lib/api";

export const dynamic = "force-dynamic";

/** Public: the product's 3D assets (primary first) with hotspots, for the viewer. */
export async function GET(_r: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await prisma.product.findFirst({ where: { slug, isActive: true }, select: { id: true } });
  if (!p) return json({ error: "not found" }, 404);
  const assets = await prisma.product3DAsset.findMany({ where: { productId: p.id }, orderBy: [{ isPrimary: "desc" }, { id: "asc" }], include: { hotspots: true } });
  return json({ assets: assets.map((a) => ({ id: a.id, glbUrl: a.glbUrl, posterUrl: a.posterWebpUrl, sizeKb: a.fileSizeKb, isPrimary: a.isPrimary, camera: a.cameraDefaults,
    hotspots: a.hotspots.map((h) => ({ id: h.id, position: [h.posX, h.posY, h.posZ], labelAr: h.labelAr, descriptionAr: h.descriptionAr })) })) });
}

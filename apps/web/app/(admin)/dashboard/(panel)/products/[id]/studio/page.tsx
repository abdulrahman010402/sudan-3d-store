import { notFound } from "next/navigation";
import { prisma } from "@store/database";
import { requirePermission } from "../../../../../../../lib/auth";
import { Studio } from "../../../../../../../components/admin/Studio";

export const dynamic = "force-dynamic";

export default async function StudioPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("catalog:manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const p = await prisma.product.findUnique({ where: { id }, include: { assets3d: { orderBy: [{ isPrimary: "desc" }, { id: "asc" }], include: { hotspots: { orderBy: { id: "asc" } } } } } });
  if (!p) notFound();
  return <Studio product={{ id: p.id, titleAr: p.titleAr, productType: p.productType, heroBgHex: p.heroBgHex ?? "#1f2937", isFeaturedHero: p.isFeaturedHero,
    assets: p.assets3d.map((a) => ({ id: a.id, glbUrl: a.glbUrl, posterUrl: a.posterWebpUrl, sizeKb: a.fileSizeKb, isPrimary: a.isPrimary, camera: a.cameraDefaults as never,
      hotspots: a.hotspots.map((h) => ({ id: h.id, position: [h.posX, h.posY, h.posZ] as [number, number, number], labelAr: h.labelAr, descriptionAr: h.descriptionAr })) })) }} />;
}

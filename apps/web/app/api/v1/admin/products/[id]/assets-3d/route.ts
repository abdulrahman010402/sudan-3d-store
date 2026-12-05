import { randomUUID } from "node:crypto";
import { prisma } from "@store/database";
import { MAX_GLB_BYTES, MAX_POSTER_BYTES, getStorage, sniffImage, validateGlb } from "@store/core";
import { audit, guard, json } from "../../../../../../../lib/api";

export const dynamic = "force-dynamic";

/** Public assets live under this prefix and are the only keys the public asset route serves. */
export const PUBLIC_3D_PREFIX = "public3d/";

/**
 * POST multipart (catalog:manage): glb (required, at most 2.5 MB, checked structurally), poster (webp/png/jpg, at most 300 KB, used by Lite Mode),
 * isPrimary, cameraDefaults (JSON {position:[x,y,z], fov}). The first asset of a product becomes primary.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("catalog:manage"); if (a instanceof Response) return a;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "not found" }, 404);
  const product = await prisma.product.findUnique({ where: { id }, select: { id: true } });
  if (!product) return json({ error: "not found" }, 404);
  const form = await req.formData().catch(() => null);
  const glb = form?.get("glb"), poster = form?.get("poster");
  if (!form || !(glb instanceof File)) return json({ error: "glb file required" }, 400);
  if (glb.size > MAX_GLB_BYTES) return json({ error: "model is larger than 2.5 MB" }, 413);
  const glbBuf = Buffer.from(await glb.arrayBuffer());
  const check = validateGlb(glbBuf);
  if (!check.ok) return json({ error: check.error }, 415);
  let posterBuf: Buffer | null = null, posterType = "";
  if (poster instanceof File && poster.size) {
    if (poster.size > MAX_POSTER_BYTES) return json({ error: "poster is larger than 300 KB" }, 413);
    posterBuf = Buffer.from(await poster.arrayBuffer());
    const t = sniffImage(posterBuf); if (!t) return json({ error: "poster must be webp, png or jpg" }, 415);
    posterType = t.contentType;
  }
  let camera: Record<string, unknown> = {};
  const rawCam = form.get("cameraDefaults");
  if (typeof rawCam === "string" && rawCam) {
    try {
      const c = JSON.parse(rawCam) as { position?: number[]; fov?: number };
      const okPos = c.position === undefined || (Array.isArray(c.position) && c.position.length === 3 && c.position.every((n) => Number.isFinite(n) && Math.abs(n) <= 100));
      const okFov = c.fov === undefined || (Number.isFinite(c.fov) && c.fov >= 10 && c.fov <= 90);
      if (!okPos || !okFov) return json({ error: "cameraDefaults: position [x,y,z] within 100 and fov 10-90" }, 400);
      camera = { ...(c.position ? { position: c.position } : {}), ...(c.fov ? { fov: c.fov } : {}) };
    } catch { return json({ error: "cameraDefaults must be JSON" }, 400); }
  }
  const assetId = randomUUID(), st = getStorage();
  await st.put(`${PUBLIC_3D_PREFIX}${assetId}.glb`, glbBuf, "model/gltf-binary");
  if (posterBuf) await st.put(`${PUBLIC_3D_PREFIX}${assetId}.webp`, posterBuf, posterType);
  const wantPrimary = form.get("isPrimary") === "true";
  const created = await prisma.$transaction(async (tx) => {
    const hasPrimary = (await tx.product3DAsset.count({ where: { productId: id, isPrimary: true } })) > 0;
    const primary = wantPrimary || !hasPrimary;
    if (primary) await tx.product3DAsset.updateMany({ where: { productId: id }, data: { isPrimary: false } });
    return tx.product3DAsset.create({ data: { id: assetId, productId: id, glbUrl: `/api/v1/assets/3d/${assetId}.glb`, posterWebpUrl: posterBuf ? `/api/v1/assets/3d/${assetId}.webp` : null,
      fileSizeKb: Math.ceil(glbBuf.length / 1024), cameraDefaults: camera as never, isPrimary: primary } });
  });
  await audit(a.id, "asset3d.create", "product", id, { assetId, sizeKb: created.fileSizeKb, compressed: check.compressed });
  return json({ id: created.id, glbUrl: created.glbUrl, posterUrl: created.posterWebpUrl, sizeKb: created.fileSizeKb, isPrimary: created.isPrimary, compressed: check.compressed,
    warning: check.compressed ? undefined : "model is not Draco/Meshopt compressed, it will be slower on 3G" }, 201);
}

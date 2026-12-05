import { notFound } from "next/navigation";
import { prisma } from "@store/database";
import { requiresPhoneModel } from "@store/core";
import { ModelViewer } from "../../../../components/three-d/ModelViewer";
import { AddToCart } from "../../../../components/checkout/AddToCart";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await prisma.product.findFirst({
    where: { slug, isActive: true },
    include: { assets3d: { where: { isPrimary: true }, take: 1 }, variants: { orderBy: { sku: "asc" }, include: { compatibleModels: { select: { phoneModelId: true } } } } },
  });
  if (!p) notFound();
  const variants = p.variants.map((v) => ({
    id: v.id, sku: v.sku, size: v.size, colorName: v.colorName,
    priceSdg: Number(v.priceOverrideSdg ?? p.basePriceSdg), available: Math.max(0, v.stockQty - v.reservedQty),
    compatibleModelIds: v.compatibleModels.map((m) => m.phoneModelId),
  }));
  const attrs = Object.entries((p.dynamicAttributes ?? {}) as Record<string, unknown>);
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      <h1 className="sr-only">{p.titleAr}</h1>
      <ModelViewer id={`pdp-${p.id}`} title={p.titleAr} bg={p.heroBgHex ?? "#e5e5e5"} productType={p.productType} height={360}
        asset={p.assets3d[0] ? { glbUrl: p.assets3d[0].glbUrl, posterUrl: p.assets3d[0].posterWebpUrl, camera: p.assets3d[0].cameraDefaults as never } : null} />
      <div className="text-2xl font-bold">{Number(p.basePriceSdg).toLocaleString("ar-SD")} ج.س</div>
      <AddToCart needsModel={requiresPhoneModel(p.productType, p.dynamicAttributes)} variants={variants} />
      <dl className="grid grid-cols-2 gap-2 text-sm">
        {attrs.map(([k, v]) => (<div key={k} className="contents"><dt className="text-neutral-500">{k}</dt><dd>{String(v)}</dd></div>))}
      </dl>
    </main>
  );
}

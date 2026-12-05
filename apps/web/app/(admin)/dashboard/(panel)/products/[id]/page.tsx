import { notFound } from "next/navigation";
import { prisma } from "@store/database";
import { requirePermission } from "../../../../../../lib/auth";
import { ProductEditor } from "./ProductEditor";

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("catalog:manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const p = await prisma.product.findUnique({ where: { id }, include: { variants: { orderBy: { sku: "asc" } } } });
  if (!p) notFound();
  return (
    <ProductEditor product={{ id: p.id, titleAr: p.titleAr, basePriceSdg: Number(p.basePriceSdg), isActive: p.isActive,
      variants: p.variants.map((v) => ({ id: v.id, sku: v.sku, size: v.size, colorName: v.colorName, stockQty: v.stockQty, reservedQty: v.reservedQty })) }} />
  );
}

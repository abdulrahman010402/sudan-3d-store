import { prisma } from "@store/database";
import Link from "next/link";
import { ProductCreate } from "./ProductCreate";
import { requirePermission } from "../../../../../lib/auth";

export default async function ProductsAdmin() {
  await requirePermission("catalog:manage");
  const products = await prisma.product.findMany({ orderBy: { createdAt: "desc" }, include: { _count: { select: { variants: true } } } });
  return (
    <div className="space-y-2">
      <h1 className="text-xl font-bold">المنتجات ({products.length})</h1>
      <ProductCreate />
      <p className="text-sm text-neutral-600">لكل منتج رابط «استوديو 3D» لرفع النموذج ووضع النقاط التفاعلية.</p>
      <table className="w-full text-sm">
        <thead><tr className="text-start"><th className="text-start">المنتج</th><th className="text-start">النوع</th><th className="text-start">السعر</th><th className="text-start">الخيارات</th><th className="text-start">الحالة</th></tr></thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id} className="border-t">
              <td className="py-2"><Link className="underline" href={`/dashboard/products/${p.id}`}>{p.titleAr}</Link></td><td>{p.productType}</td><td>{Number(p.basePriceSdg).toLocaleString("ar-SD")}</td>
              <td>{p._count.variants}</td><td><Link className="underline" href={`/dashboard/products/${p.id}/studio`}>استوديو 3D</Link></td><td>{p.isActive ? "نشط" : "مخفي"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

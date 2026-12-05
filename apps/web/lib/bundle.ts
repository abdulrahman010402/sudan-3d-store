import { prisma } from "@store/database";

type Line = { variantId: string; qty: number; lookbookId?: string };
export type BundleResult = { discountSdg: number; applied: { lookbookId: string; sets: number; discountSdg: number }[] };
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Bundle discount for "Try the Look" (FR-01.3), computed on the server only. A look's discount applies when the cart holds ALL its products,
 * each on a line tagged with that look (any size/colour of the product). Sets = the smallest tagged quantity among its products.
 * Discount = pct x (price of one chosen variant per product) x sets. Partial looks get no discount. `unit` maps variantId to its server price.
 */
export async function bundleDiscount(lines: Line[], unit: Map<string, { price: number; productId: string }>): Promise<BundleResult> {
  const ids = [...new Set(lines.map((l) => l.lookbookId).filter((x): x is string => !!x))];
  if (!ids.length) return { discountSdg: 0, applied: [] };
  const looks = await prisma.lookbook.findMany({ where: { id: { in: ids }, isActive: true }, include: { items: { include: { variant: { select: { productId: true } } } } } });
  const applied: BundleResult["applied"] = []; let total = 0;
  for (const lb of looks) {
    const pct = Number(lb.bundleDiscountPct); if (pct <= 0) continue;
    const need = [...new Set(lb.items.map((i) => i.variant.productId))]; if (need.length < 2) continue;
    const tagged = lines.filter((l) => l.lookbookId === lb.id && unit.has(l.variantId));
    let sets = Infinity, base = 0;
    for (const pid of need) {
      const ls = tagged.filter((l) => unit.get(l.variantId)!.productId === pid);
      if (!ls.length) { sets = 0; break; }
      sets = Math.min(sets, ls.reduce((a, l) => a + l.qty, 0)); base += unit.get(ls[0]!.variantId)!.price;
    }
    if (!sets || !isFinite(sets)) continue;
    const d = r2((pct / 100) * base * sets); if (d > 0) { applied.push({ lookbookId: lb.id, sets, discountSdg: d }); total += d; }
  }
  return { discountSdg: r2(total), applied };
}

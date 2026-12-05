import { NextResponse } from "next/server";
import { listProducts } from "../../../../lib/catalog";

export const dynamic = "force-dynamic";

/** GET /api/v1/products?category=&phoneModelId=&size=&sort=&compatibleOnly=&q= */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const pm = sp.get("phoneModelId");
  const phoneModelId = pm ? Number(pm) : undefined;
  if (pm && !Number.isInteger(phoneModelId)) return NextResponse.json({ error: "invalid phoneModelId" }, { status: 400 });
  const sort = sp.get("sort") ?? undefined;
  if (sort && !["newest", "price_asc", "price_desc"].includes(sort)) return NextResponse.json({ error: "invalid sort" }, { status: 400 });
  const items = await listProducts({
    category: sp.get("category") ?? undefined, phoneModelId, size: sp.get("size") ?? undefined, sort,
    compatibleOnly: sp.get("compatibleOnly") === "true", q: sp.get("q") ?? undefined,
  });
  if (!items) return NextResponse.json({ error: "category not found" }, { status: 404 });
  return NextResponse.json({ items });
}

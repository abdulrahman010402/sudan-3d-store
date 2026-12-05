import { NextResponse } from "next/server";
import { prisma } from "@store/database";

export const dynamic = "force-dynamic";

/** GET /api/v1/devices/models?brandId= : brands and models for the "جهازك الذكي" bar. */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("brandId");
  const brandId = raw === null ? undefined : Number(raw);
  if (brandId !== undefined && !Number.isInteger(brandId)) return NextResponse.json({ error: "invalid brandId" }, { status: 400 });
  const brands = await prisma.phoneBrand.findMany({
    where: brandId === undefined ? undefined : { id: brandId },
    orderBy: { name: "asc" },
    include: { models: { orderBy: { modelName: "asc" } } },
  });
  return NextResponse.json({ brands }, { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } });
}

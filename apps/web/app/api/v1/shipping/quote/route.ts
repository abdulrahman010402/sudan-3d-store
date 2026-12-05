import { NextResponse } from "next/server";
import { prisma } from "@store/database";
import { quoteShipping } from "@store/core";
import { shippingQuoteRequestSchema } from "@store/shared";

export const dynamic = "force-dynamic";

/** POST /api/v1/shipping/quote : fee and allowed payment policies, computed on the server only. */
export async function POST(req: Request) {
  const parsed = shippingQuoteRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid request" }, { status: 400 });
  const z = await prisma.shippingZone.findFirst({ where: { id: parsed.data.zoneId, isActive: true } });
  if (!z) return NextResponse.json({ error: "zone not found" }, { status: 404 });
  return NextResponse.json({
    ...quoteShipping({ id: z.id, zoneType: z.zoneType, codAllowed: z.codAllowed, shippingFeeSdg: Number(z.shippingFeeSdg) }),
    estimatedDays: z.estimatedDays,
  });
}

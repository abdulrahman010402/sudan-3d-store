import { NextResponse } from "next/server";
import { prisma } from "@store/database";

export const dynamic = "force-dynamic";

/** GET /api/v1/shipping/zones : active zones for the ShippingZonePicker (state, city, neighborhood). */
export async function GET() {
  const zones = await prisma.shippingZone.findMany({
    where: { isActive: true },
    orderBy: [{ zoneType: "asc" }, { stateNameAr: "asc" }, { cityNameAr: "asc" }, { neighborhoodAr: "asc" }],
    select: { id: true, stateNameAr: true, cityNameAr: true, neighborhoodAr: true, zoneType: true, codAllowed: true },
  });
  return NextResponse.json({ zones });
}

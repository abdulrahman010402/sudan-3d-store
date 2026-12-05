import { NextResponse } from "next/server";
import { prisma } from "@store/database";
import { getRedis } from "@store/core";

export const dynamic = "force-dynamic";

export async function GET() {
  const [db, redis] = await Promise.all([
    prisma.$queryRaw`SELECT 1`.then(() => true, () => false),
    getRedis().ping().then((r) => r === "PONG", () => false),
  ]);
  return NextResponse.json({ ok: db && redis, db, redis }, { status: db && redis ? 200 : 503 });
}

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@store/database";
import { SESSION_COOKIE, sha256 } from "../../../../../lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { tokenHash: sha256(token) } });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}

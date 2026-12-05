import { NextResponse } from "next/server";
import { prisma } from "@store/database";
import { getRedis, verifyPassword } from "@store/core";
import { loginSchema, normalizeSudanPhone } from "@store/shared";
import { SESSION_COOKIE, createSession, sessionCookieOptions } from "../../../../../lib/auth";

export const dynamic = "force-dynamic";
const MAX_FAILS = 5;
const WINDOW_S = 15 * 60;

// Fail-open on Redis errors: login still works, but throttling is off. Surfaced by /api/v1/health.
async function failCount(key: string) { try { return Number((await getRedis().get(key)) ?? 0); } catch { return 0; } }
async function addFail(key: string) { try { const r = getRedis(); if ((await r.incr(key)) === 1) await r.expire(key, WINDOW_S); } catch {} }
async function clearFails(key: string) { try { await getRedis().del(key); } catch {} }

/** Same generic error for unknown user, wrong password and disabled account (no user enumeration). */
export async function POST(req: Request) {
  const body = loginSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "invalid request" }, { status: 400 });
  const phone = normalizeSudanPhone(body.data.phone);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const keys = [`login:fail:phone:${phone ?? body.data.phone}`, `login:fail:ip:${ip}`];
  for (const k of keys) if ((await failCount(k)) >= MAX_FAILS) return NextResponse.json({ error: "too many attempts, try again later" }, { status: 429 });

  const user = phone ? await prisma.user.findUnique({ where: { phone } }) : null;
  const ok = !!user && user.isActive && !!user.passwordHash && (await verifyPassword(body.data.password, user.passwordHash));
  if (!ok || !user) {
    await Promise.all(keys.map(addFail));
    return NextResponse.json({ error: "invalid credentials" }, { status: 401 });
  }
  await Promise.all(keys.map(clearFails));
  const { token, expiresAt } = await createSession(user.id);
  await prisma.auditLog.create({ data: { actorId: user.id, action: "auth.login", entityType: "user", entityId: user.id, data: { ip } } });
  const res = NextResponse.json({ ok: true, role: user.role, fullName: user.fullName });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
  return res;
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@store/database";
import { can, type Actor, type Permission } from "@store/core";

export const SESSION_COOKIE = "sid";
const SESSION_DAYS = 7;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await prisma.session.create({ data: { userId, tokenHash: sha256(token), expiresAt } });
  return { token, expiresAt };
}

export function sessionCookieOptions(expires: Date) {
  return { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", expires };
}

export async function actorFromToken(token: string | undefined): Promise<(Actor & { fullName: string }) | null> {
  if (!token) return null;
  const s = await prisma.session.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  if (!s || s.expiresAt < new Date() || !s.user.isActive) return null;
  return { id: s.user.id, role: s.user.role, vendorId: s.user.vendorId, fullName: s.user.fullName };
}

export async function getActor() {
  return actorFromToken((await cookies()).get(SESSION_COOKIE)?.value);
}

/** For server components in the dashboard: redirect to login or to home when permission is missing. */
export async function requirePermission(permission: Permission | null) {
  const actor = await getActor();
  if (!actor || actor.role === "CUSTOMER") redirect("/dashboard/login");
  if (permission && !can(actor, permission)) redirect("/dashboard?denied=1");
  return actor;
}

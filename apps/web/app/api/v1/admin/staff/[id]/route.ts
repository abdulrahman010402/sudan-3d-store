import { prisma } from "@store/database";
import { hashPassword } from "@store/core";
import { staffUpdateSchema } from "@store/shared";
import { audit, guard, json, readJson } from "../../../../../../lib/api";

export const dynamic = "force-dynamic";

/** Change role, deactivate/reactivate, reset password. Guards: no self-lockout, never remove the last active owner. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guard("staff:manage"); if (a instanceof Response) return a;
  const { id } = await params;
  const p = staffUpdateSchema.safeParse(await readJson(req));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !p.success) return json({ error: "invalid request" }, 400);
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u || u.role === "CUSTOMER") return json({ error: "not found" }, 404);
  const d = p.data;
  const losesOwner = u.role === "SUPER_ADMIN" && ((d.role && d.role !== "SUPER_ADMIN") || d.isActive === false);
  if (losesOwner) {
    if (id === a.id) return json({ error: "you cannot demote or deactivate yourself" }, 409);
    const owners = await prisma.user.count({ where: { role: "SUPER_ADMIN", isActive: true } });
    if (owners <= 1) return json({ error: "cannot remove the last active owner" }, 409);
  }
  if (id === a.id && d.isActive === false) return json({ error: "you cannot deactivate yourself" }, 409);
  await prisma.user.update({ where: { id }, data: { role: d.role, isActive: d.isActive, passwordHash: d.password ? await hashPassword(d.password) : undefined } });
  // Role change, deactivation or password reset ends all sessions of that user.
  if (d.role || d.isActive === false || d.password) await prisma.session.deleteMany({ where: { userId: id } });
  await audit(a.id, "staff.update", "user", id, { role: d.role, isActive: d.isActive, passwordReset: !!d.password });
  return json({ ok: true });
}

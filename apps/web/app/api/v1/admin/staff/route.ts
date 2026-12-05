import { prisma } from "@store/database";
import { hashPassword } from "@store/core";
import { staffCreateSchema } from "@store/shared";
import { audit, guard, json, readJson } from "../../../../../lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const a = await guard("staff:manage"); if (a instanceof Response) return a;
  const staff = await prisma.user.findMany({ where: { role: { not: "CUSTOMER" } }, orderBy: { createdAt: "asc" },
    select: { id: true, fullName: true, phone: true, role: true, isActive: true, createdAt: true } });
  return json({ staff });
}

export async function POST(req: Request) {
  const a = await guard("staff:manage"); if (a instanceof Response) return a;
  const p = staffCreateSchema.safeParse(await readJson(req));
  if (!p.success) return json({ error: "invalid request", issues: p.error.issues.map((i) => i.path.join(".")) }, 400);
  if (await prisma.user.findUnique({ where: { phone: p.data.phone } })) return json({ error: "phone already registered" }, 409);
  const vendor = await prisma.vendor.findFirst({ where: { isDefault: true } });
  const u = await prisma.user.create({ data: { fullName: p.data.fullName, phone: p.data.phone, role: p.data.role, vendorId: vendor?.id, passwordHash: await hashPassword(p.data.password) } });
  await audit(a.id, "staff.create", "user", u.id, { role: u.role });
  return json({ id: u.id }, 201);
}

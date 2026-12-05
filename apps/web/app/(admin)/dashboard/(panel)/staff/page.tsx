import { prisma } from "@store/database";
import { requirePermission } from "../../../../../lib/auth";
import { StaffManager } from "./StaffManager";

export default async function StaffPage() {
  const actor = await requirePermission("staff:manage");
  const users = await prisma.user.findMany({ where: { role: { not: "CUSTOMER" } }, orderBy: { createdAt: "asc" }, select: { id: true, fullName: true, phone: true, role: true, isActive: true } });
  return (
    <div className="space-y-2">
      <h1 className="text-xl font-bold">الموظفون</h1>
      <StaffManager users={users} selfId={actor.id} />
    </div>
  );
}

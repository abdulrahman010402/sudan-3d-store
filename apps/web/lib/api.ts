import { NextResponse } from "next/server";
import { prisma, type Prisma } from "@store/database";
import { can, type Permission } from "@store/core";
import { getActor } from "./auth";

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

/** Returns the actor, or a ready 401/403 response. Usage: const a = await guard("catalog:manage"); if (a instanceof Response) return a; */
export async function guard(permission: Permission) {
  const actor = await getActor();
  if (!actor) return json({ error: "unauthenticated" }, 401);
  if (!can(actor, permission)) return json({ error: "forbidden" }, 403);
  return actor;
}

export async function audit(actorId: string, action: string, entityType: string, entityId: string, data: Prisma.InputJsonValue = {}) {
  await prisma.auditLog.create({ data: { actorId, action, entityType, entityId, data } });
}

export async function readJson(req: Request) { return req.json().catch(() => null); }

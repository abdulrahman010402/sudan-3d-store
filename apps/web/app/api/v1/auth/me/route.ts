import { NextResponse } from "next/server";
import { ROLE_PERMISSIONS } from "@store/core";
import { getActor } from "../../../../../lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const a = await getActor();
  if (!a) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  return NextResponse.json({ id: a.id, fullName: a.fullName, role: a.role, permissions: ROLE_PERMISSIONS[a.role] });
}

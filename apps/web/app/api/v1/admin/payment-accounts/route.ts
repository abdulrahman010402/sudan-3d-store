import { prisma } from "@store/database";
import { guard, json } from "../../../../../lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const a = await guard("settings:manage"); if (a instanceof Response) return a;
  return json({ accounts: await prisma.paymentAccount.findMany({ orderBy: { sortOrder: "asc" } }) });
}

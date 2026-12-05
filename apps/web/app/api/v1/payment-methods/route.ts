import { prisma } from "@store/database";
import { enabledGateways, GATEWAY_NAME_AR } from "../../../../lib/gateway";
import { json } from "../../../../lib/api";

export const dynamic = "force-dynamic";

/** Accounts customers can transfer to. Placeholder accounts are hidden in production so nobody pays a dummy number. */
export async function GET() {
  const prod = process.env.NODE_ENV === "production" && process.env.ALLOW_PLACEHOLDER_ACCOUNTS !== "true";
  const rows = await prisma.paymentAccount.findMany({ where: { isActive: true, ...(prod ? { isPlaceholder: false } : {}) }, orderBy: { sortOrder: "asc" } });
  const online = enabledGateways().map((p) => ({ provider: p, displayNameAr: GATEWAY_NAME_AR[p] }));
  return json({ online, methods: rows.map((r) => ({ provider: r.provider, displayNameAr: r.displayNameAr, accountName: r.accountName, accountNumber: r.accountNumber, instructionsAr: r.instructionsAr, placeholder: r.isPlaceholder })) });
}

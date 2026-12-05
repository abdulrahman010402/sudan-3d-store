import { prisma } from "@store/database";
import { requirePermission } from "../../../../../lib/auth";
import { AccountsEditor } from "./AccountsEditor";

export default async function SettingsPage() {
  await requirePermission("settings:manage");
  const accounts = await prisma.paymentAccount.findMany({ orderBy: { sortOrder: "asc" } });
  return (
    <div className="space-y-2">
      <h1 className="text-xl font-bold">حسابات الدفع</h1>
      <p className="text-sm text-neutral-600">هذه الأرقام يراها العملاء عند التحويل. المالك فقط يستطيع تعديلها.</p>
      <AccountsEditor accounts={accounts.map((a) => ({ provider: a.provider, displayNameAr: a.displayNameAr, accountName: a.accountName, accountNumber: a.accountNumber, instructionsAr: a.instructionsAr, isActive: a.isActive, isPlaceholder: a.isPlaceholder }))} />
    </div>
  );
}

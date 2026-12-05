import { can } from "@store/core";
import { requirePermission } from "../../../../../lib/auth";
import { PaymentQueue } from "./PaymentQueue";

export default async function Page() {
  const actor = await requirePermission("payments:view");
  return (
    <div className="space-y-2">
      <h1 className="text-xl font-bold">تدقيق المدفوعات</h1>
      <PaymentQueue canVerify={can(actor, "payments:verify")} />
    </div>
  );
}

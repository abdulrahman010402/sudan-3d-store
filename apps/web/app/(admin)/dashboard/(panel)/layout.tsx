import Link from "next/link";
import type { ReactNode } from "react";
import { can, type Permission } from "@store/core";
import { requirePermission } from "../../../../lib/auth";
import { LogoutButton } from "./LogoutButton";

export const dynamic = "force-dynamic";

const NAV: { href: string; label: string; perm: Permission | null }[] = [
  { href: "/dashboard", label: "الرئيسية", perm: null },
  { href: "/dashboard/products", label: "المنتجات", perm: "catalog:manage" },
  { href: "/dashboard/lookbooks", label: "الإطلالات", perm: "catalog:manage" },
  { href: "/dashboard/orders", label: "الطلبات", perm: "orders:view" },
  { href: "/dashboard/notifications", label: "رسائل واتساب", perm: "orders:view" },
  { href: "/dashboard/payments", label: "تدقيق المدفوعات", perm: "payments:view" },
  { href: "/dashboard/staff", label: "الموظفون", perm: "staff:manage" },
  { href: "/dashboard/settings", label: "حسابات الدفع", perm: "settings:manage" },
];

/** Gate for every dashboard page: must be logged-in staff. Each page adds its own permission check. */
export default async function PanelLayout({ children }: { children: ReactNode }) {
  const actor = await requirePermission(null);
  return (
    <div className="mx-auto max-w-5xl p-4">
      <header className="mb-4 flex flex-wrap items-center gap-2 border-b pb-3">
        <span className="font-bold">لوحة التحكم</span>
        <nav className="flex flex-wrap gap-2">
          {NAV.filter((n) => !n.perm || can(actor, n.perm)).map((n) => (
            <Link key={n.href} href={n.href} className="flex min-h-[44px] items-center rounded-lg border px-3">{n.label}</Link>
          ))}
        </nav>
        <span className="mr-auto text-sm text-neutral-600">{actor.fullName} ({actor.role})</span>
        <LogoutButton />
      </header>
      {children}
    </div>
  );
}

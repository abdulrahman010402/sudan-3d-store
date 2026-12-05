import type { Role } from "@store/shared";

/** Fine-grained permissions. Routes check permissions, never role names. */
export const PERMISSIONS = [
  "settings:manage", "reports:view", "staff:manage", "vendors:manage", "audit:view",
  "payments:verify", "payments:view",
  "orders:view", "orders:fulfill", "shipments:manage",
  "catalog:manage", "assets3d:manage", "lookbooks:manage",
  "vendor:own_products", "vendor:own_orders",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Doc FR-07.1. VENDOR is defined but disabled until vendors are enabled (Phase 5). */
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  SUPER_ADMIN: PERMISSIONS.filter((p) => !p.startsWith("vendor:")),
  VERIFIER: ["payments:verify", "payments:view", "orders:view"],
  DISPATCHER: ["orders:view", "orders:fulfill", "shipments:manage"],
  CONTENT_MGR: ["catalog:manage", "assets3d:manage", "lookbooks:manage"],
  VENDOR: ["vendor:own_products", "vendor:own_orders"],
  CUSTOMER: [],
};

export interface Actor { id: string; role: Role; vendorId?: string | null }

/** Feature flag: vendor role stays closed by default (FR-07.1). */
export function isVendorRoleEnabled(): boolean {
  return process.env.VENDORS_ENABLED === "true";
}

export function can(actor: Actor | null | undefined, permission: Permission): boolean {
  if (!actor) return false;
  if (actor.role === "VENDOR" && !isVendorRoleEnabled()) return false;
  return ROLE_PERMISSIONS[actor.role].includes(permission);
}

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(permission: Permission) { super(`Forbidden: missing ${permission}`); }
}

export function assertCan(actor: Actor | null | undefined, permission: Permission): void {
  if (!can(actor, permission)) throw new ForbiddenError(permission);
}

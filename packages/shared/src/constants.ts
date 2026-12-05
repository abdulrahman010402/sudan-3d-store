export const ROLES = ["SUPER_ADMIN", "VERIFIER", "DISPATCHER", "CONTENT_MGR", "VENDOR", "CUSTOMER"] as const;
export type Role = (typeof ROLES)[number];

export const ZONE_TYPES = ["ZONE_A_ATBARA_LOCAL", "ZONE_B_INTERCITY"] as const;
export type ZoneType = (typeof ZONE_TYPES)[number];

export const PAYMENT_POLICIES = ["COD", "PREPAID_FULL"] as const;
export type PaymentPolicy = (typeof PAYMENT_POLICIES)[number];

export const PAYMENT_PROVIDERS = ["COD", "BANKAK", "OCASH", "FAWRY", "MYCASHI", "BRAVO", "SYBERPAY"] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

/** Order lifecycle, exactly the states of doc section 5.5. */
export const ORDER_STATUSES = [
  "CREATED", "CONFIRMED_COD", "AWAITING_PAYMENT", "PAYMENT_UNDER_REVIEW", "PAYMENT_REJECTED",
  "PAID_CONFIRMED", "PREPARING", "OUT_FOR_LOCAL_DELIVERY", "SHIPPED_INTERCITY", "DELIVERED",
  "DELIVERY_FAILED", "RETURN_REQUESTED", "REFUNDED_OR_EXCHANGED", "EXPIRED_CANCELLED", "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const RESERVATION_TTL_MINUTES = 30;
export const DEFAULT_CURRENCY = "SDG";

export const PRODUCT_TYPES = ["APPAREL", "FASHION_ACC", "PHONE_ACC"] as const;
/** Roles an owner can assign to staff. CUSTOMER and VENDOR are not staff roles in Phase 1. */
export const STAFF_ROLES = ["SUPER_ADMIN", "VERIFIER", "DISPATCHER", "CONTENT_MGR"] as const;

/** Providers a customer can pay by manual transfer + receipt (doc 1.2). */
export const MANUAL_PROVIDERS = ["BANKAK", "OCASH", "FAWRY", "BRAVO"] as const;
export type ManualProvider = (typeof MANUAL_PROVIDERS)[number];

/** Same transfer reference written differently must collide: trim, drop spaces/dashes, uppercase. */
export function normalizeTxRef(ref: string): string {
  return ref.replace(/[\s\-_.]/g, "").toUpperCase();
}

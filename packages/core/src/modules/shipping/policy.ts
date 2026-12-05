import type { PaymentPolicy, ZoneType } from "@store/shared";

export interface ZoneRule {
  id: number;
  zoneType: ZoneType;
  codAllowed: boolean;
  shippingFeeSdg: number;
}

/**
 * Server-side payment policy (doc 1.3 + 7.1). The server never trusts a COD choice from the browser:
 * COD is allowed only when the zone is Zone A AND cod_allowed is true in the database.
 */
export function allowedPaymentPolicies(zone: ZoneRule): PaymentPolicy[] {
  const cod = zone.zoneType === "ZONE_A_ATBARA_LOCAL" && zone.codAllowed;
  return cod ? ["COD", "PREPAID_FULL"] : ["PREPAID_FULL"];
}

export class PolicyViolation extends Error {
  readonly status = 400;
}

export function assertPolicyAllowed(zone: ZoneRule, requested: PaymentPolicy): void {
  if (!allowedPaymentPolicies(zone).includes(requested)) {
    throw new PolicyViolation(`Payment policy ${requested} is not allowed for this zone`);
  }
}

export function quoteShipping(zone: ZoneRule) {
  return {
    zoneId: zone.id,
    zoneType: zone.zoneType,
    shippingFeeSdg: zone.shippingFeeSdg,
    codAllowed: allowedPaymentPolicies(zone).includes("COD"),
    allowedPolicies: allowedPaymentPolicies(zone),
  };
}

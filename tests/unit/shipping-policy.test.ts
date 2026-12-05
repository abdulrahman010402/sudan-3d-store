import { describe, it, expect } from "vitest";
import { allowedPaymentPolicies, assertPolicyAllowed, quoteShipping } from "@store/core";

const atbara = { id: 1, zoneType: "ZONE_A_ATBARA_LOCAL" as const, codAllowed: true, shippingFeeSdg: 2000 };
const portSudan = { id: 2, zoneType: "ZONE_B_INTERCITY" as const, codAllowed: false, shippingFeeSdg: 10000 };

describe("shipping policy (doc 1.3 / 7.1)", () => {
  it("Atbara allows COD and prepaid", () => {
    expect(allowedPaymentPolicies(atbara)).toEqual(["COD", "PREPAID_FULL"]);
    expect(quoteShipping(atbara).codAllowed).toBe(true);
  });
  it("Zone B is prepaid only", () => {
    expect(allowedPaymentPolicies(portSudan)).toEqual(["PREPAID_FULL"]);
    expect(() => assertPolicyAllowed(portSudan, "COD")).toThrow();
  });
  it("Zone B stays prepaid even if the row wrongly says codAllowed", () => {
    expect(allowedPaymentPolicies({ ...portSudan, codAllowed: true })).toEqual(["PREPAID_FULL"]);
  });
});

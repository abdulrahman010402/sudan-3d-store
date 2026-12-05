import { describe, it, expect } from "vitest";
import { requiresPhoneModel, compatibilityFor, evaluateCartLine, sumMoney } from "@store/core";

describe("phone compatibility (FR-02.2)", () => {
  it("cases and screen protectors need a model; earphones and apparel do not", () => {
    expect(requiresPhoneModel("PHONE_ACC", { accessory_subtype: "shockproof_case" })).toBe(true);
    expect(requiresPhoneModel("PHONE_ACC", { accessory_subtype: "screen_protector" })).toBe(true);
    expect(requiresPhoneModel("PHONE_ACC", { accessory_subtype: "earphones" })).toBe(false);
    expect(requiresPhoneModel("APPAREL", { accessory_subtype: "case" })).toBe(false);
    expect(requiresPhoneModel("PHONE_ACC", null)).toBe(false);
  });
  it("badge logic", () => {
    expect(compatibilityFor(true, 5, [5, 6])).toBe(true);
    expect(compatibilityFor(true, 7, [5, 6])).toBe(false);
    expect(compatibilityFor(true, undefined, [5])).toBeNull();
    expect(compatibilityFor(false, 5, [])).toBeNull();
  });
  it("cart line gate", () => {
    const base = { needsModel: true, compatibleModelIds: [1], available: 3, qty: 1 };
    expect(evaluateCartLine({ ...base })).toBe("PHONE_MODEL_REQUIRED");
    expect(evaluateCartLine({ ...base, phoneModelId: 2 })).toBe("INCOMPATIBLE_PHONE_MODEL");
    expect(evaluateCartLine({ ...base, phoneModelId: 1 })).toBeNull();
    expect(evaluateCartLine({ ...base, phoneModelId: 1, qty: 4 })).toBe("OUT_OF_STOCK");
    expect(evaluateCartLine({ ...base, phoneModelId: 1, qty: 0 })).toBe("QTY_INVALID");
    expect(evaluateCartLine({ needsModel: false, compatibleModelIds: [], available: 1, qty: 1 })).toBeNull();
  });
  it("money sum has no float drift", () => expect(sumMoney([0.1, 0.2, 100.05])).toBe(100.35));
});

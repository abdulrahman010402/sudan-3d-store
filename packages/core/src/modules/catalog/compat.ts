/** Phone-accessory subtypes that only fit specific phone models (FR-02.2). Others (earphones, power banks) are generic. */
const MODEL_SPECIFIC = new Set(["shockproof_case", "case", "screen_protector", "charger_cable", "charger"]);

export function requiresPhoneModel(productType: string, dynamicAttributes: unknown): boolean {
  if (productType !== "PHONE_ACC") return false;
  const sub = (dynamicAttributes as { accessory_subtype?: string } | null)?.accessory_subtype;
  return !!sub && MODEL_SPECIFIC.has(sub);
}

/** true/false when we can tell, null when compatibility does not apply or no device is chosen. */
export function compatibilityFor(
  needsModel: boolean,
  phoneModelId: number | undefined,
  compatibleModelIds: number[],
): boolean | null {
  if (!needsModel || phoneModelId === undefined) return null;
  return compatibleModelIds.includes(phoneModelId);
}

export type CartLineError = "QTY_INVALID" | "OUT_OF_STOCK" | "PHONE_MODEL_REQUIRED" | "INCOMPATIBLE_PHONE_MODEL";

/** Server-side cart rules. The browser block is only a convenience; this is the real gate. */
export function evaluateCartLine(i: {
  needsModel: boolean; phoneModelId?: number; compatibleModelIds: number[]; available: number; qty: number;
}): CartLineError | null {
  if (!Number.isInteger(i.qty) || i.qty < 1 || i.qty > 20) return "QTY_INVALID";
  if (i.needsModel) {
    if (i.phoneModelId === undefined) return "PHONE_MODEL_REQUIRED";
    if (!i.compatibleModelIds.includes(i.phoneModelId)) return "INCOMPATIBLE_PHONE_MODEL";
  }
  if (i.available < i.qty) return "OUT_OF_STOCK";
  return null;
}

/** SDG amounts as integers of 0.01 to avoid float drift. */
export function sumMoney(values: number[]): number {
  return Math.round(values.reduce((a, v) => a + Math.round(v * 100), 0)) / 100;
}

import { z } from "zod";

/**
 * Sudanese mobile numbers. Accepts 0912345678, 912345678, +249912345678, 00249912345678.
 * Mobile prefixes: 09x and 01x (Zain 090/091/096, MTN 092/097/099... 01x for Sudani/Zain/MTN ranges).
 * Normalised output: +2499XXXXXXXX or +2491XXXXXXXX.
 */
export function normalizeSudanPhone(input: string): string | null {
  const digits = input.replace(/[\s\-()]/g, "");
  let national: string;
  if (/^\+249\d{9}$/.test(digits)) national = digits.slice(4);
  else if (/^00249\d{9}$/.test(digits)) national = digits.slice(5);
  else if (/^249\d{9}$/.test(digits)) national = digits.slice(3);
  else if (/^0\d{9}$/.test(digits)) national = digits.slice(1);
  else if (/^\d{9}$/.test(digits)) national = digits;
  else return null;
  if (!/^[19]\d{8}$/.test(national)) return null;
  return `+249${national}`;
}

export const sudanPhoneSchema = z
  .string()
  .transform((v, ctx) => {
    const n = normalizeSudanPhone(v);
    if (!n) ctx.addIssue({ code: "custom", message: "رقم هاتف سوداني غير صالح" });
    return n ?? z.NEVER;
  });

/** Bankak BBAN style account reference: digits only, 6-20 long (adjust when owner confirms format). */
export const bbanSchema = z.string().regex(/^\d{6,20}$/, "رقم حساب غير صالح");

export const guestContactSchema = z.object({
  guestName: z.string().trim().min(2).max(100),
  guestPhone: sudanPhoneSchema,
  guestWhatsapp: sudanPhoneSchema.optional(),
});

export const shippingQuoteRequestSchema = z.object({
  zoneId: z.number().int().positive(),
});

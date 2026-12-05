import { z } from "zod";
import { PRODUCT_TYPES, STAFF_ROLES } from "./constants";
import { sudanPhoneSchema } from "./validators";

const slug = z.string().min(2).max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug: lowercase letters, digits, dashes");
const money = z.number().nonnegative().max(1_000_000_000).multipleOf(0.01);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const productCreateSchema = z.object({
  slug, categorySlug: z.string().min(1), titleAr: z.string().trim().min(2).max(200), titleEn: z.string().trim().max(200).optional(),
  productType: z.enum(PRODUCT_TYPES), basePriceSdg: money, compareAtPriceSdg: money.optional(),
  heroBgHex: hex.optional(), isFeaturedHero: z.boolean().default(false), dynamicAttributes: z.record(z.unknown()).default({}), isActive: z.boolean().default(true),
});
export const productUpdateSchema = productCreateSchema.omit({ slug: true, productType: true, categorySlug: true }).partial();

export const variantCreateSchema = z.object({
  sku: z.string().trim().min(2).max(60), size: z.string().max(20).optional(), colorName: z.string().max(40).optional(),
  colorHex: hex.optional(), priceOverrideSdg: money.optional(), stockQty: z.number().int().min(0).max(1_000_000).default(0),
  compatibleModelIds: z.array(z.number().int().positive()).max(500).default([]),
});
export const variantUpdateSchema = z.object({
  size: z.string().max(20).nullable().optional(), colorName: z.string().max(40).nullable().optional(), colorHex: hex.nullable().optional(),
  priceOverrideSdg: money.nullable().optional(), stockQty: z.number().int().min(0).max(1_000_000).optional(),
  compatibleModelIds: z.array(z.number().int().positive()).max(500).optional(),
});

export const staffCreateSchema = z.object({
  fullName: z.string().trim().min(2).max(100), phone: sudanPhoneSchema, role: z.enum(STAFF_ROLES), password: z.string().min(10).max(200),
});
export const staffUpdateSchema = z.object({
  role: z.enum(STAFF_ROLES).optional(), isActive: z.boolean().optional(), password: z.string().min(10).max(200).optional(),
});

export const orderCreateSchema = z.object({
  items: z.array(z.object({
    variantId: z.string().uuid(), qty: z.number().int().min(1).max(20), phoneModelId: z.number().int().positive().optional(), lookbookId: z.string().uuid().optional(),
  })).min(1).max(50),
  zoneId: z.number().int().positive(),
  paymentPolicy: z.enum(["COD", "PREPAID_FULL"]),
  guestName: z.string().trim().min(2).max(100),
  guestPhone: sudanPhoneSchema,
  guestWhatsapp: sudanPhoneSchema.optional(),
  addressDetails: z.string().trim().min(3).max(500),
});

export const paymentAccountUpdateSchema = z.object({
  displayNameAr: z.string().trim().min(2).max(60).optional(), accountName: z.string().trim().min(2).max(100).optional(),
  accountNumber: z.string().trim().min(3).max(60).optional(), instructionsAr: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional(), sortOrder: z.number().int().min(0).max(100).optional(),
});
export const paymentDecisionSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("APPROVE") }),
  z.object({ decision: z.literal("REJECT"), reason: z.string().trim().min(3, "reason required").max(300) }),
]);

export const orderActionSchema = z.object({
  action: z.enum(["PREPARE", "DELIVER", "DELIVERY_FAILED", "CANCEL"]),
  reason: z.string().trim().min(3).max(300).optional(),
}).refine((v) => v.action !== "CANCEL" || !!v.reason, { message: "cancel needs a reason", path: ["reason"] });

const phoneLike = z.string().trim().regex(/^[+\d][\d\s\-]{5,19}$/, "phone");
/** Zone A (Atbara): shop courier. */
export const shipmentLocalSchema = z.object({ courierName: z.string().trim().min(2).max(100), courierPhone: phoneLike.optional() });
/** Zone B: bus/parcel office or logistics company. Waybill photo is required (doc 1.3). */
export const shipmentIntercitySchema = z.object({
  carrierType: z.enum(["INTERCITY_BUS", "LOGISTICS_CO"]), carrierName: z.string().trim().min(2).max(100),
  waybillNumber: z.string().trim().min(1).max(60), driverOrOfficePhone: phoneLike,
  expectedArrival: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
});

export const lookbookSchema = z.object({
  titleAr: z.string().trim().min(2).max(120), modelImageUrl: z.string().url().max(500).optional().nullable(),
  bundleDiscountPct: z.number().min(0).max(50).multipleOf(0.01).default(0), isActive: z.boolean().default(true),
  variantIds: z.array(z.string().uuid()).min(2).max(6),
});
export const lookbookUpdateSchema = lookbookSchema.partial();

import { z } from "zod";

export const cartPriceRequestSchema = z.object({
  items: z.array(z.object({
    variantId: z.string().uuid(),
    qty: z.number().int().min(1).max(20),
    phoneModelId: z.number().int().positive().optional(),
    lookbookId: z.string().uuid().optional(),
  })).min(1).max(50),
});
export type CartPriceRequest = z.infer<typeof cartPriceRequestSchema>;

export const loginSchema = z.object({
  phone: z.string().min(5).max(20),
  password: z.string().min(1).max(200),
});

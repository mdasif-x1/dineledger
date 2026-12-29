import { z } from "zod";
import { validateThemeContrast } from "@/lib/contrast";

const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Expected 6-digit hex color");
const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date");
const hhmmSchema = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Expected HH:MM (24h)");
const safeHttpsUrlSchema = z
  .string()
  .max(500)
  .refine(
    (v) => v === "" || v.startsWith("https://") || v.startsWith("http://"),
    "URL must start with http:// or https://",
  );

export const domainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(253)
  .regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/, "Invalid domain hostname");

export const themeSchema = z
  .strictObject({
    preset: z.enum(["editorial", "minimal", "spice"]).default("editorial"),
    primary: hexColorSchema,
    accent: hexColorSchema,
  })
  .superRefine((theme, ctx) => {
    const check = validateThemeContrast(theme);
    if (!check.ok) {
      for (const msg of check.failures) {
        ctx.addIssue({ code: "custom", message: msg });
      }
    }
  });

export const sectionsSchema = z.strictObject({
  offers: z.boolean(),
  categories: z.boolean(),
  featured: z.boolean(),
  story: z.boolean(),
  gallery: z.boolean(),
});

export const openingHourSchema = z.strictObject({
  day: z.number().int().min(0).max(6),
  open: hhmmSchema,
  close: hhmmSchema,
  closed: z.boolean().optional().default(false),
});

export const offerSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(80),
    text: z.string().trim().min(1).max(240),
    image: z.string().trim().max(300).optional(),
    startsOn: dateStringSchema.optional(),
    endsOn: dateStringSchema.optional(),
  })
  .superRefine((offer, ctx) => {
    if (offer.startsOn && offer.endsOn && offer.endsOn < offer.startsOn) {
      ctx.addIssue({ code: "custom", path: ["endsOn"], message: "endsOn must be on or after startsOn" });
    }
  });

export const siteSettingsSchema = z.strictObject({
  name: z.string().trim().min(1).max(100).optional(),
  tagline: z.string().trim().max(120).optional(),
  theme: themeSchema.optional(),
  sections: sectionsSchema.optional(),
  content: z
    .strictObject({
      storyTitle: z.string().trim().max(100).optional(),
      story: z.string().trim().max(1200).optional(),
      address: z.string().trim().max(300).optional(),
      mapUrl: safeHttpsUrlSchema.optional(),
      phone: z.string().trim().max(20).optional(),
      whatsapp: z.string().trim().max(20).optional(),
    })
    .optional(),
  hours: z.array(openingHourSchema).max(7).optional(),
  offers: z.array(offerSchema).max(5).optional(),
  reviewUrl: safeHttpsUrlSchema.optional(),
});

export type SiteSettingsInput = z.infer<typeof siteSettingsSchema>;
export type ThemeInput = z.infer<typeof themeSchema>;

export const createRestaurantInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  tagline: z.string().trim().max(120).optional().default(""),
  isSampleDemo: z.boolean().optional().default(false),
  domains: z.array(domainSchema).min(1).max(10),
  plan: z.string().trim().min(1).max(40).optional().default("standard"),
  paidUntil: z.coerce.date(),
  graceDays: z.number().int().min(0).max(60).optional().default(7),
});

export type CreateRestaurantInput = z.infer<typeof createRestaurantInputSchema>;

import { z } from "zod";

// Bounds match PRD §4.4 verbatim.
export const campaignSettingsSchema = z
  .strictObject({
    active: z.boolean().optional().default(true),
    visitsRequired: z.number().int().min(2).max(30),
    cycleDays: z.number().int().min(1).max(365),
    rateBps: z.number().int().min(0).max(2000), // 0% to 20%
    capPaise: z.number().int().min(0).max(10_000_000), // up to ₹1,00,000 safety ceiling
    floorPaise: z.number().int().min(0).max(10_000_000),
    rewardValidDays: z.number().int().min(1).max(365),
    minBillPaise: z.number().int().min(0).max(10_000_000),
    minRedeemMultiplier: z.number().int().min(1).max(10),
  })
  .refine((v) => v.floorPaise <= v.capPaise, {
    message: "Reward floor cannot exceed the reward cap.",
    path: ["floorPaise"],
  });

export type CampaignSettingsInput = z.infer<typeof campaignSettingsSchema>;

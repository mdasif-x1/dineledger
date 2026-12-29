import { AppError } from "@/platform/errors";
import { invalidateTenantCache } from "@/platform/tenantCache";
import {
  createRestaurantDoc,
  findRestaurantByDomain,
  findRestaurantById,
  syncRestaurantIndexes,
  updateRestaurantSiteSettings,
  type RestaurantRecord,
} from "./repo";
import {
  createRestaurantInputSchema,
  siteSettingsSchema,
  type CreateRestaurantInput,
  type SiteSettingsInput,
} from "./schema";

export type { RestaurantRecord, CreateRestaurantInput, SiteSettingsInput };

export async function getRestaurantByDomain(domain: string): Promise<RestaurantRecord | null> {
  return findRestaurantByDomain(domain);
}

export async function getRestaurantForTenant(restaurantId: string): Promise<RestaurantRecord> {
  const doc = await findRestaurantById(restaurantId);
  if (!doc) {
    throw new AppError("NOT_FOUND", "Restaurant not found.");
  }
  return doc;
}

export async function createRestaurant(raw: CreateRestaurantInput): Promise<RestaurantRecord> {
  const parsed = createRestaurantInputSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("VALIDATION", "Invalid restaurant details.");
  }
  const created = await createRestaurantDoc(parsed.data);
  invalidateTenantCache(created.domains);
  return created;
}

export async function updateSiteSettings(
  restaurantId: string,
  raw: SiteSettingsInput,
): Promise<RestaurantRecord> {
  const parsed = siteSettingsSchema.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
      if (!fields[key]) fields[key] = issue.message;
    }
    throw new AppError("VALIDATION", "Invalid site settings.", { fields });
  }

  const updated = await updateRestaurantSiteSettings(restaurantId, parsed.data);
  if (!updated) {
    throw new AppError("NOT_FOUND", "Restaurant not found.");
  }
  invalidateTenantCache(updated.domains);
  return updated;
}

export { syncRestaurantIndexes };

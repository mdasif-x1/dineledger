// Restaurant module public boundary (TRD §3).
export {
  createRestaurant,
  getRestaurantByDomain,
  getRestaurantForTenant,
  syncRestaurantIndexes,
  updateSiteSettings,
  type CreateRestaurantInput,
  type RestaurantRecord,
  type SiteSettingsInput,
} from "./service";
export {
  createRestaurantInputSchema,
  domainSchema,
  offerSchema,
  openingHourSchema,
  sectionsSchema,
  siteSettingsSchema,
  themeSchema,
} from "./schema";

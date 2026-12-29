import mongoose, { Schema, type HydratedDocument, type InferSchemaType, type Model } from "mongoose";

// Note: `restaurants` is intentionally exempt from tenantPlugin (TRD §4),
// because it IS the root tenant table resolved from Host.

const openingHourSchema = new Schema(
  {
    day: { type: Number, required: true, min: 0, max: 6 },
    open: { type: String, required: true },
    close: { type: String, required: true },
    closed: { type: Boolean, default: false },
  },
  { _id: false },
);

const offerSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    text: { type: String, required: true, trim: true, maxlength: 240 },
    image: { type: String, trim: true, maxlength: 300 },
    startsOn: { type: String, trim: true }, // YYYY-MM-DD evaluated in IST
    endsOn: { type: String, trim: true }, // YYYY-MM-DD evaluated in IST
  },
  { _id: true },
);

const imageAssetSchema = new Schema(
  {
    publicId: { type: String, required: true, trim: true, maxlength: 240 },
    width: { type: Number, required: true, min: 1 },
    height: { type: Number, required: true, min: 1 },
    bytes: { type: Number, required: true, min: 1 },
    alt: { type: String, required: true, trim: true, maxlength: 140 },
  },
  { _id: false },
);

const restaurantSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    tagline: { type: String, trim: true, maxlength: 120, default: "" },
    isSampleDemo: { type: Boolean, default: false },
    domains: {
      type: [String],
      required: true,
      validate: {
        validator: (arr: string[]) => arr.length > 0 && arr.length <= 10,
        message: "domains must contain between 1 and 10 hostnames",
      },
    },
    status: {
      type: String,
      enum: ["active", "suspended"],
      required: true,
      default: "active",
    },
    plan: { type: String, required: true, trim: true, maxlength: 40, default: "standard" },
    paidUntil: { type: Date, required: true },
    graceDays: { type: Number, required: true, min: 0, max: 60, default: 7 },
    suspendedAt: { type: Date, default: null },
    theme: {
      preset: { type: String, required: true, default: "editorial" },
      primary: { type: String, required: true, default: "#8E1230" },
      accent: { type: String, required: true, default: "#F2B705" },
    },
    sections: {
      offers: { type: Boolean, default: true },
      categories: { type: Boolean, default: true },
      featured: { type: Boolean, default: true },
      story: { type: Boolean, default: true },
      gallery: { type: Boolean, default: true },
    },
    content: {
      storyTitle: { type: String, trim: true, maxlength: 100, default: "" },
      story: { type: String, trim: true, maxlength: 1200, default: "" },
      address: { type: String, trim: true, maxlength: 300, default: "" },
      mapUrl: { type: String, trim: true, maxlength: 500, default: "" },
      phone: { type: String, trim: true, maxlength: 20, default: "" },
      whatsapp: { type: String, trim: true, maxlength: 20, default: "" },
    },
    hours: { type: [openingHourSchema], default: [] },
    offers: {
      type: [offerSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 5,
        message: "At most 5 offers are allowed (TRD §7)",
      },
    },
    reviewUrl: { type: String, trim: true, maxlength: 500, default: "" },
    logo: { type: imageAssetSchema, default: null },
    hero: { type: imageAssetSchema, default: null },
    gallery: {
      type: [imageAssetSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 24,
        message: "At most 24 gallery images are allowed (TRD §7)",
      },
    },
  },
  { timestamps: true, collection: "restaurants" },
);

restaurantSchema.index({ domains: 1 }, { unique: true });
restaurantSchema.index({ status: 1, paidUntil: 1 });

export type RestaurantDoc = InferSchemaType<typeof restaurantSchema>;
export type RestaurantHydrated = HydratedDocument<RestaurantDoc>;

export function getRestaurantModel(): Model<RestaurantDoc> {
  const existing = mongoose.models.Restaurant as Model<RestaurantDoc> | undefined;
  return existing ?? mongoose.model<RestaurantDoc>("Restaurant", restaurantSchema);
}

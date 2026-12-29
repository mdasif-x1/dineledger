import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { tenantPlugin } from "@/platform/tenantPlugin";

const menuCategorySchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    sort: { type: Number, required: true, default: 0 },
    archived: { type: Boolean, required: true, default: false },
  },
  { collection: "menuCategories", timestamps: true },
);
menuCategorySchema.plugin(tenantPlugin);
menuCategorySchema.index({ restaurantId: 1, name: 1 }, { unique: true });
menuCategorySchema.index({ restaurantId: 1, archived: 1, sort: 1 });

const menuItemImageSchema = new Schema(
  {
    publicId: { type: String, required: true, trim: true, maxlength: 240 },
    width: { type: Number, required: true, min: 1 },
    height: { type: Number, required: true, min: 1 },
    bytes: { type: Number, required: true, min: 1 },
    alt: { type: String, required: true, trim: true, maxlength: 140 },
  },
  { _id: false },
);

const menuItemSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 240, default: "" },
    pricePaise: { type: Number, required: true, min: 1 },
    diet: { type: String, enum: ["veg", "non-veg", "egg"], required: true },
    featured: { type: Boolean, required: true, default: false },
    available: { type: Boolean, required: true, default: true },
    archived: { type: Boolean, required: true, default: false },
    image: { type: menuItemImageSchema, default: null },
    sort: { type: Number, required: true, default: 0 },
  },
  { collection: "menuItems", timestamps: true },
);
menuItemSchema.plugin(tenantPlugin);
menuItemSchema.index({ restaurantId: 1, archived: 1, categoryId: 1, sort: 1 });
menuItemSchema.index({ restaurantId: 1, archived: 1, featured: 1, available: 1 });

export type MenuCategoryDoc = InferSchemaType<typeof menuCategorySchema>;
export type MenuItemDoc = InferSchemaType<typeof menuItemSchema>;

export function getMenuCategoryModel(): Model<MenuCategoryDoc> {
  const existing = mongoose.models.MenuCategory as Model<MenuCategoryDoc> | undefined;
  return existing ?? mongoose.model<MenuCategoryDoc>("MenuCategory", menuCategorySchema);
}

export function getMenuItemModel(): Model<MenuItemDoc> {
  const existing = mongoose.models.MenuItem as Model<MenuItemDoc> | undefined;
  return existing ?? mongoose.model<MenuItemDoc>("MenuItem", menuItemSchema);
}

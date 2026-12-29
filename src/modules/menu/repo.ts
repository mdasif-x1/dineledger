import mongoose from "mongoose";
import { connectDb } from "@/platform/db";
import {
  getMenuCategoryModel,
  getMenuItemModel,
  type MenuCategoryDoc,
  type MenuItemDoc,
} from "./model";
import type { DietType } from "./schema";

export interface CategoryRecord {
  id: string;
  name: string;
  sort: number;
  archived: boolean;
}

export interface MenuItemRecord {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  pricePaise: number;
  diet: DietType;
  featured: boolean;
  available: boolean;
  archived: boolean;
  image: MenuItemDoc["image"];
  sort: number;
}

type LeanCategory = MenuCategoryDoc & { _id: mongoose.Types.ObjectId };
type LeanItem = MenuItemDoc & { _id: mongoose.Types.ObjectId };

function toCategory(doc: LeanCategory): CategoryRecord {
  return {
    id: String(doc._id),
    name: doc.name,
    sort: doc.sort,
    archived: doc.archived,
  };
}

function toItem(doc: LeanItem): MenuItemRecord {
  return {
    id: String(doc._id),
    categoryId: String(doc.categoryId),
    name: doc.name,
    description: doc.description ?? "",
    pricePaise: doc.pricePaise,
    diet: doc.diet,
    featured: doc.featured,
    available: doc.available,
    archived: doc.archived,
    image: doc.image ?? null,
    sort: doc.sort,
  };
}

export async function listCategories(
  restaurantId: string,
  options: { includeArchived?: boolean; session?: mongoose.ClientSession } = {},
): Promise<CategoryRecord[]> {
  await connectDb();
  const filter: Record<string, unknown> = {
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
  };
  if (!options.includeArchived) filter.archived = false;
  const rows = await getMenuCategoryModel()
    .find(filter, null, options.session ? { session: options.session } : undefined)
    .sort({ sort: 1, name: 1 })
    .lean<LeanCategory[]>();
  return rows.map(toCategory);
}

export async function findCategoryById(
  restaurantId: string,
  categoryId: string,
  session?: mongoose.ClientSession,
): Promise<CategoryRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(categoryId)) return null;
  await connectDb();
  const doc = await getMenuCategoryModel()
    .findOne(
      {
        _id: new mongoose.Types.ObjectId(categoryId),
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
      },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanCategory | null>();
  return doc ? toCategory(doc) : null;
}

export async function createCategory(
  restaurantId: string,
  input: { name: string; sort: number },
  session?: mongoose.ClientSession,
): Promise<CategoryRecord> {
  await connectDb();
  const [created] = await getMenuCategoryModel().create(
    [
      {
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
        name: input.name,
        sort: input.sort,
        archived: false,
      },
    ],
    session ? { session } : undefined,
  );
  return toCategory(created!.toObject() as unknown as LeanCategory);
}

export async function updateCategory(
  restaurantId: string,
  categoryId: string,
  updates: { name?: string; sort?: number; archived?: boolean },
): Promise<CategoryRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(categoryId)) return null;
  await connectDb();
  const setFields: Record<string, unknown> = {};
  if (updates.name !== undefined) setFields.name = updates.name;
  if (updates.sort !== undefined) setFields.sort = updates.sort;
  if (updates.archived !== undefined) setFields.archived = updates.archived;

  const updated = await getMenuCategoryModel()
    .findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(categoryId),
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
      },
      { $set: setFields },
      { returnDocument: "after", runValidators: true },
    )
    .lean<LeanCategory | null>();
  return updated ? toCategory(updated) : null;
}

export async function createMenuItemDoc(
  restaurantId: string,
  input: {
    categoryId: string;
    name: string;
    description: string;
    pricePaise: number;
    diet: DietType;
    featured: boolean;
    available: boolean;
    image: MenuItemDoc["image"];
    sort: number;
  },
  session?: mongoose.ClientSession,
): Promise<MenuItemRecord> {
  await connectDb();
  const [created] = await getMenuItemModel().create(
    [
      {
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
        categoryId: new mongoose.Types.ObjectId(input.categoryId),
        name: input.name,
        description: input.description,
        pricePaise: input.pricePaise,
        diet: input.diet,
        featured: input.featured,
        available: input.available,
        archived: false,
        image: input.image,
        sort: input.sort,
      },
    ],
    session ? { session } : undefined,
  );
  return toItem(created!.toObject() as unknown as LeanItem);
}

export async function findMenuItemById(
  restaurantId: string,
  itemId: string,
  session?: mongoose.ClientSession,
): Promise<MenuItemRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(itemId)) return null;
  await connectDb();
  const doc = await getMenuItemModel()
    .findOne(
      {
        _id: new mongoose.Types.ObjectId(itemId),
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
      },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanItem | null>();
  return doc ? toItem(doc) : null;
}

export async function findMenuItemsByIds(
  restaurantId: string,
  itemIds: readonly string[],
  session?: mongoose.ClientSession,
): Promise<MenuItemRecord[]> {
  const validIds = itemIds
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));
  if (validIds.length === 0) return [];
  await connectDb();
  const rows = await getMenuItemModel()
    .find(
      {
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
        _id: { $in: validIds },
      },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanItem[]>();
  return rows.map(toItem);
}

export async function listMenuItemsPaginated(
  restaurantId: string,
  options: { cursor?: string; limit: number; categoryId?: string; includeArchived?: boolean },
) {
  await connectDb();
  const filter: Record<string, unknown> = {
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
  };
  if (!options.includeArchived) filter.archived = false;
  if (options.categoryId && mongoose.Types.ObjectId.isValid(options.categoryId)) {
    filter.categoryId = new mongoose.Types.ObjectId(options.categoryId);
  }
  if (options.cursor && mongoose.Types.ObjectId.isValid(options.cursor)) {
    filter._id = { $gt: new mongoose.Types.ObjectId(options.cursor) };
  }

  const rows = await getMenuItemModel()
    .find(filter)
    .sort({ _id: 1 })
    .limit(options.limit + 1)
    .lean<LeanItem[]>();

  const hasMore = rows.length > options.limit;
  const page = hasMore ? rows.slice(0, options.limit) : rows;
  const last = page.at(-1);
  return {
    items: page.map(toItem),
    nextCursor: hasMore && last ? String(last._id) : null,
  };
}

export async function listActiveItemsForTenant(
  restaurantId: string,
  options: { availableOnly?: boolean; session?: mongoose.ClientSession } = {},
): Promise<MenuItemRecord[]> {
  await connectDb();
  const filter: Record<string, unknown> = {
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
    archived: false,
  };
  if (options.availableOnly) filter.available = true;
  const rows = await getMenuItemModel()
    .find(filter, null, options.session ? { session: options.session } : undefined)
    .sort({ sort: 1, name: 1 })
    .lean<LeanItem[]>();
  return rows.map(toItem);
}

export async function updateMenuItem(
  restaurantId: string,
  itemId: string,
  updates: Partial<{
    categoryId: string;
    name: string;
    description: string;
    pricePaise: number;
    diet: DietType;
    featured: boolean;
    available: boolean;
    archived: boolean;
    image: MenuItemDoc["image"];
    sort: number;
  }>,
): Promise<MenuItemRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(itemId)) return null;
  await connectDb();
  const setFields: Record<string, unknown> = {};
  if (updates.categoryId !== undefined) setFields.categoryId = new mongoose.Types.ObjectId(updates.categoryId);
  if (updates.name !== undefined) setFields.name = updates.name;
  if (updates.description !== undefined) setFields.description = updates.description;
  if (updates.pricePaise !== undefined) setFields.pricePaise = updates.pricePaise;
  if (updates.diet !== undefined) setFields.diet = updates.diet;
  if (updates.featured !== undefined) setFields.featured = updates.featured;
  if (updates.available !== undefined) setFields.available = updates.available;
  if (updates.archived !== undefined) {
    setFields.archived = updates.archived;
    if (updates.archived) setFields.available = false;
  }
  if (updates.image !== undefined) setFields.image = updates.image;
  if (updates.sort !== undefined) setFields.sort = updates.sort;

  const updated = await getMenuItemModel()
    .findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(itemId),
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
      },
      { $set: setFields },
      { returnDocument: "after", runValidators: true },
    )
    .lean<LeanItem | null>();
  return updated ? toItem(updated) : null;
}

export async function listActiveItemsWithCreatedAt(
  restaurantId: string,
): Promise<Array<{ id: string; name: string; categoryId: string; pricePaise: number; createdAt: Date }>> {
  await connectDb();
  const rows = await getMenuItemModel()
    .find(
      { restaurantId: new mongoose.Types.ObjectId(restaurantId), archived: false },
      { name: 1, categoryId: 1, pricePaise: 1, createdAt: 1 },
    )
    .lean<Array<{ _id: mongoose.Types.ObjectId; name: string; categoryId: mongoose.Types.ObjectId; pricePaise: number; createdAt?: Date }>>();
  return rows.map((r) => ({
    id: String(r._id),
    name: r.name,
    categoryId: String(r.categoryId),
    pricePaise: r.pricePaise,
    createdAt: r.createdAt ?? new Date(0),
  }));
}

export async function syncMenuIndexes(): Promise<void> {
  await connectDb();
  await Promise.all([
    getMenuCategoryModel().syncIndexes(),
    getMenuItemModel().syncIndexes(),
  ]);
}

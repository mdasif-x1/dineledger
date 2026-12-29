import { writeAuditLog } from "@/platform/audit";
import { withTransaction } from "@/platform/db";
import { AppError } from "@/platform/errors";
import { lookupIdempotency, saveIdempotency } from "@/platform/idempotency";
import { buildTenantUploadFolder } from "@/platform/images";
import { analyzeBulkRows, type BulkMenuPreview, type RawBulkRow } from "./bulkParser";
import {
  createCategory,
  createMenuItemDoc,
  findCategoryById,
  findMenuItemById,
  findMenuItemsByIds,
  listActiveItemsForTenant,
  listActiveItemsWithCreatedAt,
  listCategories,
  listMenuItemsPaginated,
  syncMenuIndexes,
  updateCategory,
  updateMenuItem,
  type CategoryRecord,
  type MenuItemRecord,
} from "./repo";
import type { DietType } from "./schema";

export type { CategoryRecord, MenuItemRecord, BulkMenuPreview };
export {
  findMenuItemById,
  findMenuItemsByIds,
  listActiveItemsWithCreatedAt,
  listCategories,
  listMenuItemsPaginated,
  syncMenuIndexes,
};

function assertImageOwnedByTenant(
  restaurantId: string,
  image: { publicId: string } | null | undefined,
): void {
  if (!image) return;
  const expectedPrefix = `${buildTenantUploadFolder(restaurantId, "menu")}/`;
  if (!image.publicId.startsWith(expectedPrefix) || image.publicId.includes("..")) {
    throw new AppError("FORBIDDEN", "Image asset does not belong to this restaurant.");
  }
}

export async function getPublicMenu(restaurantId: string) {
  const [categories, items] = await Promise.all([
    listCategories(restaurantId, { includeArchived: false }),
    listActiveItemsForTenant(restaurantId, { availableOnly: true }),
  ]);

  const byCategory = new Map<string, MenuItemRecord[]>();
  for (const item of items) {
    const bucket = byCategory.get(item.categoryId);
    if (bucket) bucket.push(item);
    else byCategory.set(item.categoryId, [item]);
  }

  return {
    categories: categories
      .map((cat) => ({
        id: cat.id,
        name: cat.name,
        sort: cat.sort,
        items: byCategory.get(cat.id) ?? [],
      }))
      .filter((cat) => cat.items.length > 0),
  };
}

export async function addMenuCategory(params: {
  restaurantId: string;
  actorId: string;
  requestId: string;
  name: string;
  sort?: number;
}): Promise<CategoryRecord> {
  const existing = await listCategories(params.restaurantId, { includeArchived: true });
  const nextSort =
    params.sort ?? (existing.length > 0 ? Math.max(...existing.map((c) => c.sort)) + 10 : 0);

  try {
    const created = await createCategory(params.restaurantId, { name: params.name, sort: nextSort });
    await writeAuditLog({
      restaurantId: params.restaurantId,
      actorId: params.actorId,
      role: "owner",
      action: "MENU_CATEGORY_CREATED",
      targetId: created.id,
      after: { name: created.name, sort: created.sort },
      requestId: params.requestId,
    });
    return created;
  } catch (err: unknown) {
    if ((err as { code?: number }).code === 11000) {
      throw new AppError("CONFLICT", "A category with this name already exists.");
    }
    throw err;
  }
}

export async function editMenuCategory(params: {
  restaurantId: string;
  categoryId: string;
  actorId: string;
  requestId: string;
  updates: { name?: string; sort?: number; archived?: boolean };
}): Promise<CategoryRecord> {
  try {
    const updated = await updateCategory(params.restaurantId, params.categoryId, params.updates);
    if (!updated) throw new AppError("NOT_FOUND", "Category not found.");
    await writeAuditLog({
      restaurantId: params.restaurantId,
      actorId: params.actorId,
      role: "owner",
      action: "MENU_CATEGORY_UPDATED",
      targetId: updated.id,
      after: params.updates,
      requestId: params.requestId,
    });
    return updated;
  } catch (err: unknown) {
    if (err instanceof AppError) throw err;
    if ((err as { code?: number }).code === 11000) {
      throw new AppError("CONFLICT", "A category with this name already exists.");
    }
    throw err;
  }
}

export async function addMenuItem(params: {
  restaurantId: string;
  actorId: string;
  requestId: string;
  input: {
    categoryId: string;
    name: string;
    description: string;
    pricePaise: number;
    diet: DietType;
    featured: boolean;
    available: boolean;
    image: { publicId: string; width: number; height: number; bytes: number; alt: string } | null;
    sort: number;
  };
}): Promise<MenuItemRecord> {
  const category = await findCategoryById(params.restaurantId, params.input.categoryId);
  if (!category || category.archived) {
    throw new AppError("NOT_FOUND", "Category not found.");
  }
  assertImageOwnedByTenant(params.restaurantId, params.input.image);

  const created = await createMenuItemDoc(params.restaurantId, params.input);
  await writeAuditLog({
    restaurantId: params.restaurantId,
    actorId: params.actorId,
    role: "owner",
    action: "MENU_ITEM_CREATED",
    targetId: created.id,
    after: { name: created.name, pricePaise: created.pricePaise, diet: created.diet },
    requestId: params.requestId,
  });
  return created;
}

export async function editMenuItem(params: {
  restaurantId: string;
  itemId: string;
  actorId: string;
  requestId: string;
  updates: Partial<{
    categoryId: string;
    name: string;
    description: string;
    pricePaise: number;
    diet: DietType;
    featured: boolean;
    available: boolean;
    archived: boolean;
    image: { publicId: string; width: number; height: number; bytes: number; alt: string } | null;
    sort: number;
  }>;
}): Promise<MenuItemRecord> {
  if (params.updates.categoryId) {
    const category = await findCategoryById(params.restaurantId, params.updates.categoryId);
    if (!category || category.archived) {
      throw new AppError("NOT_FOUND", "Category not found.");
    }
  }
  assertImageOwnedByTenant(params.restaurantId, params.updates.image);

  const before = await findMenuItemById(params.restaurantId, params.itemId);
  if (!before) throw new AppError("NOT_FOUND", "Menu item not found.");

  const updated = await updateMenuItem(params.restaurantId, params.itemId, params.updates);
  if (!updated) throw new AppError("NOT_FOUND", "Menu item not found.");

  await writeAuditLog({
    restaurantId: params.restaurantId,
    actorId: params.actorId,
    role: "owner",
    action: params.updates.archived ? "MENU_ITEM_ARCHIVED" : "MENU_ITEM_UPDATED",
    targetId: updated.id,
    before: { pricePaise: before.pricePaise, available: before.available, archived: before.archived },
    after: params.updates,
    requestId: params.requestId,
  });
  return updated;
}

export async function processBulkMenu(params: {
  restaurantId: string;
  actorId: string;
  requestId: string;
  rows: readonly RawBulkRow[];
  dryRun: boolean;
  idempotencyKey?: string;
}): Promise<{ preview: BulkMenuPreview; createdCount?: number; createdCategories?: number }> {
  const [categories, activeItems] = await Promise.all([
    listCategories(params.restaurantId, { includeArchived: true }),
    listActiveItemsForTenant(params.restaurantId),
  ]);

  const catNameById = new Map<string, string>();
  for (const c of categories) catNameById.set(c.id, c.name);

  const activeItemKeys = activeItems.map(
    (item) => `${(catNameById.get(item.categoryId) ?? "").toLowerCase()}::${item.name.toLowerCase()}`,
  );

  const preview = analyzeBulkRows(params.rows, {
    categoryNames: categories.filter((c) => !c.archived).map((c) => c.name),
    activeItemKeys,
  });

  if (params.dryRun) {
    return { preview };
  }

  if (!preview.canCommit) {
    throw new AppError("VALIDATION", "Fix all errors and assign diet on flagged rows before saving.");
  }
  if (!params.idempotencyKey) {
    throw new AppError("VALIDATION", "Valid Idempotency-Key header is required.");
  }

  const route = "POST /api/v1/menu/items/bulk";
  const result = await withTransaction(async (session) => {
    const idem = await lookupIdempotency<{ createdCount: number; createdCategories: number }>(
      params.restaurantId,
      route,
      params.idempotencyKey!,
      { rows: params.rows },
      session,
    );
    if (idem.hit) {
      return { ...idem.response, replayed: true };
    }

    const txnCategories = await listCategories(params.restaurantId, { includeArchived: true, session });
    const catIdByLowerName = new Map<string, string>();
    let maxSort = txnCategories.length > 0 ? Math.max(...txnCategories.map((c) => c.sort)) : -10;
    for (const c of txnCategories) {
      catIdByLowerName.set(c.name.trim().toLowerCase(), c.id);
    }

    let createdCategories = 0;
    let createdCount = 0;

    for (const row of preview.rows) {
      const catKey = row.category.trim().toLowerCase();
      let categoryId = catIdByLowerName.get(catKey);
      if (!categoryId) {
        maxSort += 10;
        const createdCat = await createCategory(
          params.restaurantId,
          { name: row.category.trim(), sort: maxSort },
          session,
        );
        categoryId = createdCat.id;
        catIdByLowerName.set(catKey, categoryId);
        createdCategories++;
      } else {
        const matchedCat = txnCategories.find((c) => c.id === categoryId);
        if (matchedCat?.archived) {
          throw new AppError(
            "CONFLICT",
            `Category "${row.category}" is archived. Unarchive it or use a new name.`,
          );
        }
      }

      await createMenuItemDoc(
        params.restaurantId,
        {
          categoryId,
          name: row.item,
          description: row.description,
          pricePaise: row.pricePaise!,
          diet: row.diet!,
          featured: false,
          available: true,
          image: null,
          sort: createdCount * 10,
        },
        session,
      );
      createdCount++;
    }

    const response = { createdCount, createdCategories };
    await saveIdempotency(
      {
        restaurantId: params.restaurantId,
        route,
        key: params.idempotencyKey!,
        requestHash: idem.requestHash,
        response,
        status: 201,
      },
      session,
    );

    await writeAuditLog(
      {
        restaurantId: params.restaurantId,
        actorId: params.actorId,
        role: "owner",
        action: "MENU_BULK_IMPORTED",
        after: response,
        requestId: params.requestId,
      },
      session,
    );

    return { ...response, replayed: false };
  });

  return {
    preview,
    createdCount: result.createdCount,
    createdCategories: result.createdCategories,
  };
}

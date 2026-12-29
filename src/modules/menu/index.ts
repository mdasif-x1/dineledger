// Menu module public boundary (TRD §3).
export {
  addMenuCategory,
  addMenuItem,
  editMenuCategory,
  editMenuItem,
  findMenuItemById,
  findMenuItemsByIds,
  getPublicMenu,
  listActiveItemsWithCreatedAt,
  listCategories,
  listMenuItemsPaginated,
  processBulkMenu,
  syncMenuIndexes,
  type BulkMenuPreview,
  type CategoryRecord,
  type MenuItemRecord,
} from "./service";
export {
  analyzeBulkRows,
  normalizeDietToken,
  parseBulkMenuText,
  type AnalyzedBulkRow,
  type RawBulkRow,
} from "./bulkParser";
export {
  bulkMenuRequestSchema,
  createCategorySchema,
  createMenuItemSchema,
  dietSchema,
  listItemsQuerySchema,
  patchCategorySchema,
  patchMenuItemSchema,
  type DietType,
} from "./schema";

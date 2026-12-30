// Ordering module public boundary (Stage 2, TRD §3 & §9).
export {
  cancelOwnQrOrder,
  createQrOrder,
  createRestaurantTable,
  ensureOrderingBillPaidHookRegistered,
  getActiveTableSessionFromSecret,
  getRestaurantTables,
  listMySessionOrders,
  listStaffOrdersQueue,
  startTableSessionFromQr,
  syncOrderingIndexes,
  TABLE_SESSION_COOKIE,
  updateOrderByStaff,
  updateRestaurantTable,
  type ActiveTableSessionView,
  type OrderLineRecord,
  type OrderRecord,
  type TableRecord,
} from "./service";
export {
  createOrderSchema,
  createTableSchema,
  listOrdersQuerySchema,
  orderLineInputSchema,
  patchOrderSchema,
  patchTableSchema,
} from "./schema";

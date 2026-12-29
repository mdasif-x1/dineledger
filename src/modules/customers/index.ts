// Customers module public boundary (TRD §3).
export {
  applyCustomerVoidRecompute,
  countCustomersStats,
  createCustomerLogin,
  findCustomerByAuthUserId,
  findCustomerById,
  listCustomersPaginated,
  lookupCustomerForCounter,
  provisionCustomerLoginPostCommit,
  recordCustomerPaidBill,
  resetCustomerPin,
  rotateCustomerRedeemCode,
  syncCustomerIndexes,
  unlockCustomerAccount,
  upsertCustomer,
  type CustomerRecord,
} from "./service";
export {
  customerChangePinSchema,
  customerLoginSchema,
  lookupCustomerSchema,
  staffChangePasswordSchema,
  staffLoginSchema,
} from "./schema";

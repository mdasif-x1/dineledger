// Billing module public boundary (TRD §3).
export {
  aggregatePaidBillsTotal,
  attachCustomerToPaidBill,
  createBill,
  editBill,
  listAllPaidBillsForCustomer,
  listBillsPaginated,
  listPaidBillsByBusinessDateRange,
  listPaidBillsForCustomer,
  payBill,
  syncBillingIndexes,
  voidBill,
  type BillLineItem,
  type BillRecord,
  type PayBillResult,
} from "./service";
export {
  attachCustomerSchema,
  billLineInputSchema,
  createBillSchema,
  listBillsQuerySchema,
  patchBillSchema,
  payBillSchema,
  voidBillSchema,
} from "./schema";

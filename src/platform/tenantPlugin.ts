import mongoose, { type Aggregate, type Query, type Schema } from "mongoose";

/**
 * Second line of defense for multi-tenant isolation (TRD §4).
 * Explicit `restaurantId` in every repo.ts query remains the primary boundary.
 *
 * Rejects any query or aggregation that omits a concrete `restaurantId` or tries
 * to bypass it with query operator objects (e.g. `{ $ne: ... }`, `{ $exists: true }`).
 */
export function isValidTenantIdValue(value: unknown): boolean {
  if (value instanceof mongoose.Types.ObjectId) return true;
  if (typeof value === "string" && mongoose.Types.ObjectId.isValid(value) && value.length === 24) {
    return true;
  }
  return false;
}

function assertFilterHasTenantId(filter: Record<string, unknown> | undefined, op: string): void {
  if (!filter || !Object.prototype.hasOwnProperty.call(filter, "restaurantId")) {
    throw new Error(`Tenant isolation violation: "${op}" query is missing restaurantId`);
  }
  const value = filter.restaurantId;
  if (!isValidTenantIdValue(value)) {
    throw new Error(
      `Tenant isolation violation: "${op}" restaurantId must be a concrete ObjectId, not an operator or empty value`,
    );
  }
}

const GUARDED_QUERY_OPS = [
  "find",
  "findOne",
  "countDocuments",
  "findOneAndUpdate",
  "findOneAndDelete",
  "findOneAndReplace",
  "updateOne",
  "updateMany",
  "replaceOne",
  "deleteOne",
  "deleteMany",
] as const;

export function tenantPlugin(schema: Schema): void {
  if (!schema.path("restaurantId")) {
    throw new Error("tenantPlugin requires the schema to declare a required restaurantId field");
  }

  for (const op of GUARDED_QUERY_OPS) {
    schema.pre(op, function (this: Query<unknown, unknown>) {
      assertFilterHasTenantId(this.getFilter() as Record<string, unknown>, op);
    });
  }

  schema.pre("estimatedDocumentCount", function () {
    throw new Error(
      "Tenant isolation violation: estimatedDocumentCount cannot be scoped to restaurantId; use countDocuments",
    );
  });

  schema.pre("aggregate", function (this: Aggregate<unknown[]>) {
    const pipeline = this.pipeline();
    const first = pipeline[0] as Record<string, unknown> | undefined;
    const match = first && "$match" in first ? (first.$match as Record<string, unknown> | undefined) : undefined;
    assertFilterHasTenantId(match, "aggregate($match)");
  });
}

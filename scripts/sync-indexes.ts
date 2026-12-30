import { syncBillingIndexes } from "@/modules/billing";
import { syncCustomerIndexes } from "@/modules/customers";
import { syncLoyaltyIndexes } from "@/modules/loyalty";
import { syncMenuIndexes } from "@/modules/menu";
import { syncOrderingIndexes } from "@/modules/ordering";
import { syncRestaurantIndexes } from "@/modules/restaurant";
import { syncAuditIndexes } from "@/platform/audit";
import { ensureAuthCollections } from "@/platform/auth";
import { syncAuthStateIndexes } from "@/platform/authState";
import { disconnectDb } from "@/platform/db";
import { syncIdempotencyIndexes } from "@/platform/idempotency";
import { logger } from "@/platform/logger";
import { syncPlatformIndexes } from "@/platform/payments";

async function main() {
  // Pre-creates user/account/session/verification/twoFactor before Better Auth transactions run.
  await ensureAuthCollections();
  await Promise.all([
    syncRestaurantIndexes(),
    syncAuditIndexes(),
    syncIdempotencyIndexes(),
    syncAuthStateIndexes(),
    syncCustomerIndexes(),
    syncMenuIndexes(),
    syncBillingIndexes(),
    syncLoyaltyIndexes(),
    syncOrderingIndexes(),
    syncPlatformIndexes(),
  ]);
  logger.info("sync-indexes complete");
}

main()
  .catch((err: unknown) => {
    logger.error({ err: err instanceof Error ? err.message : "unknown" }, "sync-indexes failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDb();
  });

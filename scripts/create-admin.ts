import { provisionPlatformAdmin } from "@/platform/admin";
import { ensureAuthCollections } from "@/platform/auth";
import { syncAuthStateIndexes } from "@/platform/authState";
import { disconnectDb } from "@/platform/db";
import { syncPlatformIndexes } from "@/platform/payments";

// One-time CLI to bootstrap a platform admin account locally.
// Prints the generated password and TOTP secret ONCE to stdout; never logged or stored plaintext.
async function main() {
  const name = process.argv[2] ?? "Platform Admin";
  const phone = process.argv[3];
  if (!phone) {
    console.error("Usage: npm run db:create-admin -- \"Admin Name\" 9876543210");
    process.exitCode = 1;
    return;
  }

  await ensureAuthCollections();
  await Promise.all([syncAuthStateIndexes(), syncPlatformIndexes()]);
  const created = await provisionPlatformAdmin({ name, phone });

  console.log("Platform admin created (save these secrets now — shown once):");
  console.log(`  userId:   ${created.authUserId}`);
  console.log(`  password: ${created.temporaryPassword}`);
  console.log(`  totp:     ${created.totpSecret}`);
  console.log(`  uri:      ${created.otpAuthUri}`);
}

main()
  .catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : "create-admin failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDb();
  });

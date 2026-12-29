import mongoose from "mongoose";
import { getEnv } from "./env";

// Note: global `sanitizeFilter` is intentionally NOT enabled because Mongoose 9's
// global sanitizeFilter breaks internal $gt/$lt/$in queries (reconciled from Mezora
// handoff). Operator injection is blocked by strict Zod schemas, explicit field
// mapping, and tenantPlugin rejecting non-ObjectId restaurantId values.
mongoose.set("strictQuery", true);

declare global {
  var __dineledgerMongoosePromise: Promise<typeof mongoose> | undefined;
}

/**
 * Single shared Mongoose pool (TRD §11 & mongodb-connection guidance):
 * - maxPoolSize: 10 keeps total Atlas Free / Render connections well within limits
 * - serverSelectionTimeoutMS / socketTimeoutMS fail fast rather than hanging workers
 */
export async function connectDb(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  if (!globalThis.__dineledgerMongoosePromise) {
    const uri = getEnv().MONGODB_URI;
    globalThis.__dineledgerMongoosePromise = mongoose
      .connect(uri, {
        maxPoolSize: 10,
        minPoolSize: 0,
        maxIdleTimeMS: 60_000,
        serverSelectionTimeoutMS: 5_000,
        connectTimeoutMS: 5_000,
        socketTimeoutMS: 30_000,
      })
      .catch((err: unknown) => {
        globalThis.__dineledgerMongoosePromise = undefined;
        throw err;
      });
  }

  return globalThis.__dineledgerMongoosePromise;
}

export async function disconnectDb(): Promise<void> {
  globalThis.__dineledgerMongoosePromise = undefined;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export async function pingDb(): Promise<boolean> {
  const instance = await connectDb();
  const db = instance.connection.db;
  if (!db) return false;
  await db.command({ ping: 1 }, { timeoutMS: 3_000 });
  return true;
}

/**
 * Runs a callback inside one MongoDB transaction (TRD §8).
 * Callbacks may be retried on transient errors, so perform NO external calls,
 * messages, or log writes inside `fn`.
 */
export async function withTransaction<T>(
  fn: (session: mongoose.ClientSession) => Promise<T>,
): Promise<T> {
  const instance = await connectDb();
  const session = await instance.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

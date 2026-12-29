export interface TestMongoHandle {
  uri: string;
  stop: () => Promise<void>;
}

// Prefer a running local Docker replica set when TEST_MONGODB_URI is provided
// (fast, offline-friendly, matches TRD local environment); fall back to
// mongodb-memory-server via dynamic import for CI environments without Docker.
export async function startTestMongo(dbName: string): Promise<TestMongoHandle> {
  const externalUri = process.env.TEST_MONGODB_URI;
  if (externalUri) {
    const parsed = new URL(externalUri);
    parsed.pathname = `/${dbName}`;
    return {
      uri: parsed.toString(),
      stop: async () => {
        // External replica set is managed outside the test file.
      },
    };
  }

  const { MongoMemoryReplSet } = await import("mongodb-memory-server");
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  return {
    uri: replSet.getUri(dbName),
    stop: async () => {
      await replSet.stop();
    },
  };
}

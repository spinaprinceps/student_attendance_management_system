import { MongoMemoryReplSet } from "mongodb-memory-server";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

// This launcher runs a real mongod process with a persistent WiredTiger data directory.
const dbPath = resolve(".data/mongodb");
await mkdir(dbPath, { recursive: true });
const replica = await MongoMemoryReplSet.create({
  binary: { version: "7.0.24" },
  instanceOpts: [{ port: 27017, dbPath }],
  replSet: {
    count: 1,
    name: "rs0",
    storageEngine: "wiredTiger",
    ip: "127.0.0.1",
  },
});
console.log(`MongoDB ready at ${replica.getUri("attendance_management")}`);
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await replica.stop({ doCleanup: false });
    process.exit(0);
  });
}

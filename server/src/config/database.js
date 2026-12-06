import mongoose from "mongoose";
import { env } from "./env.js";

export async function connectDatabase(uri = env.mongoUri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName) {
    await mongoose.disconnect();
    throw new Error(
      "MongoDB must run as a replica set. Run npm run db or use Docker Compose.",
    );
  }
  return mongoose.connection;
}

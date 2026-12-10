import mongoose from "mongoose";
import { connectDatabase } from "../src/config/database.js";
import { initializeModels } from "../src/models/index.js";
import {
  createAccount,
  migrateAccounts,
} from "../src/services/accountService.js";

const email = process.argv[2];
if (!email) throw new Error("Usage: npm run admin:setup -- <admin-email>");
try {
  await connectDatabase();
  await initializeModels();
  await migrateAccounts();
  const account = await createAccount({ email, role: "admin" });
  console.log("Admin email: " + account.email);
  console.log("Save this initial password: " + account.password);
} finally {
  await mongoose.disconnect();
}

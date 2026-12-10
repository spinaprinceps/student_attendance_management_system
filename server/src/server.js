import { app } from "./app.js";
import { connectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { initializeModels } from "./models/index.js";
import { migrateAccounts } from "./services/accountService.js";

await connectDatabase();
await initializeModels();
await migrateAccounts();
app.listen(env.port, env.host, () =>
  console.log(`Attendance API listening on http://${env.host}:${env.port}`),
);

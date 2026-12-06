import { app } from "./app.js";
import { connectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { teacherAuthConfig } from "./config/teacherAuth.js";
import { initializeModels } from "./models/index.js";

teacherAuthConfig();
await connectDatabase();
await initializeModels();
app.listen(env.port, env.host, () =>
  console.log(`Attendance API listening on http://${env.host}:${env.port}`),
);

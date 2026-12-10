import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { studentRoutes } from "./routes/studentRoutes.js";
import { classRoutes } from "./routes/classRoutes.js";
import { sessionRoutes } from "./routes/sessionRoutes.js";
import { calendarRoutes } from "./routes/calendarRoutes.js";
import { insightRoutes } from "./routes/insightRoutes.js";
import { authRoutes } from "./routes/authRoutes.js";
import { adminRoutes } from "./routes/adminRoutes.js";
import { studentPortalRoutes } from "./routes/studentPortalRoutes.js";
import {
  authenticate,
  checkRequestOrigin,
  requireRole,
} from "./middleware/auth.js";

export const app = express();
app.use(helmet());
app.use(
  cors({
    origin: env.origins,
    credentials: true,
    exposedHeaders: ["Content-Disposition"],
  }),
);
app.use(express.json({ limit: "2mb" }));
// Only the path is logged. Query strings and request bodies may contain student data.
morgan.token("safe-path", (req) => req.path);
app.use(
  morgan(":method :safe-path :status :response-time ms", {
    skip: () => process.env.NODE_ENV === "test",
  }),
);
app.get("/api/v1/health", (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({
    success: connected,
    message: connected ? "Ready" : "Database unavailable",
    data: {
      database: connected ? "connected" : "disconnected",
      timezone: env.timezone,
    },
  });
});
app.use("/api/v1", checkRequestOrigin);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1", authenticate, (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use("/api/v1", adminRoutes);
app.use("/api/v1", studentPortalRoutes);
app.use("/api/v1", requireRole("admin", "teacher"));
app.use("/api/v1", studentRoutes);
app.use("/api/v1", classRoutes);
app.use("/api/v1", sessionRoutes);
app.use("/api/v1", calendarRoutes);
app.use("/api/v1", insightRoutes);
app.use((_req, res) =>
  res
    .status(404)
    .json({ success: false, message: "Endpoint not found", errors: [] }),
);
app.use(errorHandler);

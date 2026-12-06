import { Router } from "express";
import { Session } from "../models/index.js";
import { requireRecord } from "../services/studentService.js";
import {
  listSessions,
  changeSession,
  cancelSession,
  regenerateSchedule,
} from "../services/sessionService.js";
import { respond } from "../controllers/studentController.js";

export const sessionRoutes = Router();
sessionRoutes.get("/sessions", async (req, res) =>
  respond(res, await listSessions(req.query)),
);
sessionRoutes.get("/sessions/:sessionId", async (req, res) =>
  respond(res, await requireRecord(Session, req.params.sessionId)),
);
sessionRoutes.post("/sessions", async (req, res) =>
  respond(res, await changeSession(req.body), "Session added", 201),
);
sessionRoutes.patch("/sessions/:sessionId", async (req, res) =>
  respond(res, await changeSession(req.body, req.params.sessionId)),
);
sessionRoutes.patch("/sessions/:sessionId/reschedule", async (req, res) =>
  respond(res, await changeSession(req.body, req.params.sessionId)),
);
sessionRoutes.patch("/sessions/:sessionId/cancel", async (req, res) =>
  respond(res, await cancelSession(req.params.sessionId, req.body)),
);
sessionRoutes.post(
  "/classes/:classId/schedules/regeneration-preview",
  async (req, res) =>
    respond(res, await regenerateSchedule(req.params.classId, req.body)),
);
sessionRoutes.post("/classes/:classId/schedules/regenerate", async (req, res) =>
  respond(res, await regenerateSchedule(req.params.classId, req.body, true)),
);

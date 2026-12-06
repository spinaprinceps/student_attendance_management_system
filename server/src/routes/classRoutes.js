import { Router } from "express";
import * as controller from "../controllers/classController.js";

export const classRoutes = Router();
classRoutes.get("/classes", controller.list);
classRoutes.post("/classes", controller.create);
classRoutes.get("/classes/:classId", controller.read);
classRoutes.patch("/classes/:classId", controller.update);
classRoutes.patch("/classes/:classId/archive", controller.archive);
classRoutes.patch("/classes/:classId/restore", controller.restore);
classRoutes.get("/classes/:classId/students", controller.students);
classRoutes.get("/classes/:classId/sessions", controller.sessions);
classRoutes.get("/classes/:classId/register", controller.register);
classRoutes.get("/classes/:classId/attendance/summary", controller.register);
classRoutes.get("/classes/:classId/attendance/shortage", controller.shortage);
classRoutes.post("/classes/:classId/enrollments", controller.enroll);
classRoutes.post(
  "/classes/:classId/enrollments/sync-roster",
  controller.syncRoster,
);
classRoutes.patch(
  "/classes/:classId/enrollments/:enrollmentId",
  controller.enroll,
);
classRoutes.post("/schedules/preview", controller.preview);
classRoutes.get("/sessions/:sessionId/attendance", controller.readAttendance);
classRoutes.put("/sessions/:sessionId/attendance", controller.writeAttendance);

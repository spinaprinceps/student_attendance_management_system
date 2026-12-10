import { Router } from "express";
import { z } from "zod";
import { respond } from "../controllers/studentController.js";
import { requireRecord } from "../services/studentService.js";
import {
  calendar,
  holidaysBetween,
  holidayPreview,
  saveHoliday,
} from "../services/calendarService.js";
import { classScope, scopedClassIds } from "../middleware/workspaceAccess.js";
import { Holiday } from "../models/index.js";
import { objectId } from "../validators/schemas.js";
import { ApiError } from "../utils/ApiError.js";

export const calendarRoutes = Router();
calendarRoutes.get("/calendar", async (req, res) =>
  respond(
    res,
    await calendar(
      req.query,
      classScope(req.account),
      await scopedClassIds(req.account),
    ),
  ),
);
calendarRoutes.get("/holidays", async (req, res) =>
  respond(
    res,
    await holidaysBetween(req.query, await scopedClassIds(req.account)),
  ),
);

async function checkCalendarWrite(req, _res, next) {
  if (req.account.role === "teacher") {
    const allowed = new Set((await scopedClassIds(req.account)).map(String));
    const canEdit = (event) =>
      event.scope === "classes" &&
      event.classIds.every((id) => allowed.has(String(id)));
    if (req.params.holidayId) {
      const event = await requireRecord(Holiday, req.params.holidayId);
      if (!canEdit(event))
        throw new ApiError(403, "You cannot edit this calendar event");
    }
    if (req.method !== "DELETE") {
      const proposed = z
        .object({
          scope: z.enum(["classes", "institution"]).default("institution"),
          classIds: z.array(objectId).default([]),
        })
        .parse(req.body);
      if (!canEdit(proposed))
        throw new ApiError(
          403,
          "Teachers can manage events for their assigned classes",
        );
    }
  }
  next();
}

calendarRoutes.post(
  "/holidays/impact-preview",
  checkCalendarWrite,
  async (req, res) => respond(res, await holidayPreview(req.body)),
);
calendarRoutes.post("/holidays", checkCalendarWrite, async (req, res) =>
  respond(res, await saveHoliday(req.body), "Holiday saved", 201),
);
calendarRoutes.patch(
  "/holidays/:holidayId",
  checkCalendarWrite,
  async (req, res) =>
    respond(res, await saveHoliday(req.body, req.params.holidayId)),
);
calendarRoutes.delete(
  "/holidays/:holidayId",
  checkCalendarWrite,
  async (req, res) => {
    const holiday = await requireRecord(Holiday, req.params.holidayId);
    await holiday.deleteOne();
    respond(res, null, "Holiday removed");
  },
);

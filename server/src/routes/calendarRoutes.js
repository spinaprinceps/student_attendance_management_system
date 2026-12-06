import { Router } from "express";
import { respond } from "../controllers/studentController.js";
import { requireRecord } from "../services/studentService.js";
import {
  calendar,
  holidaysBetween,
  holidayPreview,
  saveHoliday,
} from "../services/calendarService.js";
import { Holiday } from "../models/index.js";

export const calendarRoutes = Router();
calendarRoutes.get("/calendar", async (req, res) =>
  respond(res, await calendar(req.query)),
);
calendarRoutes.get("/holidays", async (req, res) =>
  respond(res, await holidaysBetween(req.query)),
);
calendarRoutes.post("/holidays/impact-preview", async (req, res) =>
  respond(res, await holidayPreview(req.body)),
);
calendarRoutes.post("/holidays", async (req, res) =>
  respond(res, await saveHoliday(req.body), "Holiday saved", 201),
);
calendarRoutes.patch("/holidays/:holidayId", async (req, res) =>
  respond(res, await saveHoliday(req.body, req.params.holidayId)),
);
calendarRoutes.delete("/holidays/:holidayId", async (req, res) => {
  const holiday = await requireRecord(Holiday, req.params.holidayId);
  await holiday.deleteOne();
  respond(res, null, "Holiday removed");
});

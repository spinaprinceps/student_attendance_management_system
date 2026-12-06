import { Router } from "express";
import { Class, Student } from "../models/index.js";
import { analytics } from "../services/analyticsService.js";
import { generateReport } from "../services/reportService.js";
import { requireRecord } from "../services/studentService.js";
import { holidaysBetween } from "../services/calendarService.js";
import { listSessions } from "../services/sessionService.js";
import { findConflicts } from "../services/scheduleService.js";
import { dayjs, localDate } from "../utils/dateUtils.js";
import { respond } from "../controllers/studentController.js";

export const insightRoutes = Router();
const overview = async (req, res) => respond(res, await analytics(req.query));
const student = async (req, res) => {
  await requireRecord(Student, req.params.studentId);
  respond(
    res,
    await analytics({ ...req.query, studentId: req.params.studentId }),
  );
};
insightRoutes.get("/analytics/overview", overview);
insightRoutes.get("/analytics/classes/:classId", async (req, res) => {
  await requireRecord(Class, req.params.classId);
  respond(res, await analytics({ ...req.query, classId: req.params.classId }));
});
insightRoutes.get("/analytics/students/:studentId", student);
insightRoutes.get("/students/:studentId/attendance", student);
insightRoutes.get("/analytics/trends", async (req, res) => {
  const { daily, monthly } = await analytics(req.query);
  respond(res, { daily, monthly });
});
insightRoutes.get("/analytics/shortages", async (req, res) =>
  respond(
    res,
    (await analytics(req.query)).students.filter(
      (item) => item.compliant === false,
    ),
  ),
);
insightRoutes.get("/dashboard/today", async (_req, res) =>
  respond(res, await listSessions({ date: localDate() })),
);
insightRoutes.get("/dashboard/pending", async (_req, res) => {
  const items = await listSessions({ status: "scheduled", to: localDate() });
  respond(
    res,
    items.filter((item) => item.displayStatus === "attendance pending"),
  );
});
insightRoutes.get("/dashboard/summary", async (_req, res) => {
  const date = localDate();
  const until = dayjs.utc(date).add(30, "day").format("YYYY-MM-DD");
  const [data, schedule, pending, holidays, upcoming] = await Promise.all([
    analytics({ active: true }),
    listSessions({ date }),
    listSessions({ status: "scheduled", to: date }),
    holidaysBetween({ from: date, to: until }),
    listSessions({ from: date, to: until, status: "scheduled" }),
  ]);
  respond(res, {
    ...data,
    schedule,
    overdue: pending.filter(
      (item) => item.displayStatus === "attendance pending",
    ),
    shortages: data.students.filter((item) => item.compliant === false),
    holidays,
    conflicts: findConflicts(upcoming),
  });
});

function exportReport(type) {
  return async (req, res) => {
    const query = { ...req.query, ...req.params };
    if (
      type === "monthly" &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month || "")
    ) {
      const month = dayjs.utc(query.month + "-01");
      query.from = month.format("YYYY-MM-DD");
      query.to = month.endOf("month").format("YYYY-MM-DD");
    }
    const report = await generateReport(type, query);
    res.attachment(report.filename).type(report.contentType).send(report.body);
  };
}
insightRoutes.get("/reports/class/:classId", exportReport("class"));
insightRoutes.get("/reports/student/:studentId", exportReport("student"));
insightRoutes.get("/reports/shortages", exportReport("shortages"));
insightRoutes.get("/reports/monthly", exportReport("monthly"));
insightRoutes.get("/reports/subjects", exportReport("subject"));
insightRoutes.get("/reports/session/:sessionId", exportReport("session"));

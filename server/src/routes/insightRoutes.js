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
import {
  classAccess,
  classScope,
  requireClass,
  scopedClassIds,
  sessionAccess,
  studentAccess,
} from "../middleware/workspaceAccess.js";

export const insightRoutes = Router();
insightRoutes.param("classId", classAccess);
insightRoutes.param("sessionId", sessionAccess);
insightRoutes.param("studentId", studentAccess);
const overview = async (req, res) =>
  respond(res, await analytics(req.query, classScope(req.account)));
const student = async (req, res) => {
  await requireRecord(Student, req.params.studentId);
  respond(
    res,
    await analytics(
      { ...req.query, studentId: req.params.studentId },
      classScope(req.account),
    ),
  );
};
insightRoutes.get("/analytics/overview", overview);
insightRoutes.get("/analytics/classes/:classId", async (req, res) => {
  await requireRecord(Class, req.params.classId);
  respond(
    res,
    await analytics(
      { ...req.query, classId: req.params.classId },
      classScope(req.account),
    ),
  );
});
insightRoutes.get("/analytics/students/:studentId", student);
insightRoutes.get("/students/:studentId/attendance", student);
insightRoutes.get("/analytics/trends", async (req, res) => {
  const { daily, monthly } = await analytics(
    req.query,
    classScope(req.account),
  );
  respond(res, { daily, monthly });
});
insightRoutes.get("/analytics/shortages", async (req, res) =>
  respond(
    res,
    (await analytics(req.query, classScope(req.account))).students.filter(
      (item) => item.compliant === false,
    ),
  ),
);
insightRoutes.get("/dashboard/today", async (req, res) =>
  respond(
    res,
    await listSessions({ date: localDate() }, classScope(req.account)),
  ),
);
insightRoutes.get("/dashboard/pending", async (req, res) => {
  const items = await listSessions(
    { status: "scheduled", to: localDate() },
    classScope(req.account),
  );
  respond(
    res,
    items.filter((item) => item.displayStatus === "attendance pending"),
  );
});
insightRoutes.get("/dashboard/summary", async (req, res) => {
  const date = localDate();
  const until = dayjs.utc(date).add(30, "day").format("YYYY-MM-DD");
  const scope = classScope(req.account);
  const [data, schedule, pending, holidays, upcoming] = await Promise.all([
    analytics({ active: true }, scope),
    listSessions({ date }, scope),
    listSessions({ status: "scheduled", to: date }, scope),
    holidaysBetween(
      { from: date, to: until },
      await scopedClassIds(req.account),
    ),
    listSessions({ from: date, to: until, status: "scheduled" }, scope),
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
    if (query.classId) await requireClass(req.account, query.classId);
    const report = await generateReport(type, query, classScope(req.account));
    res.attachment(report.filename).type(report.contentType).send(report.body);
  };
}
insightRoutes.get("/reports/class/:classId", exportReport("class"));
insightRoutes.get("/reports/student/:studentId", exportReport("student"));
insightRoutes.get("/reports/shortages", exportReport("shortages"));
insightRoutes.get("/reports/monthly", exportReport("monthly"));
insightRoutes.get("/reports/subjects", exportReport("subject"));
insightRoutes.get("/reports/session/:sessionId", exportReport("session"));

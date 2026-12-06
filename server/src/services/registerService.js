import { z } from "zod";
import { Attendance, Class, Enrollment, Session } from "../models/index.js";
import { dateOnly } from "../validators/schemas.js";
import { requireRecord } from "./studentService.js";
import { attendanceMetrics, eligible } from "../utils/attendanceUtils.js";
import { ApiError } from "../utils/ApiError.js";

export async function classRegister(id, query = {}) {
  const { from, to } = z
    .object({ from: dateOnly.optional(), to: dateOnly.optional() })
    .parse(query);
  if (from && to && from > to) throw new ApiError(422, "Invalid date range");
  const subject = await requireRecord(Class, id);
  const [allSessions, enrollments] = await Promise.all([
    Session.find({ classId: id }).sort({ startAt: 1 }).lean(),
    Enrollment.find({ classId: id })
      .populate("studentId", "name usn rollNumber")
      .lean(),
  ]);
  const sessions = allSessions.filter(
    (item) =>
      (!from || item.scheduleDate >= from) && (!to || item.scheduleDate <= to),
  );
  const records = await Attendance.find({
    sessionId: {
      $in: sessions
        .filter((item) => item.status === "completed")
        .map((item) => item._id),
    },
  }).lean();
  const byId = new Map(
    records.map((item) => [
      item.sessionId + "/" + item.enrollmentId,
      item.status,
    ]),
  );
  const students = new Map();
  for (const enrollment of enrollments) {
    const key = String(enrollment.studentId._id);
    if (!students.has(key))
      students.set(key, { student: enrollment.studentId, periods: [] });
    students.get(key).periods.push(enrollment);
  }
  const now = new Date();
  const future = allSessions.filter(
    (item) => item.status === "scheduled" && item.startAt > now,
  );
  const rows = [...students.values()]
    .map(({ student, periods }) => {
      const marks = sessions.map((item) => {
        const enrollment = periods.find((period) =>
          eligible(period, item.scheduleDate),
        );
        if (!enrollment || item.status !== "completed") return null;
        return byId.get(item._id + "/" + enrollment._id) || null;
      });
      const present = marks.filter((mark) => mark === "present").length;
      const conducted = marks.filter(Boolean).length;
      const remaining = future.filter((item) =>
        periods.some((period) => eligible(period, item.scheduleDate)),
      ).length;
      const recent = marks.filter(Boolean).reverse();
      const firstPresent = recent.indexOf("present");
      return {
        student,
        marks,
        ...attendanceMetrics(present, conducted, remaining),
        absenceStreak: firstPresent < 0 ? recent.length : firstPresent,
      };
    })
    .sort((a, b) => a.student.usn.localeCompare(b.student.usn));
  return { subject, sessions, rows };
}

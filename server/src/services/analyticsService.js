import { z } from "zod";
import {
  Attendance,
  Class,
  Enrollment,
  Session,
  Student,
} from "../models/index.js";
import { dateOnly, objectId } from "../validators/schemas.js";
import { attendanceMetrics } from "../utils/attendanceUtils.js";
import { ApiError } from "../utils/ApiError.js";

export async function analytics(query = {}, scope = {}) {
  const {
    classId,
    studentId,
    from,
    to,
    subject,
    section,
    semester,
    academicYear,
    active,
  } = z
    .object({
      classId: objectId.optional(),
      studentId: objectId.optional(),
      from: dateOnly.optional(),
      to: dateOnly.optional(),
      subject: z.string().optional(),
      section: z.string().optional(),
      semester: z.string().optional(),
      academicYear: z.string().optional(),
      active: z.boolean().optional(),
    })
    .parse(query);
  if (from && to && from > to) throw new ApiError(422, "Invalid date range");
  const filter = {};
  if (classId) filter._id = classId;
  if (subject) filter.subjectName = subject;
  if (section) filter.section = section;
  if (semester) filter.semester = semester;
  if (academicYear) filter.academicYear = academicYear;
  if (active) filter.status = "active";
  const classes = await Class.find({ ...filter, ...scope }).lean();
  const classFilter = { classId: { $in: classes.map((item) => item._id) } };
  const sessionFilter = { ...classFilter };
  if (from || to)
    sessionFilter.scheduleDate = {
      ...(from && { $gte: from }),
      ...(to && { $lte: to }),
    };
  const [sessions, enrollments] = await Promise.all([
    Session.find(sessionFilter).sort({ startAt: 1 }).lean(),
    Enrollment.find({ ...classFilter, ...(studentId && { studentId }) })
      .populate("studentId", "name usn")
      .lean(),
  ]);
  const completed = sessions.filter((item) => item.status === "completed");
  const ids = enrollments.map((item) => item._id);
  const attendance = await Attendance.aggregate([
    {
      $match: {
        sessionId: { $in: completed.map((item) => item._id) },
        enrollmentId: { $in: ids },
      },
    },
    { $project: { sessionId: 1, enrollmentId: 1, status: 1 } },
  ]);
  const enrollmentMap = new Map(
    enrollments.map((item) => [String(item._id), item]),
  );
  const sessionMap = new Map(completed.map((item) => [String(item._id), item]));
  const byStudent = new Map();
  const byClass = new Map();
  const classStudentTotals = new Map();
  const byDay = new Map();
  const byMonth = new Map();
  const bySession = new Map();
  const studentsByClass = new Map();
  for (const enrollment of enrollments) {
    const key = String(enrollment.studentId._id);
    const subjectKey = String(enrollment.classId);
    if (!studentsByClass.has(subjectKey))
      studentsByClass.set(subjectKey, new Set());
    studentsByClass.get(subjectKey).add(key);
    if (!byStudent.has(key))
      byStudent.set(key, {
        student: enrollment.studentId,
        present: 0,
        conducted: 0,
        history: [],
      });
  }
  function count(map, key, present) {
    const totals = map.get(key) || { present: 0, conducted: 0 };
    totals.present += present;
    totals.conducted += 1;
    map.set(key, totals);
  }
  let present = 0;
  for (const record of attendance) {
    const enrollment = enrollmentMap.get(String(record.enrollmentId));
    const session = sessionMap.get(String(record.sessionId));
    const attended = Number(record.status === "present");
    present += attended;
    const person = byStudent.get(String(enrollment.studentId._id));
    person.present += attended;
    person.conducted += 1;
    person.history.push({ startAt: session.startAt, attended });
    count(byClass, String(session.classId), attended);
    count(
      classStudentTotals,
      String(session.classId) + "/" + enrollment.studentId._id,
      attended,
    );
    count(byDay, session.scheduleDate, attended);
    count(byMonth, session.scheduleDate.slice(0, 7), attended);
    count(bySession, String(session._id), attended);
  }
  const now = new Date();
  const remaining = new Map();
  const future = sessions.filter(
    (item) => item.status === "scheduled" && item.startAt > now,
  );
  const futureByClass = Map.groupBy(future, (item) => String(item.classId));
  for (const item of enrollments) {
    const key = String(item.studentId._id);
    const eligible = (futureByClass.get(String(item.classId)) || []).filter(
      (session) =>
        session.scheduleDate >= item.effectiveFrom &&
        (!item.effectiveUntil || session.scheduleDate <= item.effectiveUntil),
    ).length;
    remaining.set(key, (remaining.get(key) || 0) + eligible);
  }
  const students = [...byStudent.entries()].map(([key, item]) => {
    const history = item.history.sort((a, b) => b.startAt - a.startAt);
    const firstPresent = history.findIndex((record) => record.attended);
    return {
      student: item.student,
      ...attendanceMetrics(item.present, item.conducted, remaining.get(key)),
      absenceStreak: firstPresent < 0 ? history.length : firstPresent,
    };
  });
  const classSessions = Map.groupBy(sessions, (item) => String(item.classId));
  const classStats = classes.map((item) => {
    const key = String(item._id);
    const periods = classSessions.get(key) || [];
    const totals = byClass.get(key) || { present: 0, conducted: 0 };
    const metrics = [...(studentsByClass.get(key) || [])].flatMap((student) => {
      const marks = classStudentTotals.get(key + "/" + student);
      return marks ? [attendanceMetrics(marks.present, marks.conducted)] : [];
    });
    const shortageCount = metrics.filter((entry) => !entry.compliant).length;
    const percentages = metrics.map((entry) => entry.percentage);
    return {
      ...item,
      studentCount: studentsByClass.get(key)?.size || 0,
      planned: periods.length,
      completed: periods.filter((session) => session.status === "completed")
        .length,
      cancelled: periods.filter((session) => session.status === "cancelled")
        .length,
      ...attendanceMetrics(totals.present, totals.conducted),
      remaining: periods.filter((session) => session.status === "scheduled")
        .length,
      upcoming: (futureByClass.get(key) || []).length,
      shortageCount,
      compliantCount: metrics.length - shortageCount,
      complianceRate: metrics.length
        ? (100 * (metrics.length - shortageCount)) / metrics.length
        : null,
      averageStudentAttendance: metrics.length
        ? percentages.reduce((sum, value) => sum + value, 0) / metrics.length
        : null,
      bestAttendance: metrics.length ? Math.max(...percentages) : null,
      lowestAttendance: metrics.length ? Math.min(...percentages) : null,
    };
  });
  const trend = (values) =>
    [...values.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, totals]) => ({
        label,
        ...attendanceMetrics(totals.present, totals.conducted),
      }));
  return {
    overall: attendanceMetrics(present, attendance.length),
    students,
    classStats,
    totalSessions: completed.length,
    daily: trend(byDay),
    monthly: trend(byMonth),
    sessions: completed.map((item) => ({
      ...item,
      ...bySession.get(String(item._id)),
    })),
    uniqueStudents:
      studentId || scope.teacherIds
        ? students.length
        : await Student.countDocuments(),
  };
}

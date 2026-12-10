import { Router } from "express";
import {
  Attendance,
  Class,
  Enrollment,
  Session,
  Student,
} from "../models/index.js";
import { requireRole } from "../middleware/auth.js";
import { respond } from "../controllers/studentController.js";
import { attendanceMetrics, eligible } from "../utils/attendanceUtils.js";
import { ApiError } from "../utils/ApiError.js";

export const studentPortalRoutes = Router();
studentPortalRoutes.use("/student", requireRole("student"));
studentPortalRoutes.get("/student/overview", async (req, res) => {
  const studentId = req.account.studentId;
  const student =
    studentId && (await Student.findById(studentId).select("name usn").lean());
  if (!student)
    throw new ApiError(404, "Your account is missing its student record");

  const enrollments = await Enrollment.find({ studentId }).lean();
  const byClass = Map.groupBy(enrollments, (record) => String(record.classId));
  const classIds = [...byClass.keys()];
  const [classes, sessions] = await Promise.all([
    Class.find({ _id: { $in: classIds } })
      .select("subjectName subjectCode section semester status")
      .sort("subjectName")
      .lean(),
    Session.find({ classId: { $in: classIds } })
      .select("classId scheduleDate startAt endAt status")
      .sort("startAt")
      .lean(),
  ]);
  const records = await Attendance.find({
    enrollmentId: { $in: enrollments.map((item) => item._id) },
    sessionId: {
      $in: sessions
        .filter((item) => item.status === "completed")
        .map((item) => item._id),
    },
  })
    .select("sessionId enrollmentId status")
    .lean();
  const marks = new Map(
    records.map((item) => [
      item.sessionId + "/" + item.enrollmentId,
      item.status,
    ]),
  );
  const sessionsByClass = Map.groupBy(sessions, (item) => String(item.classId));
  const now = new Date();
  const timetable = [];
  const subjects = classes.map((subject) => {
    const id = String(subject._id);
    const periods = byClass.get(id);
    const history = [];
    let present = 0;
    let conducted = 0;
    let remaining = 0;
    for (const session of sessionsByClass.get(id) || []) {
      const enrollment = periods.find((period) =>
        eligible(period, session.scheduleDate),
      );
      if (!enrollment) continue;
      if (
        session.status === "scheduled" &&
        session.startAt > now &&
        subject.status === "active"
      ) {
        remaining++;
        timetable.push(session);
      }
      if (session.status !== "completed") continue;
      const mark = marks.get(session._id + "/" + enrollment._id) || null;
      history.push({ ...session, mark });
      if (mark) conducted++;
      if (mark === "present") present++;
    }
    return {
      ...subject,
      ...attendanceMetrics(present, conducted, remaining),
      history: history.reverse(),
    };
  });
  respond(res, {
    student,
    subjects,
    timetable: timetable.sort((left, right) => left.startAt - right.startAt),
  });
});

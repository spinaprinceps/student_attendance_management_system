import mongoose from "mongoose";
import { z } from "zod";
import {
  Attendance,
  Enrollment,
  Roster,
  Session,
  Student,
} from "../models/index.js";
import { objectId, studentSchema } from "../validators/schemas.js";
import { ApiError } from "../utils/ApiError.js";
import { attendanceMetrics } from "../utils/attendanceUtils.js";

export async function requireRecord(model, id, session = null) {
  objectId.parse(String(id));
  const record = await model.findById(id).session(session);
  if (!record) throw new ApiError(404, "Record not found");
  return record;
}

async function attendanceByStudent(studentIds, classIds) {
  if (studentIds?.length === 0) return new Map();
  const [enrollments, completedIds] = await Promise.all([
    Enrollment.find({
      ...(studentIds && { studentId: { $in: studentIds } }),
      ...(classIds && { classId: { $in: classIds } }),
    })
      .select("studentId")
      .lean(),
    Session.distinct("_id", {
      status: "completed",
      ...(classIds && { classId: { $in: classIds } }),
    }),
  ]);
  if (!enrollments.length || !completedIds.length) return new Map();

  const enrollmentStudents = new Map(
    enrollments.map((item) => [String(item._id), item.studentId]),
  );
  const counts = await Attendance.aggregate([
    {
      $match: {
        sessionId: { $in: completedIds },
        enrollmentId: { $in: enrollments.map((item) => item._id) },
      },
    },
    {
      $group: {
        _id: "$enrollmentId",
        present: { $sum: { $cond: [{ $eq: ["$status", "present"] }, 1, 0] } },
        conducted: { $sum: 1 },
      },
    },
  ]);
  const totals = new Map();
  for (const { _id, present, conducted } of counts) {
    const studentId = enrollmentStudents.get(String(_id));
    const key = String(studentId);
    const total = totals.get(key) || { studentId, present: 0, conducted: 0 };
    total.present += present;
    total.conducted += conducted;
    totals.set(key, total);
  }
  return new Map(
    [...totals].map(([key, { studentId, present, conducted }]) => {
      const { percentage, compliant } = attendanceMetrics(present, conducted);
      return [key, { studentId, percentage, compliant }];
    }),
  );
}

export async function listStudents(query = {}, scope = {}, classIds) {
  const search = z
    .string()
    .max(200)
    .parse(query.search || "");
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 30));
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const searchFilter = search
    ? {
        $or: ["usn", "name", "rollNumber"].map((field) => ({
          [field]: new RegExp(escaped, "i"),
        })),
      }
    : {};
  const sort = ["usn", "name", "rollNumber"].includes(query.sort)
    ? query.sort
    : "usn";
  const belowThreshold = query.attendance === "below85";
  const filter = { $and: [scope, searchFilter] };
  const attendance = belowThreshold
    ? await attendanceByStudent(undefined, classIds)
    : null;
  if (attendance) {
    filter._id = {
      $in: [...attendance.values()]
        .filter((item) => item.compliant === false)
        .map((item) => item.studentId),
    };
  }
  const [items, total] = await Promise.all([
    Student.find(filter)
      .sort({ [sort]: query.direction === "desc" ? -1 : 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Student.countDocuments(filter),
  ]);
  const summaries =
    attendance ||
    (await attendanceByStudent(
      items.map((item) => item._id),
      classIds,
    ));
  return {
    items: items.map((item) => {
      const summary = summaries.get(String(item._id));
      return {
        ...item,
        attendance: summary
          ? { percentage: summary.percentage, compliant: summary.compliant }
          : null,
      };
    }),
    total,
    page,
    limit,
  };
}

export async function saveStudent(input, id, createdBy) {
  const data = studentSchema.parse(input);
  if (!id) return Student.create({ ...data, createdBy });
  const student = await requireRecord(Student, id);
  student.set(data);
  return student.save();
}

export const rosterInput = z.object({
  name: z.string().trim().min(1).max(200),
  department: z.string().max(200).default(""),
  semester: z.string().max(30).default(""),
  section: z.string().max(30).default(""),
  academicYear: z.string().max(30).default(""),
  studentIds: z
    .array(objectId)
    .max(5000)
    .refine((ids) => new Set(ids).size === ids.length, "Duplicate students"),
});

export async function saveRoster(input, current, scope = {}, createdBy) {
  const data = rosterInput.parse(input);
  const previous = new Set((current?.studentIds || []).map(String));
  const additions = data.studentIds.filter((id) => !previous.has(id));
  return mongoose.connection.transaction(async (session) => {
    const count = await Student.countDocuments({
      _id: { $in: additions },
      ...scope,
    }).session(session);
    if (count !== additions.length)
      throw new ApiError(422, "Some students do not exist");
    if (!current)
      return (await Roster.create([{ ...data, createdBy }], { session }))[0];
    const roster = await requireRecord(Roster, current._id, session);
    roster.set(data);
    return roster.save({ session });
  });
}

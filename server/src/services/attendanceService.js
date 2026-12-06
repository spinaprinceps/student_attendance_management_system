import mongoose from "mongoose";
import { createHash } from "node:crypto";
import { z } from "zod";
import { Attendance, Enrollment, Session, Class } from "../models/index.js";
import { objectId } from "../validators/schemas.js";
import { requireRecord } from "./studentService.js";
import { eligible } from "../utils/attendanceUtils.js";
import { ApiError } from "../utils/ApiError.js";

export async function getAttendance(id) {
  const session = await requireRecord(Session, id);
  const [enrollments, records, subject] = await Promise.all([
    Enrollment.find({ classId: session.classId }).populate("studentId").lean(),
    Attendance.find({ sessionId: id }).lean(),
    Class.findById(session.classId).lean(),
  ]);
  return {
    session,
    subject,
    enrollments: enrollments.filter((item) =>
      eligible(item, session.scheduleDate),
    ),
    records,
  };
}

export async function saveAttendance(id, input) {
  const data = z
    .object({
      revision: z.number().int().min(0),
      submissionKey: z.string().min(8).max(100),
      records: z
        .array(
          z.object({
            enrollmentId: objectId,
            status: z.enum(["present", "absent"]),
          }),
        )
        .max(5000),
    })
    .parse(input);
  const sorted = [...data.records].sort((a, b) =>
    a.enrollmentId.localeCompare(b.enrollmentId),
  );
  const hash = createHash("sha256")
    .update(JSON.stringify(sorted))
    .digest("hex");
  return mongoose.connection.transaction(async (transaction) => {
    const session = await requireRecord(Session, id, transaction);
    if (
      session.submissionKey === data.submissionKey &&
      session.submissionHash === hash
    )
      return session;
    if (session.submissionKey === data.submissionKey)
      throw new ApiError(
        409,
        "This submission identifier was already used with different attendance",
      );
    if (session.revision !== data.revision)
      throw new ApiError(
        409,
        "Attendance changed in another window. Reload before editing.",
      );
    if (session.status === "cancelled")
      throw new ApiError(409, "Cancelled sessions cannot receive attendance");
    if (session.startAt > new Date())
      throw new ApiError(422, "Attendance opens when the session starts");
    await Class.updateOne(
      { _id: session.classId },
      { $inc: { enrollmentRevision: 1 } },
      { session: transaction },
    );
    const enrollments = await Enrollment.find({ classId: session.classId })
      .session(transaction)
      .lean();
    const eligibleIds = new Set(
      enrollments
        .filter((item) => eligible(item, session.scheduleDate))
        .map((item) => String(item._id)),
    );
    if (
      data.records.length !== eligibleIds.size ||
      new Set(data.records.map((item) => item.enrollmentId)).size !==
        eligibleIds.size ||
      data.records.some((item) => !eligibleIds.has(item.enrollmentId))
    )
      throw new ApiError(422, "Mark every eligible student exactly once");
    if (data.records.length)
      await Attendance.bulkWrite(
        data.records.map((item) => ({
          updateOne: {
            filter: { sessionId: id, enrollmentId: item.enrollmentId },
            update: { $set: { status: item.status } },
            upsert: true,
          },
        })),
        { session: transaction },
      );
    session.set({
      status: "completed",
      attendanceSubmittedAt: new Date(),
      revision: session.revision + 1,
      submissionKey: data.submissionKey,
      submissionHash: hash,
    });
    await session.save({ session: transaction });
    return session;
  });
}

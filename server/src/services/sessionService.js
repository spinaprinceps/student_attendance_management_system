import mongoose from "mongoose";
import { z } from "zod";
import { Class, Session, Enrollment, Holiday } from "../models/index.js";
import {
  dateOnly,
  objectId,
  time,
  scheduleSchema,
  validSessionTimes,
} from "../validators/schemas.js";
import { requireRecord } from "./studentService.js";
import {
  findConflicts,
  generateSchedule,
  holidayApplies,
} from "./scheduleService.js";
import {
  localDate,
  localInstant,
  localSessionEnd,
} from "../utils/dateUtils.js";
import { eligible } from "../utils/attendanceUtils.js";
import { ApiError } from "../utils/ApiError.js";

const timing = z
  .object({
    scheduleDate: dateOnly,
    startTime: time,
    endTime: time,
    holidayOverride: z.boolean().default(false),
    acknowledgeConflicts: z.boolean().default(false),
    sessionType: z.enum(["regular", "extra", "compensatory"]).optional(),
    revision: z.number().int().nonnegative().optional(),
  })
  .refine(validSessionTimes, "End time must follow the start time");

export async function listSessions(query = {}, scope = {}) {
  const filters = z
    .object({
      date: dateOnly.optional(),
      from: dateOnly.optional(),
      to: dateOnly.optional(),
      classId: objectId.optional(),
      includeArchived: z.enum(["true", "false"]).optional(),
      status: z.enum(["scheduled", "completed", "cancelled"]).optional(),
      semester: z.string().optional(),
      section: z.string().optional(),
      subject: z.string().optional(),
    })
    .parse(query);
  if (filters.from && filters.to && filters.from > filters.to)
    throw new ApiError(422, "Invalid date range");
  const classFilter =
    filters.includeArchived === "true" ? {} : { status: "active" };
  if (filters.classId) classFilter._id = filters.classId;
  if (filters.semester) classFilter.semester = filters.semester;
  if (filters.section) classFilter.section = filters.section;
  if (filters.subject) classFilter.subjectName = filters.subject;
  const subjects = await Class.find({ ...classFilter, ...scope }).lean();
  const classes = new Map(subjects.map((item) => [String(item._id), item]));
  const ids = subjects.map((item) => item._id);
  const dateFilter = {};
  if (filters.from) dateFilter.$gte = filters.from;
  if (filters.to) dateFilter.$lte = filters.to;
  const filter = { classId: { $in: ids } };
  if (filters.status) filter.status = filters.status;
  if (Object.keys(dateFilter).length) filter.scheduleDate = dateFilter;
  if (filters.date) filter.scheduleDate = filters.date;
  const [sessions, enrollments] = await Promise.all([
    Session.find(filter).sort({ startAt: 1 }).lean(),
    Enrollment.find({ classId: { $in: ids } }).lean(),
  ]);
  const grouped = new Map();
  for (const enrollment of enrollments) {
    const key = String(enrollment.classId);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(enrollment);
  }
  const now = new Date();
  return sessions.map((item) => ({
    ...item,
    subject: classes.get(String(item.classId)),
    studentCount: (grouped.get(String(item.classId)) || []).filter((entry) =>
      eligible(entry, item.scheduleDate),
    ).length,
    displayStatus:
      item.status !== "scheduled"
        ? item.status
        : item.startAt > now
          ? "upcoming"
          : item.endAt > now
            ? "in progress"
            : "attendance pending",
  }));
}

export async function changeSession(input, id, scope = {}) {
  const data = timing.parse(input);
  return mongoose.connection.transaction(async (transaction) => {
    const existing = id ? await requireRecord(Session, id, transaction) : null;
    if (
      existing &&
      (existing.status !== "scheduled" || existing.revision !== data.revision)
    )
      throw new ApiError(
        409,
        "Reload the scheduled session before making changes",
      );
    const classId = existing?.classId || objectId.parse(input.classId);
    const subject = await requireRecord(Class, classId, transaction);
    if (subject.status !== "active")
      throw new ApiError(409, "Restore the class before changing its schedule");
    const startAt = localInstant(data.scheduleDate, data.startTime);
    const endAt = localSessionEnd(data.scheduleDate, data.endTime);
    const candidate = {
      scheduleDate: data.scheduleDate,
      startAt,
      endAt,
      holidayOverride: data.holidayOverride,
    };
    const holidays = await Holiday.find().session(transaction).lean();
    if (
      !data.holidayOverride &&
      holidays.some((item) => holidayApplies(item, data.scheduleDate, classId))
    )
      throw new ApiError(
        409,
        "Confirm the holiday override to schedule this session",
      );
    const activeClasses = await Class.find({ status: "active", ...scope })
      .select("_id")
      .session(transaction)
      .lean();
    const filter = {
      classId: { $in: activeClasses.map((item) => item._id) },
      status: { $ne: "cancelled" },
      startAt: { $lt: endAt },
      endAt: { $gt: startAt },
    };
    if (id) filter._id = { $ne: id };
    const overlaps = await Session.find(filter).session(transaction).lean();
    if (
      overlaps.some(
        (item) =>
          String(item.classId) === String(classId) &&
          +item.startAt === +startAt,
      )
    )
      throw new ApiError(
        409,
        "This class already has a session starting at that time",
      );
    if (overlaps.length && !data.acknowledgeConflicts)
      throw new ApiError(409, "Confirm the overlap with another session");
    if (!existing)
      return (
        await Session.create(
          [{ ...candidate, classId, sessionType: data.sessionType || "extra" }],
          { session: transaction },
        )
      )[0];
    const originalSchedule = existing.originalSchedule?.scheduleDate
      ? existing.originalSchedule
      : {
          scheduleDate: existing.scheduleDate,
          startAt: existing.startAt,
          endAt: existing.endAt,
        };
    existing.set({
      ...candidate,
      originalSchedule,
      revision: existing.revision + 1,
    });
    if (data.sessionType) existing.sessionType = data.sessionType;
    return existing.save({ session: transaction });
  });
}

export async function cancelSession(id, input) {
  const { revision, reason } = z
    .object({
      revision: z.number().int().nonnegative(),
      reason: z.string().trim().min(1).max(500),
    })
    .parse(input);
  const existing = await requireRecord(Session, id);
  const updated = await Session.findOneAndUpdate(
    { _id: id, revision, status: "scheduled" },
    {
      $set: {
        status: "cancelled",
        cancelledReason: reason,
        originalSchedule: existing.originalSchedule?.scheduleDate
          ? existing.originalSchedule
          : {
              scheduleDate: existing.scheduleDate,
              startAt: existing.startAt,
              endAt: existing.endAt,
            },
      },
      $inc: { revision: 1 },
    },
    { new: true },
  );
  if (!updated)
    throw new ApiError(
      409,
      "Only an unchanged scheduled session can be cancelled",
    );
  return updated;
}

export async function regenerateSchedule(id, input, apply = false, scope = {}) {
  const config = scheduleSchema.parse({ ...input, classId: id });
  const now = new Date();
  if (config.startDate <= localDate(now))
    throw new ApiError(422, "Choose a future start date for regeneration");
  async function preview(transaction = null) {
    const subject = await requireRecord(Class, id, transaction);
    if (subject.status !== "active")
      throw new ApiError(
        409,
        "Restore the class before regenerating its schedule",
      );
    const future = await Session.find({
      classId: id,
      status: "scheduled",
      sessionType: "regular",
      scheduleDate: { $gte: config.startDate },
    })
      .session(transaction)
      .lean();
    const active = await Class.find({ status: "active", ...scope })
      .select("_id")
      .session(transaction)
      .lean();
    const retained = await Session.find({
      classId: { $in: active.map((item) => item._id) },
      status: { $ne: "cancelled" },
      _id: { $nin: future.map((item) => item._id) },
    })
      .session(transaction)
      .lean();
    const holidays = await Holiday.find().session(transaction).lean();
    const result = generateSchedule(config, holidays);
    return {
      ...result,
      conflicts: findConflicts(result.sessions, retained),
      replaced: future,
      subject,
    };
  }
  if (!apply) return preview();
  const confirmation = z
    .object({
      replaced: z.array(z.string()),
      acknowledgeConflicts: z.boolean().default(false),
    })
    .parse(input);
  return mongoose.connection.transaction(async (transaction) => {
    const result = await preview(transaction);
    const revisions = (items) =>
      items
        .map((item) => item._id + "/" + item.revision)
        .sort()
        .join(",");
    if (
      revisions(result.replaced) !== [...confirmation.replaced].sort().join(",")
    )
      throw new ApiError(409, "The schedule changed. Preview it again");
    if (result.conflicts.length && !confirmation.acknowledgeConflicts)
      throw new ApiError(409, "Review and acknowledge scheduling conflicts");
    await Session.updateMany(
      { _id: { $in: result.replaced.map((item) => item._id) } },
      {
        $set: { status: "cancelled", cancelledReason: "Timetable regenerated" },
        $inc: { revision: 1 },
      },
      { session: transaction },
    );
    await Session.insertMany(
      result.sessions.map((item) => ({ ...item, classId: id })),
      { session: transaction },
    );
    const { classId: _classId, startDate: _startDate, ...settings } = config;
    result.subject.set(settings);
    await result.subject.save({ session: transaction });
    return result;
  });
}

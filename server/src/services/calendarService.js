import mongoose from "mongoose";
import { z } from "zod";
import { Class, Holiday, Session } from "../models/index.js";
import { dateOnly, objectId } from "../validators/schemas.js";
import { requireRecord } from "./studentService.js";
import { listSessions } from "./sessionService.js";
import { ApiError } from "../utils/ApiError.js";

const holidayInput = z
  .object({
    name: z.string().trim().min(1).max(200),
    startDate: dateOnly,
    endDate: dateOnly,
    reason: z.string().max(500).default(""),
    type: z.enum(["holiday", "examination"]).default("holiday"),
    scope: z.enum(["institution", "classes"]).default("institution"),
    classIds: z.array(objectId).default([]),
  })
  .refine(
    (item) => item.startDate <= item.endDate,
    "End date must be on or after the start date",
  )
  .refine(
    (item) => item.scope === "institution" || item.classIds.length > 0,
    "Choose at least one class",
  );

async function affectedSessions(holiday, transaction = null) {
  const classFilter = { status: "active" };
  if (holiday.scope === "classes") {
    classFilter._id = { $in: holiday.classIds };
    const matched = await Class.countDocuments({
      _id: classFilter._id,
    }).session(transaction);
    if (matched !== new Set(holiday.classIds).size)
      throw new ApiError(422, "Some classes do not exist");
  }
  const subjects = await Class.find(classFilter)
    .select("_id")
    .session(transaction)
    .lean();
  return Session.find({
    classId: { $in: subjects.map((item) => item._id) },
    scheduleDate: { $gte: holiday.startDate, $lte: holiday.endDate },
    status: "scheduled",
    startAt: { $gt: new Date() },
    holidayOverride: false,
  })
    .session(transaction)
    .populate("classId", "subjectName subjectCode")
    .sort({ startAt: 1 })
    .lean();
}

export async function holidayPreview(input) {
  return affectedSessions(holidayInput.parse(input));
}

export async function saveHoliday(input, id) {
  const holiday = holidayInput.parse(input);
  const options = z
    .object({
      action: z.enum(["keep", "cancel"]).optional(),
      affected: z.array(z.string()).default([]),
    })
    .parse(input);
  return mongoose.connection.transaction(async (transaction) => {
    const affected = await affectedSessions(holiday, transaction);
    const expected = affected
      .map((item) => item._id + "/" + item.revision)
      .sort();
    if (
      (affected.length || options.affected.length) &&
      (!options.action ||
        expected.join(",") !== [...options.affected].sort().join(","))
    ) {
      throw new ApiError(
        409,
        "Review the current holiday impact before saving",
      );
    }
    if (options.action === "cancel") {
      await Session.updateMany(
        { _id: { $in: affected.map((item) => item._id) }, status: "scheduled" },
        {
          $set: { status: "cancelled", cancelledReason: holiday.name },
          $inc: { revision: 1 },
        },
        { session: transaction },
      );
    }
    if (!id)
      return (await Holiday.create([holiday], { session: transaction }))[0];
    const current = await requireRecord(Holiday, id, transaction);
    current.set(holiday);
    return current.save({ session: transaction });
  });
}

export async function holidaysBetween(query = {}, classIds) {
  const { from, to } = z
    .object({ from: dateOnly.optional(), to: dateOnly.optional() })
    .parse(query);
  if (from && to && from > to) throw new ApiError(422, "Invalid date range");
  const filter = {};
  if (from) filter.endDate = { $gte: from };
  if (to) filter.startDate = { $lte: to };
  if (classIds)
    filter.$or = [{ scope: "institution" }, { classIds: { $in: classIds } }];
  const holidays = await Holiday.find(filter).sort({ startDate: 1 }).lean();
  if (!classIds) return holidays;
  const visible = new Set(classIds.map(String));
  return holidays.map((holiday) => ({
    ...holiday,
    classIds: holiday.classIds.filter((id) => visible.has(String(id))),
    canEdit:
      holiday.scope === "classes" &&
      holiday.classIds.every((id) => visible.has(String(id))),
  }));
}

export async function calendar(query, scope, classIds) {
  const [sessions, holidays] = await Promise.all([
    listSessions(query, scope),
    holidaysBetween(query, classIds),
  ]);
  return { sessions, holidays };
}

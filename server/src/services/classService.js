import mongoose from "mongoose";
import { z } from "zod";
import {
  Class,
  Roster,
  Student,
  Enrollment,
  Session,
  Holiday,
} from "../models/index.js";
import {
  classInfoSchema,
  scheduleSchema,
  studentSchema,
  objectId,
  dateOnly,
} from "../validators/schemas.js";
import { requireRecord } from "./studentService.js";
import {
  generateSchedule,
  findConflicts,
  holidayApplies,
} from "./scheduleService.js";
import { localDate, localInstant, nextDate } from "../utils/dateUtils.js";
import { ApiError } from "../utils/ApiError.js";
import {
  classScope,
  requireRoster,
  studentScope,
} from "../middleware/workspaceAccess.js";

export async function previewSchedule(input, transaction = null, scope = {}) {
  const activeClasses = await Class.find({ status: "active", ...scope })
    .select("_id")
    .session(transaction)
    .lean();
  const existing = await Session.find({
    classId: { $in: activeClasses.map((item) => item._id) },
    status: { $ne: "cancelled" },
  })
    .session(transaction)
    .lean();
  const holidays = await Holiday.find().session(transaction).lean();
  return generateSchedule(input, holidays, existing);
}

const previewSession = z
  .object({
    scheduleDate: dateOnly,
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    holidayOverride: z.boolean().default(false),
  })
  .superRefine((value, ctx) => {
    if (value.endAt <= value.startAt)
      ctx.addIssue({
        code: "custom",
        message: "Session end must follow its start",
      });
    const endsAtMidnight =
      +value.endAt === +localInstant(nextDate(value.scheduleDate), "00:00");
    if (
      localDate(value.startAt) !== value.scheduleDate ||
      (localDate(value.endAt) !== value.scheduleDate && !endsAtMidnight)
    )
      ctx.addIssue({
        code: "custom",
        message: "Session times must match the academic calendar date",
      });
  });

export async function createClass(input, { classId, account } = {}) {
  const info = classInfoSchema.parse(input);
  const schedule = scheduleSchema.parse(input);
  const rosterOptions = z
    .object({
      rosterId: objectId.optional(),
      rosterName: z.string().trim().min(1).max(200).optional(),
      students: z.array(studentSchema).max(5000).optional(),
      studentIds: z.array(objectId).max(5000).optional(),
      sessions: z.array(previewSession).min(1).max(1000).optional(),
      acknowledgeConflicts: z.boolean().default(false),
    })
    .parse(input);
  const owner = account?.role === "teacher" ? account._id : undefined;
  const scope = classScope(account);
  const directStudents =
    account &&
    rosterOptions.studentIds?.length &&
    !rosterOptions.rosterId &&
    !rosterOptions.students
      ? await studentScope(account)
      : {};
  return mongoose.connection.transaction(async (transaction) => {
    let roster;
    let ids = rosterOptions.studentIds || [];
    if (rosterOptions.rosterId) {
      roster = account
        ? await requireRoster(account, rosterOptions.rosterId, transaction)
        : await requireRecord(Roster, rosterOptions.rosterId, transaction);
      ids = roster.studentIds;
    } else if (rosterOptions.students) {
      ids = [];
      const seen = new Set();
      for (const data of rosterOptions.students) {
        if (seen.has(data.usn))
          throw new ApiError(
            422,
            "Duplicate student identifier in class roster",
          );
        seen.add(data.usn);
        let student = await Student.findOne({ usn: data.usn }).session(
          transaction,
        );
        if (
          student &&
          ["name", "rollNumber", "email", "phone"].some(
            (field) => data[field] && data[field] !== student[field],
          )
        )
          throw new ApiError(409, `Conflicting information for ${data.usn}`);
        if (!student)
          student = (await Student.create([data], { session: transaction }))[0];
        ids.push(student._id);
      }
    }
    if (!ids.length || new Set(ids.map(String)).size !== ids.length)
      throw new ApiError(
        422,
        "Choose at least one student with unique identifiers",
      );
    if (
      (await Student.countDocuments({
        _id: { $in: ids },
        ...directStudents,
      }).session(transaction)) !== ids.length
    )
      throw new ApiError(422, "Some students do not exist");
    if (!roster)
      roster = (
        await Roster.create(
          [
            {
              name:
                rosterOptions.rosterName || `${info.semester} ${info.section}`,
              studentIds: ids,
              createdBy: owner,
              department: info.department,
              semester: info.semester,
              section: info.section,
              academicYear: info.academicYear,
            },
          ],
          { session: transaction },
        )
      )[0];
    const preview = await previewSchedule(
      { ...schedule, classId: undefined },
      transaction,
      scope,
    );
    const sessions = rosterOptions.sessions || preview.sessions;
    if (
      schedule.schedulingMode === "target" &&
      sessions.length !== schedule.targetSessionCount
    )
      throw new ApiError(422, "Preview must match the target session count");
    const keys = sessions.map((item) => new Date(item.startAt).toISOString());
    if (new Set(keys).size !== keys.length)
      throw new ApiError(422, "Duplicate sessions");
    const holidays = await Holiday.find().session(transaction).lean();
    if (
      sessions.some(
        (item) =>
          !item.holidayOverride &&
          holidays.some((holiday) =>
            holidayApplies(holiday, item.scheduleDate),
          ),
      )
    )
      throw new ApiError(
        409,
        "Confirm the holiday override for affected sessions",
      );
    const active = await Class.find({ status: "active", ...scope })
      .select("_id")
      .session(transaction);
    const existing = await Session.find({
      classId: { $in: active.map((item) => item._id) },
      status: { $ne: "cancelled" },
    })
      .session(transaction)
      .lean();
    if (
      findConflicts(sessions, existing).length &&
      !rosterOptions.acknowledgeConflicts
    )
      throw new ApiError(409, "Review and acknowledge scheduling conflicts");
    const { classId: _classId, ...scheduleFields } = schedule;
    const created = (
      await Class.create(
        [
          {
            _id: classId,
            ...info,
            ...scheduleFields,
            rosterId: roster._id,
            teacherIds: owner ? [owner] : [],
          },
        ],
        { session: transaction },
      )
    )[0];
    await Enrollment.insertMany(
      ids.map((studentId) => ({
        classId: created._id,
        studentId,
        effectiveFrom: schedule.startDate,
      })),
      { session: transaction },
    );
    await Session.insertMany(
      sessions.map((item) => ({ ...item, classId: created._id })),
      { session: transaction },
    );
    return created;
  });
}

export async function listClasses(query, scope = {}) {
  const filter = { ...scope };
  if (["active", "archived"].includes(query.status))
    filter.status = query.status;
  for (const key of ["semester", "section", "academicYear"])
    if (typeof query[key] === "string") filter[key] = query[key];
  return Class.find(filter).sort({ createdAt: -1 }).lean();
}

export async function updateClass(id, input) {
  const data = classInfoSchema.partial().parse(input);
  const item = await requireRecord(Class, id);
  item.set(
    Object.fromEntries(
      Object.entries(data).filter(([key]) => Object.hasOwn(input, key)),
    ),
  );
  return item.save();
}

export async function archiveClass(id, input, restore = false) {
  const item = await requireRecord(Class, id);
  const pending = await Session.countDocuments({
    classId: id,
    status: "scheduled",
  });
  if (!restore && pending && input.confirmPending !== true)
    throw new ApiError(
      409,
      `${pending} sessions still have unresolved attendance. Confirm archiving to continue.`,
    );
  item.status = restore ? "active" : "archived";
  return item.save();
}

export async function changeEnrollment(
  classId,
  input,
  enrollmentId,
  scope = {},
) {
  const data = z
    .object({
      studentId: objectId,
      effectiveFrom: dateOnly,
      effectiveUntil: dateOnly.nullable().default(null),
    })
    .parse(input);
  if (data.effectiveUntil && data.effectiveUntil < data.effectiveFrom)
    throw new ApiError(422, "Invalid enrollment dates");
  return mongoose.connection.transaction(async (transaction) => {
    await requireRecord(Class, classId, transaction);
    // Serialize enrollment changes for this class, including concurrent new enrollment attempts.
    await Class.updateOne(
      { _id: classId },
      { $inc: { enrollmentRevision: 1 } },
      { session: transaction },
    );
    if (
      !(await Student.exists({ _id: data.studentId, ...scope }).session(
        transaction,
      ))
    )
      throw new ApiError(404, "Student not found");
    const periods = await Enrollment.find({
      classId,
      studentId: data.studentId,
    }).session(transaction);
    const previous = enrollmentId
      ? await requireRecord(Enrollment, enrollmentId, transaction)
      : null;
    if (
      previous &&
      (String(previous.classId) !== classId ||
        String(previous.studentId) !== data.studentId)
    )
      throw new ApiError(
        422,
        "Enrollment does not belong to this class and student",
      );
    const overlap = periods.some(
      (item) =>
        String(item._id) !== enrollmentId &&
        item.effectiveFrom <= (data.effectiveUntil || "9999-12-31") &&
        data.effectiveFrom <= (item.effectiveUntil || "9999-12-31"),
    );
    if (overlap) throw new ApiError(409, "Enrollment periods overlap");
    const completed = await Session.find({ classId, status: "completed" })
      .select("scheduleDate")
      .session(transaction)
      .lean();
    const includes = (period, date) =>
      period &&
      period.effectiveFrom <= date &&
      (!period.effectiveUntil || period.effectiveUntil >= date);
    if (
      completed.some(
        (item) =>
          Boolean(includes(previous, item.scheduleDate)) !==
          Boolean(includes(data, item.scheduleDate)),
      )
    )
      throw new ApiError(
        409,
        "Enrollment changes cannot change eligibility for completed sessions",
      );
    const values = {
      ...data,
      classId,
      status: data.effectiveUntil ? "inactive" : "active",
    };
    if (!previous)
      return (await Enrollment.create([values], { session: transaction }))[0];
    previous.set(values);
    return previous.save({ session: transaction });
  });
}

export async function syncRoster(classId, input) {
  const { effectiveFrom } = z.object({ effectiveFrom: dateOnly }).parse(input);
  return mongoose.connection.transaction(async (transaction) => {
    const subject = await requireRecord(Class, classId, transaction);
    if (!subject.rosterId)
      throw new ApiError(422, "This class has no linked roster");
    await Class.updateOne(
      { _id: classId },
      { $inc: { enrollmentRevision: 1 } },
      { session: transaction },
    );
    const roster = await requireRecord(Roster, subject.rosterId, transaction);
    const existing = await Enrollment.find({ classId })
      .session(transaction)
      .lean();
    const linked = new Set(
      existing
        .filter(
          (item) =>
            !item.effectiveUntil || item.effectiveUntil >= effectiveFrom,
        )
        .map((item) => String(item.studentId)),
    );
    const additions = roster.studentIds.filter((id) => !linked.has(String(id)));
    if (
      additions.length &&
      (await Session.exists({
        classId,
        status: "completed",
        scheduleDate: { $gte: effectiveFrom },
      }).session(transaction))
    ) {
      throw new ApiError(
        409,
        "Choose a start date after the last completed session",
      );
    }
    if (additions.length)
      await Enrollment.insertMany(
        additions.map((studentId) => ({ classId, studentId, effectiveFrom })),
        { session: transaction },
      );
    return { added: additions.length };
  });
}

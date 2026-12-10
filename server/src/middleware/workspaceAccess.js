import {
  Class,
  Enrollment,
  Roster,
  Session,
  Student,
} from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { objectId } from "../validators/schemas.js";

export function classScope(account) {
  return account?.role === "teacher" ? { teacherIds: account._id } : {};
}

export async function scopedClassIds(account) {
  return account.role === "teacher"
    ? Class.distinct("_id", classScope(account))
    : undefined;
}

export function inaccessible() {
  return new ApiError(404, "Record not found");
}

export async function requireClass(account, id) {
  objectId.parse(id);
  if (!(await Class.exists({ _id: id, ...classScope(account) })))
    throw inaccessible();
}

export async function classAccess(req, _res, next, id) {
  await requireClass(req.account, id);
  next();
}

export async function sessionAccess(req, _res, next, id) {
  objectId.parse(id);
  const session = await Session.findById(id).select("classId").lean();
  if (!session) throw inaccessible();
  await requireClass(req.account, String(session.classId));
  next();
}

export async function studentScope(account) {
  if (account.role !== "teacher") return {};
  const classIds = await scopedClassIds(account);
  const enrolled = await Enrollment.distinct("studentId", {
    classId: { $in: classIds },
  });
  return { $or: [{ createdBy: account._id }, { _id: { $in: enrolled } }] };
}

export async function studentAccess(req, _res, next, id) {
  objectId.parse(id);
  if (
    !(await Student.exists({ _id: id, ...(await studentScope(req.account)) }))
  )
    throw inaccessible();
  next();
}

export async function rosterScope(account) {
  if (account.role !== "teacher") return {};
  const rosterIds = await Class.distinct("rosterId", classScope(account));
  return { $or: [{ createdBy: account._id }, { _id: { $in: rosterIds } }] };
}

export async function requireRoster(account, id, transaction = null) {
  objectId.parse(id);
  const roster = await Roster.findOne({
    _id: id,
    ...(await rosterScope(account)),
  }).session(transaction);
  if (!roster) throw inaccessible();
  return roster;
}

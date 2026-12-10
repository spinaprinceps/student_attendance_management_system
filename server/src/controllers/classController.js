import { Class, Enrollment, Session } from "../models/index.js";
import { requireRecord } from "../services/studentService.js";
import * as classes from "../services/classService.js";
import * as attendance from "../services/attendanceService.js";
import { respond } from "./studentController.js";
import { classRegister } from "../services/registerService.js";
import {
  classScope,
  requireClass,
  studentScope,
} from "../middleware/workspaceAccess.js";

export const list = async (req, res) =>
  respond(res, await classes.listClasses(req.query, classScope(req.account)));
export const create = async (req, res) =>
  respond(
    res,
    await classes.createClass(req.body, { account: req.account }),
    "Class created",
    201,
  );
export const read = async (req, res) =>
  respond(res, await requireRecord(Class, req.params.classId));
export const update = async (req, res) =>
  respond(res, await classes.updateClass(req.params.classId, req.body));
export const archive = async (req, res) =>
  respond(res, await classes.archiveClass(req.params.classId, req.body));
export const restore = async (req, res) =>
  respond(res, await classes.archiveClass(req.params.classId, req.body, true));
export const preview = async (req, res) => {
  if (req.body?.classId) await requireClass(req.account, req.body.classId);
  respond(
    res,
    await classes.previewSchedule(req.body, null, classScope(req.account)),
  );
};
export const enroll = async (req, res) =>
  respond(
    res,
    await classes.changeEnrollment(
      req.params.classId,
      req.body,
      req.params.enrollmentId,
      await studentScope(req.account),
    ),
  );
export const syncRoster = async (req, res) =>
  respond(
    res,
    await classes.syncRoster(req.params.classId, req.body),
    "Roster synchronized",
  );
export const readAttendance = async (req, res) =>
  respond(res, await attendance.getAttendance(req.params.sessionId));
export const writeAttendance = async (req, res) =>
  respond(
    res,
    await attendance.saveAttendance(req.params.sessionId, req.body),
    "Attendance saved",
  );
export const register = async (req, res) =>
  respond(res, await classRegister(req.params.classId, req.query));
export const shortage = async (req, res) => {
  const { rows, subject } = await classRegister(req.params.classId, req.query);
  respond(res, {
    subject,
    rows: rows.filter((row) => row.compliant === false),
  });
};
export async function students(req, res) {
  await requireRecord(Class, req.params.classId);
  respond(
    res,
    await Enrollment.find({ classId: req.params.classId })
      .populate("studentId")
      .lean(),
  );
}
export async function sessions(req, res) {
  await requireRecord(Class, req.params.classId);
  respond(
    res,
    await Session.find({ classId: req.params.classId })
      .sort({ startAt: 1 })
      .lean(),
  );
}

import { Student, Roster } from "../models/index.js";
import {
  listStudents,
  saveStudent,
  requireRecord,
  saveRoster,
} from "../services/studentService.js";
import {
  parseCSV,
  validateImport,
  confirmImport,
} from "../services/csvService.js";
import { ApiError } from "../utils/ApiError.js";

export const respond = (res, data, message = "Success", status = 200) =>
  res.status(status).json({ success: true, message, data });
export const students = async (req, res) =>
  respond(res, await listStudents(req.query));
export const student = async (req, res) =>
  respond(res, await requireRecord(Student, req.params.studentId));
export const writeStudent = async (req, res) =>
  respond(
    res,
    await saveStudent(req.body, req.params.studentId),
    "Student saved",
  );
export const rosters = async (_req, res) =>
  respond(res, await Roster.find().sort({ name: 1 }).lean());
export const roster = async (req, res) =>
  respond(
    res,
    await (
      await requireRecord(Roster, req.params.rosterId)
    ).populate("studentIds"),
  );
export const writeRoster = async (req, res) =>
  respond(res, await saveRoster(req.body, req.params.rosterId), "Roster saved");
export async function previewImport(req, res) {
  if (req.is("multipart/form-data")) {
    if (!req.file) throw new ApiError(422, "Choose a CSV file");
    return respond(res, parseCSV(req.file.buffer));
  }
  return respond(res, await validateImport(req.body));
}
export const importStudents = async (req, res) =>
  respond(res, await confirmImport(req.body), "Students imported");

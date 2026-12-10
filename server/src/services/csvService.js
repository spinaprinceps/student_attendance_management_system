import { parse } from "csv-parse/sync";
import mongoose from "mongoose";
import { z } from "zod";
import { Student, Roster } from "../models/index.js";
import { studentSchema } from "../validators/schemas.js";
import { ApiError } from "../utils/ApiError.js";

const fields = ["usn", "name", "rollNumber", "email", "phone"];
const aliases = {
  usn: [
    "usn",
    "registrationnumber",
    "registrationreference",
    "studentid",
    "identifier",
    "registrationno",
  ],
  name: ["name", "studentname", "fullname"],
  rollNumber: ["rollnumber", "rollno", "roll"],
  email: ["email", "emailaddress"],
  phone: ["phone", "phonenumber", "mobile"],
};

export function parseCSV(buffer) {
  let records;
  try {
    records = parse(buffer, {
      bom: true,
      skip_empty_lines: true,
      trim: true,
      max_record_size: 10000,
    });
  } catch {
    throw new ApiError(
      422,
      "CSV could not be parsed. Check quoted values and column counts.",
    );
  }
  if (records.length < 2)
    throw new ApiError(
      422,
      "CSV must contain a header and at least one student",
    );
  const headers = records[0];
  if (
    headers.some((header) => !header) ||
    new Set(headers).size !== headers.length
  )
    throw new ApiError(422, "CSV headers must be nonempty and unique");
  const rows = records
    .slice(1)
    .filter((row) => row.some((value) => value.trim()));
  if (!rows.length) throw new ApiError(422, "CSV has no student rows");
  if (rows.length > 5000)
    throw new ApiError(422, "Import at most 5000 students at a time");
  const mapping = Object.fromEntries(
    fields.map((field) => [
      field,
      headers.find((header) =>
        aliases[field].includes(header.toLowerCase().replace(/[^a-z0-9]/g, "")),
      ) || "",
    ]),
  );
  return { headers, rows, mapping };
}

export function mapRows(headers, rows, mapping) {
  const seen = new Set();
  return rows.map((row, index) => {
    const values = Object.fromEntries(
      fields.map((field) => [
        field,
        row[headers.indexOf(mapping[field])] || "",
      ]),
    );
    const result = studentSchema.safeParse(values);
    const errors = result.success
      ? []
      : result.error.issues.map(
          (issue) => `${issue.path.join(".")}: ${issue.message}`,
        );
    const usn = values.usn.trim().toUpperCase();
    if (usn && seen.has(usn))
      errors.push("Duplicate identifier within this file");
    seen.add(usn);
    return {
      row: index + 2,
      student: result.success ? result.data : { ...values, usn },
      errors,
    };
  });
}

export async function validateImport(input, session = null) {
  const schema = z.object({
    headers: z.array(z.string().max(200)).min(1).max(100),
    rows: z
      .array(z.array(z.string().max(10000)).max(100))
      .min(1)
      .max(5000),
    mapping: z.object(
      Object.fromEntries(
        fields.map((field) => [field, z.string().default("")]),
      ),
    ),
  });
  const { headers, rows, mapping } = schema.parse(input);
  if (!headers.includes(mapping.usn) || !headers.includes(mapping.name))
    throw new ApiError(422, "Map both student name and unique identifier");
  const preview = mapRows(headers, rows, mapping);
  const existing = await Student.find({
    usn: { $in: preview.map((item) => item.student.usn) },
  })
    .session(session)
    .lean();
  const byUsn = new Map(existing.map((student) => [student.usn, student]));
  for (const item of preview) {
    const student = byUsn.get(item.student.usn);
    if (!student) continue;
    item.existingId = String(student._id);
    const conflicts = fields.filter(
      (field) => item.student[field] && item.student[field] !== student[field],
    );
    if (conflicts.length)
      item.errors.push(
        `Existing student has different ${conflicts.join(", ")}. Correct this row or edit the existing student first.`,
      );
  }
  return {
    records: preview,
    validCount: preview.filter((item) => !item.errors.length).length,
    invalidCount: preview.filter((item) => item.errors.length).length,
  };
}

export async function confirmImport(input, createdBy) {
  const options = z
    .object({
      validOnly: z.boolean().default(false),
      rosterName: z.string().trim().max(200).optional(),
    })
    .parse(input);
  return mongoose.connection.transaction(async (session) => {
    const preview = await validateImport(input, session);
    if (preview.invalidCount && !options.validOnly)
      throw new ApiError(
        422,
        "Correct invalid rows or explicitly select import valid rows only",
        preview.records.filter((item) => item.errors.length),
      );
    const valid = preview.records.filter((item) => !item.errors.length);
    if (!valid.length)
      throw new ApiError(422, "There are no valid rows to import");
    const ids = [];
    for (const item of valid) {
      if (item.existingId) ids.push(item.existingId);
      else
        ids.push(
          (
            await Student.create([{ ...item.student, createdBy }], { session })
          )[0]._id,
        );
    }
    let roster;
    if (options.rosterName)
      roster = (
        await Roster.create(
          [{ name: options.rosterName, studentIds: ids, createdBy }],
          {
            session,
          },
        )
      )[0];
    return {
      studentIds: ids,
      imported: valid.filter((item) => !item.existingId).length,
      reused: valid.filter((item) => item.existingId).length,
      skipped: preview.invalidCount,
      roster,
    };
  });
}

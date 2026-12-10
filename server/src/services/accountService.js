import { randomBytes } from "node:crypto";
import { z } from "zod";
import { teacherAuthConfig } from "../config/teacherAuth.js";
import { Account, Student } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { hashPassword } from "../utils/password.js";

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const accountInput = z.discriminatedUnion("role", [
  z.object({ email, role: z.literal("admin") }),
  z.object({ email, role: z.literal("teacher") }),
  z.object({
    email,
    role: z.literal("student"),
    usn: z.string().trim().toUpperCase().min(1).max(100),
  }),
]);

async function migrateLegacyTeacher(config = teacherAuthConfig()) {
  if (config.email) {
    await Account.updateOne(
      { email: config.email },
      { $setOnInsert: { role: "teacher", passwordHash: config.passwordHash } },
      { upsert: true },
    );
  }
}

export async function migrateAccounts() {
  await Account.updateMany(
    { role: { $exists: false } },
    { $set: { role: "teacher" } },
  );
  await Account.updateMany(
    { sessionVersion: { $exists: false } },
    { $set: { sessionVersion: 0 } },
  );
  await migrateLegacyTeacher();
}

export async function createAccount(input) {
  const data = accountInput.parse(input);
  const student =
    data.role === "student"
      ? await Student.findOne({ usn: data.usn }).select("_id")
      : null;
  if (data.role === "student" && !student)
    throw new ApiError(404, "No student was found with that USN");
  const password = randomBytes(18).toString("base64url");
  try {
    const account = await Account.create({
      email: data.email,
      role: data.role,
      ...(student && { studentId: student._id }),
      passwordHash: await hashPassword(password),
    });
    return {
      id: account.id,
      email: account.email,
      role: account.role,
      password,
    };
  } catch (error) {
    if (error.code === 11000)
      throw new ApiError(409, "This email or student already has an account");
    throw error;
  }
}

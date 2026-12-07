import { randomBytes } from "node:crypto";

const developmentKey = randomBytes(32);

export function teacherAuthConfig() {
  const email = process.env.TEACHER_EMAIL?.trim().toLowerCase();
  const passwordHash = process.env.TEACHER_PASSWORD_HASH;
  const secret = process.env.JWT_SECRET;
  if (
    (email || passwordHash) &&
    (!email || !/^[\w-]{22}\.[\w-]{86}$/.test(passwordHash || ""))
  ) {
    throw new Error(
      "Set both TEACHER_EMAIL and a valid TEACHER_PASSWORD_HASH to use an existing teacher login.",
    );
  }
  if (
    (secret || process.env.NODE_ENV === "production") &&
    Buffer.byteLength(secret || "") < 32
  ) {
    throw new Error("Set JWT_SECRET to at least 32 bytes.");
  }
  return {
    email,
    passwordHash,
    key: secret ? Buffer.from(secret) : developmentKey,
  };
}

export function teacherAuthConfig() {
  const email = process.env.TEACHER_EMAIL?.trim().toLowerCase();
  const passwordHash = process.env.TEACHER_PASSWORD_HASH;
  const secret = process.env.JWT_SECRET;
  if (
    !email ||
    !/^[\w-]{22}\.[\w-]{86}$/.test(passwordHash || "") ||
    !secret ||
    Buffer.byteLength(secret) < 32
  ) {
    throw new Error(
      "Teacher authentication is not configured. Run npm run teacher:setup from the project folder.",
    );
  }
  return { email, passwordHash, key: Buffer.from(secret) };
}

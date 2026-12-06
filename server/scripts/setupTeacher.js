import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { parse } from "dotenv";
import { z } from "zod";
import { hashPassword } from "../src/utils/password.js";

const email = z
  .email()
  .parse((process.argv[2] || "teacher@attendance.local").trim().toLowerCase());
const location = new URL("../.env", import.meta.url);
const current = await readFile(location, "utf8").catch((error) => {
  if (error.code === "ENOENT") return null;
  throw error;
});
const existing = parse(current || "");
const keys = ["TEACHER_EMAIL", "TEACHER_PASSWORD_HASH", "JWT_SECRET"];
const configured = keys.filter((key) => existing[key] || process.env[key]);
if (configured.length === keys.length) {
  console.log(
    "Teacher authentication is already configured. Existing credentials were kept.",
  );
} else if (configured.length) {
  throw new Error(
    "Teacher authentication is partially configured. Set all three authentication variables or clear them before setup.",
  );
} else {
  const password = randomBytes(18).toString("base64url");
  const settings = [
    `TEACHER_EMAIL=${email}`,
    `TEACHER_PASSWORD_HASH=${await hashPassword(password)}`,
    `JWT_SECRET=${randomBytes(32).toString("base64url")}`,
  ];
  const remaining = (current || "")
    .split(/\r?\n/)
    .filter(
      (line) =>
        !/^\s*(?:export\s+)?(TEACHER_EMAIL|TEACHER_PASSWORD_HASH|JWT_SECRET)\s*=/.test(
          line,
        ),
    )
    .join("\n")
    .trimEnd();
  await writeFile(
    location,
    [remaining, ...settings, ""]
      .filter((line, index) => index > 0 || line)
      .join("\n"),
    {
      flag: current === null ? "wx" : "w",
      mode: 0o600,
    },
  );
  console.log(
    `Teacher email: ${email}\nTemporary setup output, save your password: ${password}`,
  );
}

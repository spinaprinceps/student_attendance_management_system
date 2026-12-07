import { parse as parseCookie } from "cookie";
import { jwtVerify } from "jose";
import { env } from "../config/env.js";
import { teacherAuthConfig } from "../config/teacherAuth.js";
import { TeacherSession } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";

export const teacherCookie = "attendance_teacher";
export const teacherCookieOptions = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
  path: "/api/v1",
};
export const jwtIssuer = "attendance-api";
export const jwtAudience = "attendance-teacher";

export function checkRequestOrigin(req, _res, next) {
  const origin = req.get("origin");
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    origin &&
    !env.origins.includes(origin)
  ) {
    throw new ApiError(
      403,
      "This origin is not allowed to update the workspace.",
    );
  }
  next();
}

export async function requireTeacher(req, _res, next) {
  const token = parseCookie(req.headers.cookie || "")[teacherCookie];
  if (!token)
    throw new ApiError(401, "Sign in to access the teacher workspace.");
  const { email, key } = teacherAuthConfig();
  let payload;
  try {
    ({ payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer: jwtIssuer,
      audience: jwtAudience,
      typ: "JWT",
      requiredClaims: ["sub", "exp", "iat", "jti"],
    }));
  } catch {
    throw new ApiError(401, "Your session expired. Sign in again.");
  }
  const session = await TeacherSession.exists({
    _id: payload.jti,
    email: payload.sub === email ? { $in: [payload.sub, null] } : payload.sub,
    expiresAt: { $gt: new Date() },
  });
  if (!session) throw new ApiError(401, "Your session expired. Sign in again.");
  req.teacher = { email: payload.sub, sessionId: payload.jti };
  next();
}

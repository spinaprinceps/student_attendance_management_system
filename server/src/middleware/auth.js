import { parse as parseCookie } from "cookie";
import { jwtVerify } from "jose";
import { env } from "../config/env.js";
import { teacherAuthConfig } from "../config/teacherAuth.js";
import { Account, AccountSession } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";

export const sessionCookie = "attendance_session";
export const cookieOptions = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
  path: "/api/v1",
};
export const jwtIssuer = "attendance-api";
export const jwtAudience = "attendance-workspace";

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

export async function authenticate(req, _res, next) {
  const token = parseCookie(req.headers.cookie || "")[sessionCookie];
  if (!token) throw new ApiError(401, "Sign in to access the workspace.");
  let payload;
  try {
    ({ payload } = await jwtVerify(token, teacherAuthConfig().key, {
      algorithms: ["HS256"],
      issuer: jwtIssuer,
      audience: jwtAudience,
      typ: "JWT",
      requiredClaims: ["sub", "exp", "iat", "jti"],
    }));
  } catch {
    throw new ApiError(401, "Your session expired. Sign in again.");
  }
  const [session, account] = await Promise.all([
    AccountSession.findOne({
      _id: payload.jti,
      accountId: payload.sub,
      expiresAt: { $gt: new Date() },
    }).lean(),
    Account.findById(payload.sub),
  ]);
  if (
    !session ||
    !account ||
    account.disabled ||
    session.version !== account.sessionVersion
  )
    throw new ApiError(401, "Your session expired. Sign in again.");
  req.account = account;
  req.sessionId = session._id;
  next();
}

export const requireRole =
  (...roles) =>
  (req, _res, next) => {
    if (!roles.includes(req.account.role))
      throw new ApiError(403, "Your account cannot access this area.");
    next();
  };

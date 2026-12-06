import { randomUUID } from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { SignJWT } from "jose";
import { z } from "zod";
import { teacherAuthConfig } from "../config/teacherAuth.js";
import {
  jwtAudience,
  jwtIssuer,
  requireTeacher,
  teacherCookie,
  teacherCookieOptions,
} from "../middleware/teacherAuth.js";
import { TeacherSession } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { verifyPassword } from "../utils/password.js";

const sessionSeconds = 8 * 60 * 60;
const credentials = z.object({
  email: z.string().trim().min(1).max(254).toLowerCase(),
  password: z.string().min(1).max(256),
});
const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: (_req, _res, next) =>
    next(new ApiError(429, "Too many sign-in attempts. Try again later.")),
});

export const authRoutes = Router();
authRoutes.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

authRoutes.post("/login", loginLimit, async (req, res) => {
  const input = credentials.parse(req.body);
  const { email, passwordHash, key } = teacherAuthConfig();
  const validPassword = await verifyPassword(input.password, passwordHash);
  if (!validPassword || input.email !== email)
    throw new ApiError(401, "Email or password is incorrect.");

  const sessionId = randomUUID();
  const expiration = Math.floor(Date.now() / 1000) + sessionSeconds;
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(jwtIssuer)
    .setAudience(jwtAudience)
    .setSubject(email)
    .setJti(sessionId)
    .setIssuedAt()
    .setExpirationTime(expiration)
    .sign(key);
  await TeacherSession.create({
    _id: sessionId,
    expiresAt: new Date(expiration * 1000),
  });
  res.cookie(teacherCookie, token, {
    ...teacherCookieOptions,
    maxAge: sessionSeconds * 1000,
  });
  res.json({ success: true, message: "Signed in", data: { email } });
});

authRoutes.get("/session", requireTeacher, (req, res) => {
  res.json({
    success: true,
    message: "Signed in",
    data: { email: req.teacher.email },
  });
});

authRoutes.post("/logout", requireTeacher, async (req, res) => {
  await TeacherSession.deleteOne({ _id: req.teacher.sessionId });
  res.clearCookie(teacherCookie, teacherCookieOptions).status(204).end();
});

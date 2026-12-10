import { randomUUID } from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { SignJWT } from "jose";
import { z } from "zod";
import { teacherAuthConfig } from "../config/teacherAuth.js";
import {
  authenticate,
  cookieOptions,
  jwtAudience,
  jwtIssuer,
  sessionCookie,
} from "../middleware/auth.js";
import { Account, AccountSession } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { respond } from "../controllers/studentController.js";

const sessionSeconds = 8 * 60 * 60;
const credentials = z.object({
  email: z.string().trim().min(1).max(254).toLowerCase(),
  password: z.string().min(1).max(256),
  role: z.enum(["admin", "teacher", "student"]).optional(),
});
const fallbackHash = "A".repeat(22) + "." + "A".repeat(86);
const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: (_req, _res, next) =>
    next(new ApiError(429, "Too many sign-in attempts. Try again later.")),
});
const accountView = ({ email, role }) => ({ email, role });

export const authRoutes = Router();
authRoutes.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

authRoutes.post("/login", loginLimit, async (req, res) => {
  const { email, password, role } = credentials.parse(req.body);
  const config = teacherAuthConfig();
  const account = await Account.findOne({ email }).select("+passwordHash");
  const valid = await verifyPassword(
    password,
    account?.passwordHash || fallbackHash,
  );
  if (!account || !valid || account.disabled)
    throw new ApiError(401, "Email or password is incorrect.");
  if (role && account.role !== role)
    throw new ApiError(403, "Choose the role assigned to your account.");

  const sessionId = randomUUID();
  const expiration = Math.floor(Date.now() / 1000) + sessionSeconds;
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(jwtIssuer)
    .setAudience(jwtAudience)
    .setSubject(account.id)
    .setJti(sessionId)
    .setIssuedAt()
    .setExpirationTime(expiration)
    .sign(config.key);
  await AccountSession.create({
    _id: sessionId,
    accountId: account._id,
    version: account.sessionVersion,
    expiresAt: new Date(expiration * 1000),
  });
  res.cookie(sessionCookie, token, {
    ...cookieOptions,
    maxAge: sessionSeconds * 1000,
  });
  respond(res, accountView(account), "Signed in");
});

authRoutes.get("/session", authenticate, (req, res) =>
  respond(res, accountView(req.account), "Signed in"),
);

authRoutes.post("/logout", authenticate, async (req, res) => {
  await AccountSession.deleteOne({ _id: req.sessionId });
  res.clearCookie(sessionCookie, cookieOptions).status(204).end();
});

authRoutes.post("/password", authenticate, async (req, res) => {
  const { currentPassword, newPassword } = z
    .object({
      currentPassword: credentials.shape.password,
      newPassword: credentials.shape.password.min(12),
    })
    .parse(req.body);
  const account = await Account.findById(req.account._id).select(
    "+passwordHash",
  );
  if (
    !account ||
    !(await verifyPassword(currentPassword, account.passwordHash))
  )
    throw new ApiError(403, "The current password is incorrect.");
  const result = await Account.updateOne(
    {
      _id: account._id,
      passwordHash: account.passwordHash,
      disabled: { $ne: true },
    },
    {
      $set: { passwordHash: await hashPassword(newPassword) },
      $inc: { sessionVersion: 1 },
    },
  );
  if (!result.matchedCount)
    throw new ApiError(409, "Account changed. Sign in again and retry.");
  res.clearCookie(sessionCookie, cookieOptions).status(204).end();
});

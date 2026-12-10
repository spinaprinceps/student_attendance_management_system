import { randomBytes } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { Account, Class } from "../models/index.js";
import { requireRole } from "../middleware/auth.js";
import { createAccount } from "../services/accountService.js";
import { respond } from "../controllers/studentController.js";
import { requireRecord } from "../services/studentService.js";
import { hashPassword } from "../utils/password.js";
import { objectId } from "../validators/schemas.js";
import { ApiError } from "../utils/ApiError.js";

export const adminRoutes = Router();
adminRoutes.use("/admin", requireRole("admin"));

adminRoutes.get("/admin/accounts", async (_req, res) =>
  respond(
    res,
    await Account.find({ role: { $in: ["teacher", "student"] } })
      .select("email role disabled studentId")
      .populate("studentId", "name usn")
      .sort({ role: 1, email: 1 })
      .lean(),
  ),
);

adminRoutes.post("/admin/accounts", async (req, res) => {
  z.object({ role: z.enum(["teacher", "student"]) }).parse(req.body);
  respond(res, await createAccount(req.body), "Account created", 201);
});

adminRoutes.patch("/admin/accounts/:accountId", async (req, res) => {
  const accountId = objectId.parse(req.params.accountId);
  const { disabled } = z.object({ disabled: z.boolean() }).parse(req.body);
  const result = await Account.updateOne(
    { _id: accountId, role: { $in: ["teacher", "student"] } },
    { $set: { disabled }, $inc: { sessionVersion: 1 } },
  );
  if (!result.matchedCount) throw new ApiError(404, "Account not found");
  respond(res, { disabled });
});

adminRoutes.post(
  "/admin/accounts/:accountId/reset-password",
  async (req, res) => {
    const accountId = objectId.parse(req.params.accountId);
    const password = randomBytes(18).toString("base64url");
    const result = await Account.updateOne(
      { _id: accountId, role: { $in: ["teacher", "student"] } },
      {
        $set: { passwordHash: await hashPassword(password) },
        $inc: { sessionVersion: 1 },
      },
    );
    if (!result.matchedCount) throw new ApiError(404, "Account not found");
    respond(res, { password }, "Password reset");
  },
);

adminRoutes.put("/admin/classes/:classId/teachers", async (req, res) => {
  const { teacherIds } = z
    .object({
      teacherIds: z
        .array(objectId)
        .max(50)
        .refine((ids) => new Set(ids).size === ids.length),
    })
    .parse(req.body);
  if (
    (await Account.countDocuments({
      _id: { $in: teacherIds },
      role: "teacher",
    })) !== teacherIds.length
  )
    throw new ApiError(422, "Choose existing teacher accounts");
  const subject = await requireRecord(Class, req.params.classId);
  subject.teacherIds = teacherIds;
  respond(res, await subject.save(), "Teacher assignments saved");
});

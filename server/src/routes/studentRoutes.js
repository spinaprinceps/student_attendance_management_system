import { Router } from "express";
import multer from "multer";
import * as controller from "../controllers/studentController.js";
import { studentAccess } from "../middleware/workspaceAccess.js";
import { ApiError } from "../utils/ApiError.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) =>
    callback(
      file.originalname.toLowerCase().endsWith(".csv")
        ? null
        : new ApiError(422, "Choose a CSV file"),
      file.originalname.toLowerCase().endsWith(".csv"),
    ),
});
export const studentRoutes = Router();
studentRoutes.param("studentId", studentAccess);
studentRoutes.get("/students", controller.students);
studentRoutes.post("/students", controller.writeStudent);
studentRoutes.post(
  "/students/import/preview",
  upload.single("file"),
  controller.previewImport,
);
studentRoutes.post("/students/import/confirm", controller.importStudents);
studentRoutes.get("/students/:studentId", controller.student);
studentRoutes.patch("/students/:studentId", controller.writeStudent);
studentRoutes.get("/rosters", controller.rosters);
studentRoutes.post("/rosters", controller.writeRoster);
studentRoutes.get("/rosters/:rosterId", controller.roster);
studentRoutes.patch("/rosters/:rosterId", controller.writeRoster);

import { z } from "zod";
import { isDate } from "../utils/dateUtils.js";

export const objectId = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid record identifier");
export const dateOnly = z
  .string()
  .refine(isDate, "Use a valid YYYY-MM-DD date");
export const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm");
export const validSessionTimes = ({ startTime, endTime }) =>
  endTime > startTime || (endTime === "00:00" && startTime !== "00:00");
const optionalText = z.string().trim().max(200).default("");
export const studentSchema = z.object({
  usn: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .transform((value) => value.toUpperCase()),
  name: z.string().trim().min(1).max(200),
  rollNumber: optionalText,
  email: z.union([z.email(), z.literal("")]).default(""),
  phone: optionalText,
});
export const timetableSlot = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: time,
    endTime: time,
  })
  .refine(validSessionTimes, "End time must be after start time");
export const scheduleSchema = z
  .object({
    schedulingMode: z.enum(["target", "range"]),
    startDate: dateOnly,
    endDate: dateOnly.optional(),
    targetSessionCount: z.number().int().min(1).max(1000).optional(),
    weeklyTimetable: z.array(timetableSlot).min(1).max(50),
    classId: objectId.optional(),
  })
  .superRefine((value, context) => {
    if (value.schedulingMode === "target" && !value.targetSessionCount)
      context.addIssue({
        code: "custom",
        message: "Target session count is required",
        path: ["targetSessionCount"],
      });
    if (
      value.schedulingMode === "range" &&
      (!value.endDate || value.endDate < value.startDate)
    )
      context.addIssue({
        code: "custom",
        message: "End date must be on or after start date",
        path: ["endDate"],
      });
  });
export const classInfoSchema = z.object({
  subjectName: z.string().trim().min(1).max(200),
  subjectCode: optionalText,
  department: optionalText,
  semester: z.string().trim().min(1).max(30),
  section: z.string().trim().min(1).max(30),
  academicYear: z.string().trim().min(1).max(30),
  courseType: z.enum(["Theory", "Laboratory"]),
  description: z.string().max(2000).default(""),
  color: z
    .string()
    .regex(/^#[a-f\d]{6}$/i)
    .default("#4f46e5"),
});

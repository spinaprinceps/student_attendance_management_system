import mongoose from "mongoose";

const { Schema } = mongoose;
const reference = (model, required = true) => ({
  type: Schema.Types.ObjectId,
  ref: model,
  required,
});
const options = { timestamps: true, strict: "throw" };
const studentSchema = new Schema(
  {
    usn: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
    },
    name: { type: String, required: true, trim: true },
    rollNumber: { type: String, default: "" },
    email: { type: String, default: "" },
    phone: { type: String, default: "" },
  },
  options,
);
const rosterSchema = new Schema(
  {
    name: { type: String, required: true },
    department: String,
    semester: String,
    section: String,
    academicYear: String,
    studentIds: [reference("Student")],
  },
  options,
);
rosterSchema
  .path("studentIds")
  .validate(
    (ids) => new Set(ids.map(String)).size === ids.length,
    "Duplicate roster members",
  );
const classSchema = new Schema(
  {
    subjectName: { type: String, required: true },
    subjectCode: String,
    department: String,
    semester: String,
    section: String,
    academicYear: String,
    courseType: {
      type: String,
      enum: ["Theory", "Laboratory"],
      required: true,
    },
    description: String,
    color: String,
    rosterId: reference("Roster", false),
    schedulingMode: { type: String, enum: ["target", "range"], required: true },
    startDate: { type: String, required: true },
    endDate: String,
    targetSessionCount: Number,
    weeklyTimetable: [
      { _id: false, dayOfWeek: Number, startTime: String, endTime: String },
    ],
    status: {
      type: String,
      enum: ["active", "archived"],
      default: "active",
      index: true,
    },
    enrollmentRevision: { type: Number, default: 0 },
  },
  options,
);
const enrollmentSchema = new Schema(
  {
    classId: reference("Class"),
    studentId: reference("Student"),
    effectiveFrom: { type: String, required: true },
    effectiveUntil: { type: String, default: null },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
  },
  options,
);
enrollmentSchema.index(
  { classId: 1, studentId: 1, effectiveFrom: 1 },
  { unique: true },
);
const sessionSchema = new Schema(
  {
    classId: reference("Class"),
    scheduleDate: { type: String, required: true, index: true },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ["scheduled", "completed", "cancelled"],
      default: "scheduled",
    },
    sessionType: {
      type: String,
      enum: ["regular", "extra", "compensatory"],
      default: "regular",
    },
    cancelledReason: String,
    originalSchedule: { scheduleDate: String, startAt: Date, endAt: Date },
    holidayOverride: { type: Boolean, default: false },
    attendanceSubmittedAt: Date,
    revision: { type: Number, default: 0 },
    submissionKey: String,
    submissionHash: String,
  },
  options,
);
sessionSchema.index(
  { classId: 1, startAt: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ["scheduled", "completed"] } },
  },
);
const attendanceSchema = new Schema(
  {
    sessionId: reference("Session"),
    enrollmentId: reference("Enrollment"),
    status: { type: String, enum: ["present", "absent"], required: true },
  },
  options,
);
attendanceSchema.index({ sessionId: 1, enrollmentId: 1 }, { unique: true });
const holidaySchema = new Schema(
  {
    name: { type: String, required: true },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    reason: String,
    type: {
      type: String,
      enum: ["holiday", "examination"],
      default: "holiday",
    },
    scope: {
      type: String,
      enum: ["institution", "classes"],
      default: "institution",
    },
    classIds: [reference("Class")],
  },
  options,
);
holidaySchema.index({ startDate: 1, endDate: 1 });

const teacherAccountSchema = new Schema({
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
});

const teacherSessionSchema = new Schema({
  _id: { type: String, required: true },
  email: String,
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

export const Student = mongoose.model("Student", studentSchema);
export const Roster = mongoose.model("Roster", rosterSchema);
export const Class = mongoose.model("Class", classSchema);
export const Enrollment = mongoose.model("Enrollment", enrollmentSchema);
export const Session = mongoose.model("Session", sessionSchema);
export const Attendance = mongoose.model("Attendance", attendanceSchema);
export const Holiday = mongoose.model("Holiday", holidaySchema);
export const TeacherAccount = mongoose.model(
  "TeacherAccount",
  teacherAccountSchema,
);
export const TeacherSession = mongoose.model(
  "TeacherSession",
  teacherSessionSchema,
);

export async function initializeModels() {
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.init()),
  );
}

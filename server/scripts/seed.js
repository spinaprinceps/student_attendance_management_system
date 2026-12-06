import { readFile } from "node:fs/promises";
import mongoose from "mongoose";
import { connectDatabase } from "../src/config/database.js";
import { Class, Session, initializeModels } from "../src/models/index.js";
import { createClass } from "../src/services/classService.js";
import { mapRows, parseCSV } from "../src/services/csvService.js";
import {
  getAttendance,
  saveAttendance,
} from "../src/services/attendanceService.js";
import { dayjs, localDate, weekday } from "../src/utils/dateUtils.js";

const subjectCode = "DEMO-NLP";
const demoClassId = new mongoose.Types.ObjectId("64656d6f2d6e6c702d736565");

async function createDemoClass() {
  const csv = await readFile(
    new URL("../../samples/demo-students.csv", import.meta.url),
  );
  const { headers, rows, mapping } = parseCSV(csv);
  const roster = mapRows(headers, rows, mapping);
  const invalid = roster.find((row) => row.errors.length);
  if (invalid)
    throw new Error(
      `Demo roster row ${invalid.row}: ${invalid.errors.join(", ")}`,
    );

  const today = localDate();
  const weeklyTimetable = [
    { dayOfWeek: 1, startTime: "09:00", endTime: "10:00" },
    { dayOfWeek: 1, startTime: "14:00", endTime: "15:00" },
    { dayOfWeek: 3, startTime: "11:00", endTime: "12:00" },
    { dayOfWeek: 5, startTime: "10:00", endTime: "11:00" },
    { dayOfWeek: 5, startTime: "11:00", endTime: "12:00" },
  ];
  const todayWeekday = weekday(today);
  if (!weeklyTimetable.some((slot) => slot.dayOfWeek === todayWeekday)) {
    weeklyTimetable.push({
      dayOfWeek: todayWeekday,
      startTime: "09:00",
      endTime: "10:00",
    });
  }

  const students = roster.map((row) => row.student);
  for (let roll = students.length + 1; roll <= 60; roll += 1) {
    students.push({
      name: `Demo Student ${roll}`,
      usn: `DEMO${String(roll).padStart(3, "0")}`,
      rollNumber: String(roll),
    });
  }

  try {
    return await createClass(
      {
        subjectName: "Natural Language Processing",
        subjectCode,
        department: "Computer Science",
        semester: "7",
        section: "A",
        academicYear: today.slice(0, 4),
        courseType: "Theory",
        rosterName: "Demonstration section A",
        schedulingMode: "target",
        startDate: dayjs.utc(today).subtract(10, "day").format("YYYY-MM-DD"),
        targetSessionCount: 40,
        weeklyTimetable,
        students,
      },
      { classId: demoClassId },
    );
  } catch (error) {
    // A concurrent seed may have committed the demo while this one was creating it.
    const existing = await Class.findById(demoClassId);
    if (existing) return existing;
    throw error;
  }
}

await connectDatabase();
try {
  await initializeModels();
  const subject =
    (await Class.findOne({ subjectCode })) || (await createDemoClass());
  const past = await Session.find({
    classId: subject._id,
    endAt: { $lte: new Date() },
  })
    .sort({ startAt: 1, _id: 1 })
    .limit(4);

  let marked = 0;
  for (const [index, session] of past.entries()) {
    if (session.status !== "scheduled" || session.revision !== 0) continue;
    const { enrollments, records } = await getAttendance(String(session._id));
    if (records.length || !enrollments.length) continue;
    const roster = enrollments.sort((a, b) =>
      a.studentId.usn.localeCompare(b.studentId.usn),
    );
    await saveAttendance(String(session._id), {
      revision: session.revision,
      submissionKey: `demo-seed-${index}`,
      records: roster.map((item, studentIndex) => ({
        enrollmentId: String(item._id),
        status:
          (studentIndex % 11 === 0 && index < 3) ||
          (studentIndex + index) % 13 === 0
            ? "absent"
            : "present",
      })),
    });
    marked += 1;
  }
  console.log(
    `Demo ready: ${subject.subjectName} (${subject.subjectCode}). Seeded attendance for ${marked} sessions on this run.`,
  );
} finally {
  await mongoose.disconnect();
}

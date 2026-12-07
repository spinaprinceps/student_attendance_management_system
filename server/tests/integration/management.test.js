import { randomBytes } from "node:crypto";
import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { app } from "../../src/app.js";
import { connectDatabase } from "../../src/config/database.js";
import { hashPassword } from "../../src/utils/password.js";
import {
  initializeModels,
  Student,
  Attendance,
  Class,
  Enrollment,
  Session,
} from "../../src/models/index.js";

let database;
let http;
const teacher = {
  email: "teacher@example.com",
  password: randomBytes(18).toString("base64url"),
};
beforeAll(async () => {
  vi.stubEnv("TEACHER_EMAIL", teacher.email);
  vi.stubEnv("TEACHER_PASSWORD_HASH", await hashPassword(teacher.password));
  vi.stubEnv("JWT_SECRET", randomBytes(32).toString("base64url"));
  database = await MongoMemoryReplSet.create({
    binary: { version: "7.0.24" },
    replSet: { count: 1 },
  });
  await connectDatabase(database.getUri());
  await initializeModels();
  http = request.agent(app);
  await http.post("/api/v1/auth/login").send(teacher).expect(200);
}, 60000);
afterAll(async () => {
  await mongoose.disconnect();
  await database?.stop();
  vi.unstubAllEnvs();
});

describe("Real MongoDB management API", () => {
  it("registers a teacher and requires sign-in with the new credentials", async () => {
    const browser = request.agent(app);
    const account = {
      email: "New.Teacher@example.com",
      password: randomBytes(18).toString("base64url"),
    };
    const registration = await browser
      .post("/api/v1/auth/signup")
      .send(account)
      .expect(201);
    expect(registration.body.data).toEqual({
      email: account.email.toLowerCase(),
    });
    await browser.get("/api/v1/auth/session").expect(401);
    await browser
      .post("/api/v1/auth/signup")
      .send({ ...account, email: account.email.toLowerCase() })
      .expect(409);
    await browser.post("/api/v1/auth/signup").send(teacher).expect(409);
    await browser
      .post("/api/v1/auth/login")
      .send({ ...account, password: "incorrect" })
      .expect(401);
    await browser.post("/api/v1/auth/login").send(account).expect(200);
    const session = await browser.get("/api/v1/auth/session").expect(200);
    expect(session.body.data).toEqual(registration.body.data);
    await browser.get("/api/v1/students").expect(200);
    await browser.post("/api/v1/auth/logout").expect(204);
    await browser.get("/api/v1/auth/session").expect(401);
  });

  it("protects data with a teacher session and revokes the JWT on sign-out", async () => {
    const browser = request.agent(app);
    await browser.get("/api/v1/health").expect(200);
    await browser.get("/api/v1/students").expect(401);
    await browser
      .post("/api/v1/students")
      .send({ usn: "SIGNED-OUT", name: "Signed out" })
      .expect(401);
    await browser
      .post("/api/v1/auth/login")
      .send({ ...teacher, password: "incorrect" })
      .expect(401);
    const login = await browser
      .post("/api/v1/auth/login")
      .send(teacher)
      .expect(200);
    const [cookie] = login.headers["set-cookie"];
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(login.body.data).toEqual({ email: teacher.email });
    await browser.get("/api/v1/auth/session").expect(200);
    await browser.get("/api/v1/students").expect(200);
    await browser
      .post("/api/v1/students")
      .set("Origin", "https://example.org")
      .send({ usn: "FOREIGN-ORIGIN", name: "Foreign origin" })
      .expect(403);
    await browser.post("/api/v1/auth/logout").expect(204);
    await browser.get("/api/v1/students").expect(401);
    await request(app)
      .get("/api/v1/students")
      .set("Cookie", cookie.split(";")[0])
      .expect(401);
  });

  it("creates a class atomically, submits and edits attendance, then preserves it on archive", async () => {
    const student = await Student.create({
      usn: "WORKFLOW-01",
      name: "Synthetic student",
    });
    const payload = {
      subjectName: "Natural Language Processing",
      semester: "7",
      section: "A",
      academicYear: "2026–27",
      courseType: "Theory",
      studentIds: [String(student._id)],
      schedulingMode: "target",
      startDate: "2020-01-01",
      targetSessionCount: 2,
      weeklyTimetable: [{ dayOfWeek: 3, startTime: "09:00", endTime: "10:00" }],
    };
    const invalid = await http
      .post("/api/v1/classes")
      .send({ ...payload, sessions: [] });
    expect(invalid.status).toBe(422);
    expect(await Class.countDocuments()).toBe(0);
    const created = await http.post("/api/v1/classes").send(payload);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = created.body.data._id;
    const list = await http.get(`/api/v1/classes/${id}/sessions`);
    expect(list.body.data).toHaveLength(2);
    const [first, second] = list.body.data;
    const path = `/api/v1/sessions/${first._id}/attendance`;
    const roster = await http.get(path);
    const enrollmentId = roster.body.data.enrollments[0]._id;
    const submission = {
      revision: 0,
      submissionKey: "first-save",
      records: [{ enrollmentId, status: "present" }],
    };
    expect(
      (await http.put(path).send({ ...submission, records: [] })).status,
    ).toBe(422);
    expect((await http.put(path).send(submission)).status).toBe(200);
    expect((await http.put(path).send(submission)).body.data.revision).toBe(1);
    expect(
      (
        await http
          .put(path)
          .send({ ...submission, submissionKey: "stale-edit" })
      ).status,
    ).toBe(409);
    const edit = {
      revision: 1,
      submissionKey: "updated-save",
      records: [{ enrollmentId, status: "absent" }],
    };
    expect((await http.put(path).send(edit)).status).toBe(200);
    expect(await Attendance.countDocuments({ sessionId: first._id })).toBe(1);
    const register = await http.get(`/api/v1/classes/${id}/register`);
    expect(register.body.data.rows[0]).toMatchObject({
      marks: ["absent", null],
      percentage: 0,
      conducted: 1,
      compliant: false,
    });
    const analytics = await http
      .get("/api/v1/analytics/overview")
      .query({ classId: id });
    expect(analytics.body.data.overall).toMatchObject({
      percentage: 0,
      conducted: 1,
    });
    expect(analytics.body.data.students[0]).toMatchObject({
      compliant: false,
      required: 6,
    });
    expect((await http.get("/api/v1/dashboard/summary")).status).toBe(200);
    const reportPath = "/api/v1/reports/class/" + id;
    const csv = await http.get(reportPath).query({ format: "csv" });
    expect(csv.text).toContain('"WORKFLOW-01","Synthetic student","A"');
    const spreadsheet = await http
      .get(reportPath)
      .query({ format: "xlsx" })
      .buffer(true)
      .parse((response, callback) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => callback(null, Buffer.concat(chunks)));
      });
    expect(spreadsheet.body.subarray(0, 2).toString()).toBe("PK");
    const pdf = await http.get(reportPath).query({ format: "pdf" });
    expect(pdf.headers["content-type"]).toContain("application/pdf");
    expect(
      (
        await http
          .patch(`/api/v1/sessions/${first._id}/cancel`)
          .send({ revision: 2, reason: "Test" })
      ).status,
    ).toBe(409);
    const rescheduled = await http
      .patch(`/api/v1/sessions/${second._id}/reschedule`)
      .send({
        scheduleDate: "2020-01-09",
        startTime: "09:00",
        endTime: "10:00",
        revision: 0,
      });
    expect(rescheduled.status).toBe(200);
    expect(rescheduled.body.data.originalSchedule.scheduleDate).toBe(
      second.scheduleDate,
    );
    expect(
      (await http.patch(`/api/v1/classes/${id}/archive`).send({})).status,
    ).toBe(409);
    expect(
      (
        await http
          .patch(`/api/v1/classes/${id}/archive`)
          .send({ confirmPending: true })
      ).status,
    ).toBe(200);
    expect((await http.get(path)).body.data.records[0].status).toBe("absent");
    expect(
      (await http.patch(`/api/v1/classes/${id}/restore`).send({})).body.data
        .status,
    ).toBe("active");
    const extra = await http.post("/api/v1/sessions").send({
      classId: id,
      scheduleDate: "2090-01-05",
      startTime: "09:00",
      endTime: "10:00",
      sessionType: "extra",
    });
    expect(extra.status).toBe(201);
    const holiday = {
      name: "Winter recess",
      startDate: "2090-01-05",
      endDate: "2090-01-05",
    };
    const impact = await http
      .post("/api/v1/holidays/impact-preview")
      .send(holiday);
    expect(impact.body.data.map((session) => session._id)).toEqual([
      extra.body.data._id,
    ]);
    expect((await http.post("/api/v1/holidays").send(holiday)).status).toBe(
      409,
    );
    const affected = impact.body.data.map(
      (session) => session._id + "/" + session.revision,
    );
    expect(
      (
        await http
          .post("/api/v1/holidays")
          .send({ ...holiday, action: "cancel", affected })
      ).status,
    ).toBe(201);
    expect(
      (await http.get("/api/v1/sessions/" + extra.body.data._id)).body.data
        .status,
    ).toBe("cancelled");
  });
  it("checks database readiness and validates identifiers", async () => {
    expect((await http.get("/api/v1/health")).status).toBe(200);
    expect((await http.get("/api/v1/students/invalid")).status).toBe(422);
  });
  it("parses BOM and quotes, maps arbitrary columns and imports transactionally", async () => {
    const file = Buffer.from(
      '\ufeffIdentifier,Person,Extra\n001,"Student, One",unused\n002,Student Two,unused',
    );
    const parsed = await http
      .post("/api/v1/students/import/preview")
      .attach("file", file, "students.csv");
    expect(parsed.status).toBe(200);
    const input = {
      ...parsed.body.data,
      mapping: { usn: "Identifier", name: "Person" },
      rosterName: "Test roster",
    };
    const preview = await http
      .post("/api/v1/students/import/preview")
      .send(input);
    expect(preview.body.data.validCount).toBe(2);
    const imported = await http
      .post("/api/v1/students/import/confirm")
      .send(input);
    expect(imported.status).toBe(200);
    expect(imported.body.data.imported).toBe(2);
    expect(imported.body.data.roster.studentIds).toHaveLength(2);
    expect(
      await Student.countDocuments({ usn: { $in: ["001", "002", "003"] } }),
    ).toBe(2);
    const repeated = await http
      .post("/api/v1/students/import/confirm")
      .send({ ...input, rosterName: undefined });
    expect(repeated.body.data.reused).toBe(2);
    expect(
      await Student.countDocuments({ usn: { $in: ["001", "002", "003"] } }),
    ).toBe(2);
    expect((await Student.findOne({ usn: "001" })).name).toBe("Student, One");
  });
  it("reports duplicate and conflicting rows without silently changing students", async () => {
    const input = {
      headers: ["id", "name"],
      mapping: { usn: "id", name: "name" },
      rows: [
        ["001", "Different Person"],
        ["003", "Three"],
        ["003", "Three"],
        ["004", ""],
      ],
    };
    const preview = await http
      .post("/api/v1/students/import/preview")
      .send(input);
    expect(preview.body.data.invalidCount).toBe(3);
    const refused = await http
      .post("/api/v1/students/import/confirm")
      .send(input);
    expect(refused.status).toBe(422);
    expect(
      await Student.countDocuments({ usn: { $in: ["001", "002", "003"] } }),
    ).toBe(2);
    const imported = await http
      .post("/api/v1/students/import/confirm")
      .send({ ...input, validOnly: true });
    expect(imported.body.data.imported).toBe(1);
    expect(imported.body.data.skipped).toBe(3);
  });
  it("supports manual editing, search and roster reuse without duplicate identities", async () => {
    const added = await http
      .post("/api/v1/students")
      .send({ usn: " abc ", name: "Test Person" });
    expect(added.body.data.usn).toBe("ABC");
    const id = added.body.data._id;
    expect(
      (
        await http
          .post("/api/v1/students")
          .send({ usn: "ABC", name: "Duplicate" })
      ).status,
    ).toBe(409);
    expect(
      (
        await http
          .patch(`/api/v1/students/${id}`)
          .send({ usn: "ABC", name: "Updated Person" })
      ).status,
    ).toBe(200);
    const found = await http
      .get("/api/v1/students")
      .query({ search: "Updated" });
    expect(found.body.data.items).toHaveLength(1);
    const roster = await http
      .post("/api/v1/rosters")
      .send({ name: "Reusable group", studentIds: [id] });
    expect(roster.status).toBe(200);
    expect(
      (await http.get(`/api/v1/rosters/${roster.body.data._id}`)).body.data
        .studentIds[0].name,
    ).toBe("Updated Person");
  });

  it("filters students strictly below 85% before pagination", async () => {
    const students = await Student.create([
      { usn: "FLAG-01", name: "Threshold learner" },
      { usn: "FLAG-02", name: "Unmarked learner" },
      { usn: "FLAG-03", name: "Below threshold learner" },
    ]);
    const created = await http.post("/api/v1/classes").send({
      subjectName: "Attendance flags",
      semester: "1",
      section: "A",
      academicYear: "2018",
      courseType: "Theory",
      studentIds: students.map((student) => String(student._id)),
      schedulingMode: "target",
      startDate: "2018-01-01",
      targetSessionCount: 21,
      weeklyTimetable: [{ dayOfWeek: 1, startTime: "09:00", endTime: "10:00" }],
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const classId = created.body.data._id;
    const [sessions, enrollments] = await Promise.all([
      Session.find({ classId }).sort({ startAt: 1 }).lean(),
      Enrollment.find({ classId }).lean(),
    ]);
    const completed = sessions.slice(0, 20);
    const cancelled = sessions[20];
    const [atThreshold, , belowThreshold] = students.map(
      (student) =>
        enrollments.find((item) => item.studentId.equals(student._id))._id,
    );
    await Promise.all([
      Session.updateMany(
        { _id: { $in: completed.map((item) => item._id) } },
        { status: "completed" },
      ),
      Session.updateOne({ _id: cancelled._id }, { status: "cancelled" }),
      Attendance.insertMany([
        ...completed.flatMap(({ _id }, index) => [
          {
            sessionId: _id,
            enrollmentId: atThreshold,
            status: index < 17 ? "present" : "absent",
          },
          {
            sessionId: _id,
            enrollmentId: belowThreshold,
            status: index < 16 ? "present" : "absent",
          },
        ]),
        {
          sessionId: cancelled._id,
          enrollmentId: atThreshold,
          status: "absent",
        },
      ]),
    ]);

    const all = await http.get("/api/v1/students").query({ search: "FLAG-" });
    expect(all.body.data.items.map((item) => item.attendance)).toEqual([
      { percentage: 85, compliant: true },
      null,
      { percentage: 80, compliant: false },
    ]);
    const flagged = await http.get("/api/v1/students").query({
      search: "FLAG-",
      attendance: "below85",
      limit: 1,
    });
    expect(flagged.body.data.total).toBe(1);
    expect(flagged.body.data.items.map((item) => item.usn)).toEqual([
      "FLAG-03",
    ]);
  });
});

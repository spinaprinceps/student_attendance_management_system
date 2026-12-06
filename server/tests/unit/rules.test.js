import { describe, it, expect } from "vitest";
import {
  generateSchedule,
  findConflicts,
} from "../../src/services/scheduleService.js";
import {
  attendanceMetrics,
  eligible,
} from "../../src/utils/attendanceUtils.js";
import { localInstant, localDate } from "../../src/utils/dateUtils.js";

const config = {
  schedulingMode: "target",
  startDate: "2026-12-01",
  targetSessionCount: 40,
  weeklyTimetable: [
    { dayOfWeek: 1, startTime: "09:00", endTime: "10:00" },
    { dayOfWeek: 1, startTime: "14:00", endTime: "15:00" },
    { dayOfWeek: 3, startTime: "11:00", endTime: "12:00" },
    { dayOfWeek: 5, startTime: "10:00", endTime: "11:00" },
    { dayOfWeek: 5, startTime: "11:00", endTime: "12:00" },
  ],
};
describe("Scheduling", () => {
  it("generates 40 sessions, keeping separate adjacent periods and skipping holidays", () => {
    const result = generateSchedule(config, [
      {
        name: "Break",
        startDate: "2026-12-04",
        endDate: "2026-12-04",
        scope: "institution",
      },
    ]);
    expect(result.sessions).toHaveLength(40);
    expect(
      result.sessions.filter(
        (session) => session.scheduleDate === "2026-12-07",
      ),
    ).toHaveLength(2);
    expect(
      result.sessions.some((session) => session.scheduleDate === "2026-12-04"),
    ).toBe(false);
    expect(result.conflicts).toEqual([]);
  });
  it("includes both range boundaries", () => {
    const result = generateSchedule({
      ...config,
      schedulingMode: "range",
      startDate: "2026-12-07",
      endDate: "2026-12-11",
    });
    expect(result.sessions).toHaveLength(5);
  });
  it("rejects duplicate and invalid timetable entries", () => {
    expect(() =>
      generateSchedule({
        ...config,
        weeklyTimetable: [config.weeklyTimetable[0], config.weeklyTimetable[0]],
      }),
    ).toThrow("Duplicate");
    expect(() =>
      generateSchedule({ ...config, weeklyTimetable: [] }),
    ).toThrow();
    expect(() =>
      generateSchedule({
        ...config,
        schedulingMode: "range",
        endDate: "2026-11-01",
      }),
    ).toThrow();
  });
  it("detects overlaps while permitting adjacent sessions", () => {
    const sessions = generateSchedule(config).sessions;
    expect(findConflicts(sessions, [sessions[0]])).toHaveLength(1);
  });
  it("preserves local dates at the UTC day boundary", () => {
    const instant = localInstant("2026-12-01", "00:15");
    expect(instant.toISOString()).toBe("2026-11-30T18:45:00.000Z");
    expect(localDate(instant)).toBe("2026-12-01");
    const { sessions } = generateSchedule({
      ...config,
      targetSessionCount: 1,
      weeklyTimetable: [{ dayOfWeek: 2, startTime: "23:00", endTime: "00:00" }],
    });
    expect(sessions[0].scheduleDate).toBe("2026-12-01");
    expect(localDate(sessions[0].endAt)).toBe("2026-12-02");
    expect(sessions[0].endAt - sessions[0].startAt).toBe(3600000);
  });
});
describe("Attendance calculations", () => {
  it("uses exact integer comparisons at 85 percent", () => {
    expect(attendanceMetrics(17, 20, 10)).toMatchObject({
      percentage: 85,
      compliant: true,
      required: 0,
      safeAbsences: 0,
    });
  });
  it("computes the minimum recovery and impossibility", () => {
    expect(attendanceMetrics(20, 25, 8)).toMatchObject({
      required: 9,
      canReach: false,
    });
    expect(attendanceMetrics(20, 25, 9).canReach).toBe(true);
  });
  it("handles zero sessions, all absent and all present", () => {
    expect(attendanceMetrics(0, 0)).toMatchObject({
      percentage: null,
      compliant: null,
      safeAbsences: null,
    });
    expect(attendanceMetrics(0, 20).percentage).toBe(0);
    expect(attendanceMetrics(20, 20, 2).safeAbsences).toBe(2);
  });
  it("uses effective enrollment boundaries", () => {
    const enrollment = {
      effectiveFrom: "2026-12-05",
      effectiveUntil: "2026-12-10",
    };
    expect(eligible(enrollment, "2026-12-04")).toBe(false);
    expect(eligible(enrollment, "2026-12-10")).toBe(true);
    expect(eligible(enrollment, "2026-12-11")).toBe(false);
  });
});

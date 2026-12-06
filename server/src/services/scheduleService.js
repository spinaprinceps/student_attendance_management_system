import { scheduleSchema } from "../validators/schemas.js";
import {
  localInstant,
  localSessionEnd,
  nextDate,
  weekday,
} from "../utils/dateUtils.js";
import { ApiError } from "../utils/ApiError.js";

export function holidayApplies(holiday, date, classId) {
  return (
    holiday.startDate <= date &&
    holiday.endDate >= date &&
    (holiday.scope === "institution" ||
      holiday.classIds?.some((id) => String(id) === String(classId)))
  );
}

export function overlaps(left, right) {
  return (
    new Date(left.startAt) < new Date(right.endAt) &&
    new Date(right.startAt) < new Date(left.endAt)
  );
}

export function findConflicts(sessions, existing = []) {
  const conflicts = [];
  for (let index = 0; index < sessions.length; index += 1) {
    for (const other of [...sessions.slice(index + 1), ...existing]) {
      if (other.status !== "cancelled" && overlaps(sessions[index], other)) {
        conflicts.push({ session: sessions[index], other });
      }
    }
  }
  return conflicts;
}

export function generateSchedule(input, holidays = [], existing = []) {
  const config = scheduleSchema.parse(input);
  const slots = [...config.weeklyTimetable].sort((left, right) =>
    left.startTime.localeCompare(right.startTime),
  );
  const keys = slots.map((slot) => `${slot.dayOfWeek}/${slot.startTime}`);
  if (new Set(keys).size !== keys.length)
    throw new ApiError(422, "Duplicate timetable slots");
  const sessions = [];
  const excludedHolidays = [];
  let date = config.startDate;
  for (let day = 0; day < 3660; day += 1, date = nextDate(date)) {
    if (config.schedulingMode === "range" && date > config.endDate) break;
    const daySlots = slots.filter((slot) => slot.dayOfWeek === weekday(date));
    const holiday = holidays.find((item) =>
      holidayApplies(item, date, config.classId),
    );
    if (holiday && daySlots.length)
      excludedHolidays.push({ date, name: holiday.name });
    if (holiday) continue;
    for (const slot of daySlots) {
      sessions.push({
        scheduleDate: date,
        startAt: localInstant(date, slot.startTime),
        endAt: localSessionEnd(date, slot.endTime),
        sessionType: "regular",
        status: "scheduled",
      });
      if (
        config.schedulingMode === "target" &&
        sessions.length === config.targetSessionCount
      )
        break;
    }
    if (
      config.schedulingMode === "target" &&
      sessions.length === config.targetSessionCount
    )
      break;
    if (sessions.length > 1000)
      throw new ApiError(422, "Schedule exceeds 1000 sessions");
  }
  if (!sessions.length)
    throw new ApiError(422, "This timetable produces no valid sessions");
  if (
    config.schedulingMode === "target" &&
    sessions.length !== config.targetSessionCount
  )
    throw new ApiError(422, "Target cannot be reached within ten years");
  if (config.schedulingMode === "range" && date <= config.endDate)
    throw new ApiError(422, "Date range exceeds ten years");
  return {
    sessions,
    excludedHolidays,
    conflicts: findConflicts(sessions, existing),
    firstDate: sessions[0].scheduleDate,
    lastDate: sessions.at(-1).scheduleDate,
  };
}

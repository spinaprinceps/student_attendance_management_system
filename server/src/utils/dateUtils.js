import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import customParseFormat from "dayjs/plugin/customParseFormat.js";
import { env } from "../config/env.js";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);

export const isDate = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  dayjs(value, "YYYY-MM-DD", true).isValid();
export const localInstant = (date, time) =>
  dayjs.tz(`${date} ${time}`, "YYYY-MM-DD HH:mm", env.timezone).toDate();
export const localDate = (instant = new Date()) =>
  dayjs(instant).tz(env.timezone).format("YYYY-MM-DD");
export const nextDate = (date) =>
  dayjs.utc(date).add(1, "day").format("YYYY-MM-DD");
export const localSessionEnd = (date, time) =>
  time === "00:00"
    ? localInstant(nextDate(date), time)
    : localInstant(date, time);
export const weekday = (date) => dayjs.utc(date).day();
export { dayjs };

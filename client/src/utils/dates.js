import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);
export const academicTime = (value) => dayjs(value).tz("Asia/Kolkata");
export const today = () => academicTime().format("YYYY-MM-DD");
export const sessionTime = (value) => academicTime(value).format("HH:mm");

import "dotenv/config";

export const env = {
  port: Number(process.env.PORT || 5000),
  host: process.env.HOST || "127.0.0.1",
  mongoUri:
    process.env.MONGODB_URI ||
    "mongodb://127.0.0.1:27017/attendance_management?replicaSet=rs0",
  origins: (
    process.env.CLIENT_URL ||
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
  )
    .split(",")
    .map((origin) => origin.trim()),
  timezone: process.env.APP_TIMEZONE || "Asia/Kolkata",
};

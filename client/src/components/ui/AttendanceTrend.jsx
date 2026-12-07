import { useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export function AttendanceTrend({ daily, monthly }) {
  const [interval, setInterval] = useState("daily");
  const points = interval === "daily" ? daily : monthly;
  return (
    <section className="panel min-w-0">
      <div className="flex justify-between gap-2">
        <h2>Attendance trend</h2>
        <select
          aria-label="Trend interval"
          value={interval}
          onChange={(event) => setInterval(event.target.value)}
        >
          <option value="daily">Daily</option>
          <option value="monthly">Monthly</option>
        </select>
      </div>
      {points.length ? (
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={points}>
            <CartesianGrid strokeDasharray="4 4" />
            <XAxis dataKey="label" />
            <YAxis domain={[0, 100]} unit="%" />
            <Tooltip formatter={(value) => `${value.toFixed(2)}%`} />
            <Line
              dataKey="percentage"
              name="Attendance"
              stroke="#6366f1"
              strokeWidth={2}
            />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="muted mt-4">No completed attendance in this period.</p>
      )}
    </section>
  );
}

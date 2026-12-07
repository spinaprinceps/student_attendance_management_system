import { useOutletContext, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AttendanceTrend } from "../components/ui/AttendanceTrend";
import { ErrorState, Loading } from "../components/ui/Feedback";
import { getData } from "../services/api";
import { ClassSettings } from "./Classes";

export default function ClassOverview() {
  const { id } = useParams();
  const subject = useOutletContext();
  const query = useQuery({
    queryKey: ["analytics", "class", id],
    queryFn: () => getData(`/analytics/classes/${id}`),
  });
  if (query.isPending) return <Loading />;
  if (query.isError)
    return <ErrorState error={query.error} retry={query.refetch} />;

  const { classStats, daily, monthly, overall, students } = query.data;
  const stats = classStats[0];
  const shortages = students.filter((row) => row.compliant === false);
  const distribution = [
    {
      label: "At or above 85%",
      count: stats.compliantCount,
      color: "bg-emerald-600",
    },
    { label: "Below 85%", count: shortages.length, color: "bg-red-600" },
    {
      label: "No recorded attendance",
      count: stats.studentCount - stats.compliantCount - shortages.length,
      color: "bg-slate-400",
    },
  ];

  return (
    <div className="space-y-4">
      <section className="panel">
        <h2>Class overview</h2>
        {subject.description && (
          <p className="muted mt-2">{subject.description}</p>
        )}
        <p className="muted mt-2">
          {stats.studentCount} students · {stats.completed} completed sessions ·{" "}
          {stats.remaining} scheduled
        </p>
        <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
          <div>
            <dt className="muted">Overall attendance</dt>
            <dd className="text-xl font-semibold">
              {overall.percentage === null
                ? "—"
                : `${overall.percentage.toFixed(2)}%`}
            </dd>
          </div>
          <div>
            <dt className="muted">Students below 85%</dt>
            <dd className="text-xl font-semibold">{shortages.length}</dd>
          </div>
        </dl>
      </section>
      <div className="grid gap-4 xl:grid-cols-2">
        <AttendanceTrend daily={daily} monthly={monthly} />
        <section className="panel">
          <h2>Attendance distribution</h2>
          <ul className="mt-4 space-y-4">
            {distribution.map(({ label, count, color }) => (
              <li key={label}>
                <div className="mb-1 flex justify-between gap-2">
                  <span>{label}</span>
                  <span>{count}</span>
                </div>
                <div
                  className="h-2 overflow-hidden rounded bg-slate-200 dark:bg-slate-700"
                  aria-hidden="true"
                >
                  <div
                    className={`h-full rounded ${color}`}
                    style={{
                      width: `${stats.studentCount ? (count / stats.studentCount) * 100 : 0}%`,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {shortages.length > 0 && (
        <details className="panel">
          <summary className="cursor-pointer font-semibold">
            Attendance shortages ({shortages.length})
          </summary>
          <ul className="mt-3 space-y-2">
            {shortages.map((row) => (
              <li key={row.student._id}>
                {row.student.name} · {row.percentage.toFixed(2)}% ·{" "}
                {row.canReach
                  ? `Attend the next ${row.required} eligible sessions`
                  : "85% cannot be reached with the current schedule"}
              </li>
            ))}
          </ul>
        </details>
      )}
      <ClassSettings subject={subject} pending={stats.remaining} />
    </div>
  );
}

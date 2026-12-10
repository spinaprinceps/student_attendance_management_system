import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  BookOpen,
  Users,
  CalendarDays,
  ClipboardCheck,
  ChartNoAxesCombined,
  TriangleAlert,
  Plus,
} from "lucide-react";
import { getData } from "../services/api";
import { Loading, ErrorState, EmptyState } from "../components/ui/Feedback";
import { SessionList } from "./DailyAttendance";
import { today } from "../utils/dates";

export default function Dashboard() {
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => getData("/dashboard/summary"),
  });
  const data = query.data;
  const cards = data
    ? [
        ["Active classes", data.classStats.length, BookOpen],
        ["Unique students", data.uniqueStudents, Users],
        [
          "Sessions today",
          data.schedule.filter((item) => item.status !== "cancelled").length,
          CalendarDays,
        ],
        [
          "Pending today",
          data.overdue.filter((item) => item.scheduleDate === today()).length,
          ClipboardCheck,
        ],
        ["Sessions conducted", data.totalSessions, ClipboardCheck],
        [
          "Overall attendance",
          data.overall.percentage === null
            ? "N/A"
            : data.overall.percentage.toFixed(1) + "%",
          ChartNoAxesCombined,
        ],
        ["Students below 85%", data.shortages.length, TriangleAlert],
      ]
    : [];
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">
            Review attendance and see what needs your attention.
          </p>
        </div>
        <Link className="button" to="/teacher/classes/new">
          <Plus size={16} />
          Create class
        </Link>
      </header>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} retry={query.refetch} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map(([label, value, Icon]) => (
              <div className="panel" key={label}>
                <div className="mb-3 flex items-center justify-between">
                  <p className="muted">{label}</p>
                  <Icon size={17} className="text-indigo-500" />
                </div>
                <strong className="text-2xl">{value}</strong>
              </div>
            ))}
          </div>
          <div className="mt-7 grid gap-6 xl:grid-cols-[2fr_1fr]">
            <section>
              <h2 className="mb-3">Today’s schedule</h2>
              <SessionList sessions={data.schedule} />
            </section>
            <section className="panel space-y-3">
              <h2>Attention required</h2>
              <Link className="block" to="/teacher/attendance">
                {data.overdue.length} overdue attendance submissions
              </Link>
              <Link className="block" to="/teacher/analytics">
                {data.shortages.length} students below 85%
              </Link>
              <Link className="block" to="/teacher/calendar">
                {data.holidays.length} calendar events in the next 30 days
              </Link>
              <Link className="block" to="/teacher/calendar">
                {data.conflicts.length} scheduling conflicts in the next 30 days
              </Link>
              <Link className="block" to="/teacher/classes">
                {
                  data.classStats.filter(
                    (item) => item.remaining > 0 && item.remaining <= 3,
                  ).length
                }{" "}
                classes nearing completion
              </Link>
            </section>
          </div>
          <section className="mt-7">
            <h2 className="mb-3">My classes</h2>
            {!data.classStats.length ? (
              <EmptyState
                title="No active classes"
                description="Create a class to set up a roster and schedule."
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {data.classStats.map((item) => (
                  <Link
                    className="panel block"
                    to={"/teacher/classes/" + item._id}
                    key={item._id}
                  >
                    <h2>{item.subjectName}</h2>
                    <p className="muted">
                      {item.subjectCode} · Semester {item.semester} ·{" "}
                      {item.section}
                    </p>
                    <p className="mt-3 text-sm">
                      {item.studentCount} students · {item.completed}/
                      {item.planned} sessions conducted · {item.upcoming}{" "}
                      upcoming
                    </p>
                    <progress
                      className="w-full accent-indigo-600"
                      aria-label="Conducted sessions"
                      value={item.completed}
                      max={item.planned || 1}
                    />
                    <p className="muted">
                      Average student attendance{" "}
                      {item.averageStudentAttendance === null
                        ? "N/A"
                        : item.averageStudentAttendance.toFixed(1) + "%"}{" "}
                      · {item.shortageCount} below 85%
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}

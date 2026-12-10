import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays } from "lucide-react";
import { Link } from "react-router-dom";
import { getData } from "../services/api";
import { academicTime, sessionTime, today } from "../utils/dates";
import { EmptyState, ErrorState, Loading } from "../components/ui/Feedback";

export function SessionList({
  sessions,
  emptyTitle = "No sessions on this date",
}) {
  if (!sessions.length) return <EmptyState title={emptyTitle} />;
  return (
    <div className="divide-y divide-slate-200 dark:divide-slate-700">
      {sessions.map((session) => (
        <article
          className="panel flex flex-wrap items-center justify-between gap-4"
          key={session._id}
        >
          <div>
            <h2>{session.subject.subjectName}</h2>
            <p className="muted">
              {session.subject.subjectCode} · {session.subject.semester}{" "}
              {session.subject.section} · {session.studentCount} students
            </p>
          </div>
          <div>
            <p>
              {session.scheduleDate} · {sessionTime(session.startAt)}–
              {sessionTime(session.endAt)}
            </p>
            <p className="muted capitalize">{session.displayStatus}</p>
          </div>
          {["attendance pending", "in progress", "completed"].includes(
            session.displayStatus,
          ) && (
            <Link
              className="button secondary"
              to={`/teacher/attendance/${session._id}`}
            >
              {session.status === "completed"
                ? "View attendance"
                : "Mark attendance"}
            </Link>
          )}
        </article>
      ))}
    </div>
  );
}

export default function DailyAttendance() {
  const [date, setDate] = useState(today);
  const query = useQuery({
    queryKey: ["sessions", date],
    queryFn: () => getData("/sessions", { date }),
  });
  const overdue = useQuery({
    queryKey: ["sessions", "overdue"],
    queryFn: () =>
      getData("/sessions", {
        to: academicTime().subtract(1, "day").format("YYYY-MM-DD"),
        status: "scheduled",
      }),
  });
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Daily attendance</h1>
          <p className="muted">
            Open a session to record or review attendance.
          </p>
        </div>
      </header>
      <div className="panel mb-4 flex flex-wrap items-center gap-3">
        <CalendarDays size={18} />
        <label htmlFor="session-date">Session date</label>
        <input
          id="session-date"
          type="date"
          value={date}
          onChange={(event) =>
            event.target.value && setDate(event.target.value)
          }
        />
        <button className="button secondary" onClick={() => setDate(today())}>
          Today
        </button>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} retry={query.refetch} />
      ) : (
        <SessionList sessions={query.data} />
      )}
      {overdue.isError && (
        <ErrorState error={overdue.error} retry={overdue.refetch} />
      )}
      {!!overdue.data?.length && (
        <section className="mt-8">
          <h2 className="mb-3">Overdue attendance</h2>
          <SessionList sessions={overdue.data} />
        </section>
      )}
    </>
  );
}

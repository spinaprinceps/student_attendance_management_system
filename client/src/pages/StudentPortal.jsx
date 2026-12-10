import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronDown, Clock3 } from "lucide-react";
import { EmptyState, ErrorState, Loading } from "../components/ui/Feedback";
import { getData } from "../services/api";
import { sessionTime } from "../utils/dates";

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const dateLabel = (date) => dateFormat.format(new Date(date));

function SubjectAttendance({ subject }) {
  return (
    <section className="panel space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2>{subject.subjectName}</h2>
          <p className="muted">
            {[
              subject.subjectCode,
              subject.section && "Section " + subject.section,
              subject.status === "archived" && "Archived",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-semibold tabular-nums">
            {subject.percentage === null
              ? "N/A"
              : subject.percentage.toFixed(2) + "%"}
          </p>
          <p
            className={
              subject.compliant === false
                ? "text-sm font-medium text-red-700 dark:text-red-300"
                : "muted text-sm"
            }
          >
            {subject.compliant === null
              ? "No attendance recorded"
              : subject.compliant
                ? "Meets 85% minimum"
                : "Below 85%"}
          </p>
        </div>
      </div>
      {subject.conducted > 0 && (
        <p className="muted text-sm">
          {subject.present} present · {subject.absent} absent ·{" "}
          {subject.conducted} recorded
        </p>
      )}
      {subject.compliant === false && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          {subject.canReach
            ? "Attend the next " +
              subject.required +
              (subject.required === 1 ? " session" : " sessions") +
              " to reach 85%."
            : "Reaching 85% would take " +
              subject.required +
              " consecutive attended sessions. " +
              subject.remaining +
              " remain on the timetable."}
        </p>
      )}
      {!!subject.history.length && (
        <details className="border-t border-slate-200 pt-3 dark:border-slate-700">
          <summary className="flex cursor-pointer items-center gap-2 font-medium">
            <ChevronDown size={16} aria-hidden="true" /> Attendance history
          </summary>
          <ul className="mt-2 max-h-80 divide-y divide-slate-200 overflow-auto dark:divide-slate-700">
            {subject.history.map((session) => (
              <li
                key={session._id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <span>
                  {dateLabel(session.scheduleDate)} ·{" "}
                  {sessionTime(session.startAt)}
                </span>
                <span className="capitalize">{session.mark || "Unmarked"}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function Timetable({ timetable, subjects }) {
  if (!timetable.length)
    return (
      <EmptyState
        title="No upcoming sessions"
        description="Scheduled classes will appear here."
      />
    );
  const subjectById = new Map(subjects.map((item) => [item._id, item]));
  const byDate = new Map();
  for (const session of timetable) {
    const day = byDate.get(session.scheduleDate) || [];
    day.push(session);
    byDate.set(session.scheduleDate, day);
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {[...byDate].map(([date, sessions]) => (
        <section className="panel" key={date}>
          <h2 className="flex items-center gap-2">
            <CalendarDays size={18} aria-hidden="true" /> {dateLabel(date)}
          </h2>
          <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-700">
            {sessions.map((item) => (
              <li
                key={item._id}
                className="flex flex-wrap justify-between gap-2 py-2"
              >
                <span>{subjectById.get(item.classId).subjectName}</span>
                <span className="muted flex items-center gap-1 text-sm">
                  <Clock3 size={14} aria-hidden="true" />{" "}
                  {sessionTime(item.startAt)}–{sessionTime(item.endAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default function StudentPortal({ view = "attendance" }) {
  const [belowOnly, setBelowOnly] = useState(false);
  const query = useQuery({
    queryKey: ["student-overview"],
    queryFn: () => getData("/student/overview"),
    staleTime: 0,
  });
  const timetable = view === "timetable";
  const subjects = query.data?.subjects || [];
  const visible = belowOnly
    ? subjects.filter((item) => item.compliant === false)
    : subjects;
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>{timetable ? "My timetable" : "My attendance"}</h1>
          {query.data && (
            <p className="muted">
              {query.data.student.name} · {query.data.student.usn}
            </p>
          )}
        </div>
        {!timetable && !!subjects.length && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={belowOnly}
              onChange={(event) => setBelowOnly(event.target.checked)}
            />
            Below 85% only
          </label>
        )}
      </header>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} retry={query.refetch} />
      ) : timetable ? (
        <Timetable timetable={query.data.timetable} subjects={subjects} />
      ) : !visible.length ? (
        <EmptyState
          title={belowOnly ? "No subjects below 85%" : "No subjects yet"}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {visible.map((subject) => (
            <SubjectAttendance key={subject._id} subject={subject} />
          ))}
        </div>
      )}
    </>
  );
}

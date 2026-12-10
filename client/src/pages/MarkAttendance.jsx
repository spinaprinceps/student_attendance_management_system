import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useBlocker, useParams } from "react-router-dom";
import { errorMessage, getData, writeData } from "../services/api";
import { sessionTime } from "../utils/dates";
import { ErrorState, Loading } from "../components/ui/Feedback";

export function AttendanceForm({ data, onSaved }) {
  const { session, subject, enrollments, records } = data;
  const [marks, setMarks] = useState(() =>
    Object.fromEntries(
      records.map((record) => [record.enrollmentId, record.status]),
    ),
  );
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [search, setSearch] = useState("");
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(session.revision);
  const blocker = useBlocker(dirty);
  const available =
    session.status !== "cancelled" && new Date(session.startAt) <= new Date();
  const present = enrollments.filter(
    (item) => marks[item._id] === "present",
  ).length;
  const absent = enrollments.filter(
    (item) => marks[item._id] === "absent",
  ).length;
  const unmarked = enrollments.length - present - absent;
  const save = useMutation({
    mutationFn: () =>
      writeData("put", `/sessions/${session._id}/attendance`, {
        revision,
        submissionKey: key,
        records: enrollments.map((item) => ({
          enrollmentId: item._id,
          status: marks[item._id],
        })),
      }),
    onSuccess: (saved) => {
      setRevision(saved.revision);
      setDirty(false);
      setNotice("Attendance saved");
      onSaved();
    },
  });
  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function change(next) {
    setMarks(next);
    setKey(crypto.randomUUID());
    setDirty(true);
    setNotice("");
  }
  const bulk = (status) =>
    change(
      status
        ? Object.fromEntries(enrollments.map((item) => [item._id, status]))
        : {},
    );
  const shown = enrollments.filter(({ studentId }) =>
    `${studentId.usn} ${studentId.name}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <Link to="/teacher/attendance" className="muted">
            ← Daily attendance
          </Link>
          <h1>{subject.subjectName}</h1>
          <p className="muted">
            {session.scheduleDate} · {sessionTime(session.startAt)}–
            {sessionTime(session.endAt)}
          </p>
        </div>
      </div>
      {blocker.state === "blocked" && (
        <section className="panel mb-4" role="alert">
          <h2>Unsaved attendance</h2>
          <p className="muted mb-3">
            Save attendance before leaving, or discard your changes.
          </p>
          <button
            className="button secondary mr-2"
            onClick={() => blocker.reset()}
          >
            Keep editing
          </button>
          <button
            className="button secondary"
            onClick={() => blocker.proceed()}
          >
            Discard changes
          </button>
        </section>
      )}
      <div className="panel mb-4">
        <p aria-live="polite">
          {enrollments.length} eligible · {present} present · {absent} absent ·{" "}
          {unmarked} unmarked
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            className="button secondary"
            disabled={!available || save.isPending}
            onClick={() => bulk("present")}
          >
            Mark all present
          </button>
          <button
            className="button secondary"
            disabled={!available || save.isPending}
            onClick={() => bulk("absent")}
          >
            Mark all absent
          </button>
          <button
            className="button secondary"
            disabled={!available || save.isPending}
            onClick={() => bulk()}
          >
            Clear selections
          </button>
        </div>
        {!available && (
          <p className="muted mt-3">
            {session.status === "cancelled"
              ? "This session was cancelled."
              : "Attendance opens when the session begins."}
          </p>
        )}
      </div>
      <section className="panel">
        <label className="block mb-3">
          Find a student{" "}
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <ul className="divide-y divide-slate-200 dark:divide-slate-700">
          {shown.map(({ _id, studentId }) => (
            <li
              key={_id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <p>{studentId.name}</p>
                <p className="muted">{studentId.usn}</p>
              </div>
              <div className="flex gap-2">
                {["present", "absent"].map((status) => (
                  <button
                    key={status}
                    className={`button capitalize ${marks[_id] === status ? "" : "secondary"}`}
                    aria-label={`${studentId.name} ${status}`}
                    aria-pressed={marks[_id] === status}
                    disabled={!available || save.isPending}
                    onClick={() => change({ ...marks, [_id]: status })}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
        {!shown.length && <p className="muted my-4">No students match.</p>}
        {save.isError && (
          <p role="alert" className="my-3 text-red-600">
            {errorMessage(save.error)}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="my-3 text-emerald-700 dark:text-emerald-400"
          >
            {notice}
          </p>
        )}
        <button
          className="button mt-4"
          disabled={
            !available ||
            !!unmarked ||
            save.isPending ||
            (!dirty && session.status === "completed")
          }
          onClick={() => save.mutate()}
        >
          {save.isPending ? "Saving…" : "Save attendance"}
        </button>
      </section>
    </>
  );
}

export default function MarkAttendance() {
  const { sessionId } = useParams();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["attendance", sessionId],
    queryFn: () => getData(`/sessions/${sessionId}/attendance`),
  });
  if (query.isPending) return <Loading />;
  if (query.isError)
    return <ErrorState error={query.error} retry={query.refetch} />;
  return (
    <AttendanceForm
      key={sessionId}
      data={query.data}
      onSaved={() => client.invalidateQueries()}
    />
  );
}

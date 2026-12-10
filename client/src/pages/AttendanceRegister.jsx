import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getData, writeData } from "../services/api";
import { sessionTime } from "../utils/dates";
import { ErrorState, Loading } from "../components/ui/Feedback";

function EditStudentMark({ row, sessions, onClose, onSaved }) {
  const client = useQueryClient();
  const options = sessions.flatMap((session, index) =>
    session.status === "completed" && row.marks[index]
      ? [{ session, mark: row.marks[index] }]
      : [],
  );
  const [sessionId, setSessionId] = useState(options.at(-1).session._id);
  const [change, setChange] = useState(null);
  const selected =
    options.find(({ session }) => session._id === sessionId) || options.at(-1);
  const save = useMutation({
    mutationFn: async ({ session, status, revision }) => {
      const path = `/sessions/${session._id}/attendance`;
      const attendance = await getData(path);
      const enrollment = attendance.enrollments.find(
        (item) => item.studentId._id === row.student._id,
      );
      if (
        attendance.session.revision !== revision ||
        !enrollment ||
        !attendance.records.some(
          (record) => record.enrollmentId === enrollment._id,
        )
      ) {
        throw new Error(
          "Attendance changed. Cancel and reopen this student's edit to load the latest marks.",
        );
      }
      const currentMarks = new Map(
        attendance.records.map((record) => [
          record.enrollmentId,
          record.status,
        ]),
      );
      currentMarks.set(enrollment._id, status);
      return writeData("put", path, {
        revision,
        submissionKey: crypto.randomUUID(),
        records: attendance.enrollments.map(({ _id }) => ({
          enrollmentId: _id,
          status: currentMarks.get(_id),
        })),
      });
    },
    onSuccess: async () => {
      await client.invalidateQueries();
      onSaved();
    },
    onError: () => client.invalidateQueries({ queryKey: ["register"] }),
  });
  return (
    <form
      aria-labelledby="edit-attendance-title"
      className="panel mb-4 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ session: selected.session, ...change });
      }}
    >
      <h2 id="edit-attendance-title">Edit attendance for {row.student.name}</h2>
      <div className="flex flex-wrap gap-3">
        <label className="field">
          Session date
          <select
            autoFocus
            value={selected.session._id}
            disabled={save.isPending}
            onChange={(event) => {
              setSessionId(event.target.value);
              setChange(null);
              save.reset();
            }}
          >
            {options.map(({ session }) => (
              <option key={session._id} value={session._id}>
                {session.scheduleDate} · {sessionTime(session.startAt)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Mark
          <select
            value={change?.status || selected.mark}
            disabled={save.isPending}
            onChange={(event) =>
              setChange({
                status: event.target.value,
                revision: selected.session.revision,
              })
            }
          >
            <option value="present">Present (P)</option>
            <option value="absent">Absent (A)</option>
          </select>
        </label>
      </div>
      {save.isError && <ErrorState error={save.error} />}
      <div className="flex flex-wrap gap-2">
        <button
          className="button"
          disabled={
            save.isPending || !change || change.status === selected.mark
          }
        >
          {save.isPending ? "Saving…" : "Save mark"}
        </button>
        <button
          type="button"
          className="button secondary"
          onClick={onClose}
          disabled={save.isPending}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function AttendanceRegister() {
  const { id } = useParams();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("name");
  const [showOtherSessions, setShowOtherSessions] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saved, setSaved] = useState(false);
  const query = useQuery({
    queryKey: ["register", id, from, to],
    queryFn: () =>
      getData(`/classes/${id}/register`, {
        from: from || undefined,
        to: to || undefined,
      }),
  });
  const sessions = query.data?.sessions || [];
  const columns = sessions
    .map((session, index) => ({ session, index }))
    .filter(
      ({ session }) => showOtherSessions || session.status === "completed",
    );
  const editingRow = query.data?.rows.find(
    (row) => row.student._id === editing,
  );
  const isEditing = editingRow?.marks.some(Boolean);
  const rows = (query.data?.rows || [])
    .filter(({ student }) =>
      `${student.usn} ${student.name}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    )
    .sort((a, b) => a.student[sort].localeCompare(b.student[sort]));
  return (
    <>
      <h2 className="mb-3">Attendance register</h2>
      <div className="panel mb-4 flex flex-wrap items-end gap-4">
        <label>
          From{" "}
          <input
            type="date"
            value={from}
            disabled={isEditing}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label>
          To{" "}
          <input
            type="date"
            value={to}
            disabled={isEditing}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
        <label>
          Search{" "}
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label>
          Sort{" "}
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          >
            <option value="usn">USN</option>
            <option value="name">Student name</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={showOtherSessions}
            onChange={(event) => setShowOtherSessions(event.target.checked)}
          />
          Show all sessions
        </label>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} retry={query.refetch} />
      ) : (
        <>
          <p className="muted mb-3">
            P Present · A Absent · — Unmarked or ineligible · × Cancelled
          </p>
          {saved && (
            <p
              role="status"
              className="mb-3 text-emerald-700 dark:text-emerald-400"
            >
              Attendance saved
            </p>
          )}
          {isEditing && (
            <EditStudentMark
              key={editing}
              row={editingRow}
              sessions={sessions}
              onClose={() => setEditing(null)}
              onSaved={() => {
                setEditing(null);
                setSaved(true);
              }}
            />
          )}
          {!columns.length && (
            <p className="muted mb-3">
              No completed sessions in this date range.
            </p>
          )}
          <div className="register-wrap">
            <table className="register">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  {columns.map(({ session }) => (
                    <th key={session._id} scope="col">
                      <Link to={`/teacher/attendance/${session._id}`}>
                        {session.scheduleDate}
                        <br />
                        {sessionTime(session.startAt)}
                      </Link>
                    </th>
                  ))}
                  <th>Present</th>
                  <th>Conducted</th>
                  <th>Attendance</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.student._id}>
                    <th scope="row">
                      <div>{row.student.name}</div>
                      <div className="flex items-center gap-3 text-xs font-normal">
                        <span className="muted">{row.student.usn}</span>
                        {row.marks.some(Boolean) && (
                          <button
                            type="button"
                            aria-label={`Edit attendance for ${row.student.name}`}
                            disabled={isEditing}
                            className="font-medium text-indigo-700 underline dark:text-indigo-300"
                            onClick={() => {
                              setSaved(false);
                              setEditing(row.student._id);
                            }}
                          >
                            Edit
                          </button>
                        )}
                      </div>
                    </th>
                    {columns.map(({ session, index }) => {
                      const mark = row.marks[index];
                      return (
                        <td
                          key={session._id}
                          className={
                            mark === "present"
                              ? "text-emerald-600"
                              : mark === "absent"
                                ? "text-red-600"
                                : "muted"
                          }
                        >
                          {mark === "present"
                            ? "P"
                            : mark === "absent"
                              ? "A"
                              : session.status === "cancelled"
                                ? "×"
                                : "—"}
                        </td>
                      );
                    })}
                    <td>{row.present}</td>
                    <td>{row.conducted}</td>
                    <td>
                      {row.percentage === null
                        ? "N/A"
                        : `${row.percentage.toFixed(2)}%`}
                      {row.compliant === false && (
                        <span className="block text-red-600">Below 85%</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && <p className="muted mt-4">No students match.</p>}
        </>
      )}
    </>
  );
}

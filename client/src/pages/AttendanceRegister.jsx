import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getData } from "../services/api";
import { sessionTime } from "../utils/dates";
import { ErrorState, Loading } from "../components/ui/Feedback";

export default function AttendanceRegister() {
  const { id } = useParams();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("usn");
  const query = useQuery({
    queryKey: ["register", id, from, to],
    queryFn: () =>
      getData(`/classes/${id}/register`, {
        from: from || undefined,
        to: to || undefined,
      }),
  });
  const rows = (query.data?.rows || [])
    .filter(({ student }) =>
      `${student.usn} ${student.name}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    )
    .sort((a, b) => a.student[sort].localeCompare(b.student[sort]));
  return (
    <>
      <header className="page-heading">
        <div>
          <Link to={`/classes/${id}`} className="muted">
            ← Class overview
          </Link>
          <h1>Attendance register</h1>
          <p className="muted">{query.data?.subject.subjectName}</p>
        </div>
      </header>
      <div className="panel mb-4 flex flex-wrap gap-4">
        <label>
          From{" "}
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label>
          To{" "}
          <input
            type="date"
            value={to}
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
          <div className="register-wrap">
            <table className="register">
              <thead>
                <tr>
                  <th>USN</th>
                  <th>Student name</th>
                  {query.data.sessions.map((session) => (
                    <th key={session._id}>
                      <Link to={`/attendance/${session._id}`}>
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
                    <th>{row.student.usn}</th>
                    <td>{row.student.name}</td>
                    {row.marks.map((mark, index) => (
                      <td
                        key={query.data.sessions[index]._id}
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
                            : query.data.sessions[index].status === "cancelled"
                              ? "×"
                              : "—"}
                      </td>
                    ))}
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

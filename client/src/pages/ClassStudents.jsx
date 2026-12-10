import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorState, Loading } from "../components/ui/Feedback";
import { getData, writeData } from "../services/api";
import { today } from "../utils/dates";

export default function ClassStudents() {
  const { id } = useParams();
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [student, setStudent] = useState("");
  const [dates, setDates] = useState({
    effectiveFrom: today(),
    effectiveUntil: "",
  });
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState("");
  const roster = useQuery({
    queryKey: ["class", id, "students"],
    queryFn: () => getData("/classes/" + id + "/students"),
  });
  const directory = useQuery({
    queryKey: ["students", "enrollment", search],
    queryFn: () => getData("/students", { search }),
  });
  const save = useMutation({
    mutationFn: () =>
      writeData(
        editing ? "patch" : "post",
        "/classes/" + id + "/enrollments" + (editing ? "/" + editing._id : ""),
        {
          studentId: editing?.studentId._id || student,
          effectiveFrom: dates.effectiveFrom,
          effectiveUntil: dates.effectiveUntil || null,
        },
      ),
    onSuccess: () => {
      setEditing(null);
      setStudent("");
      client.invalidateQueries();
    },
  });
  const sync = useMutation({
    mutationFn: () =>
      writeData("post", "/classes/" + id + "/enrollments/sync-roster", {
        effectiveFrom: dates.effectiveFrom,
      }),
    onSuccess: ({ added }) => {
      setNotice(added + " students enrolled from the linked roster");
      return client.invalidateQueries();
    },
  });
  return (
    <>
      <header className="page-heading">
        <div>
          <Link className="muted" to={`/teacher/classes/${id}/overview`}>
            ← Class overview
          </Link>
          <h1>Class students</h1>
          <p className="muted">
            Set when each student is eligible for attendance.
          </p>
        </div>
      </header>
      <form
        className="panel mb-4 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <h2>
          {editing
            ? "Edit enrollment for " + editing.studentId.name
            : "Enroll a student"}
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {!editing && (
            <>
              <label className="field">
                Find a student
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <label className="field">
                Student
                <select
                  required
                  value={student}
                  onChange={(event) => setStudent(event.target.value)}
                >
                  <option value="">Choose a student</option>
                  {directory.data?.items.map((item) => (
                    <option value={item._id} key={item._id}>
                      {item.usn} · {item.name}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label className="field">
            Eligible from
            <input
              required
              type="date"
              value={dates.effectiveFrom}
              onChange={(event) =>
                setDates({ ...dates, effectiveFrom: event.target.value })
              }
            />
          </label>
          <label className="field">
            Eligible through
            <input
              type="date"
              value={dates.effectiveUntil}
              onChange={(event) =>
                setDates({ ...dates, effectiveUntil: event.target.value })
              }
            />
          </label>
        </div>
        {(save.error || directory.error || sync.error) && (
          <ErrorState error={save.error || directory.error || sync.error} />
        )}
        <button className="button mr-2" disabled={save.isPending}>
          Save enrollment
        </button>
        {!editing && (
          <button
            type="button"
            className="button secondary"
            disabled={!dates.effectiveFrom || sync.isPending}
            onClick={() => {
              if (
                window.confirm(
                  "Enroll missing students from the linked roster starting " +
                    dates.effectiveFrom +
                    "?",
                )
              )
                sync.mutate();
            }}
          >
            Add missing roster students
          </button>
        )}
        {editing && (
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              setEditing(null);
              setDates({ effectiveFrom: today(), effectiveUntil: "" });
            }}
          >
            Cancel edit
          </button>
        )}
        {notice && <p role="status">{notice}</p>}
      </form>
      {roster.isPending ? (
        <Loading />
      ) : roster.isError ? (
        <ErrorState error={roster.error} />
      ) : (
        <section className="panel">
          {!roster.data.length && (
            <p className="muted">No students enrolled.</p>
          )}
          {roster.data.map((item) => (
            <article
              className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3 dark:border-slate-700"
              key={item._id}
            >
              <div>
                <Link to={"/teacher/students/" + item.studentId._id}>
                  <strong>{item.studentId.name}</strong>
                </Link>
                <p className="muted">
                  {item.studentId.usn} · {item.effectiveFrom} through{" "}
                  {item.effectiveUntil || "ongoing"}
                </p>
              </div>
              <button
                className="button secondary"
                onClick={() => {
                  setEditing(item);
                  setDates({
                    effectiveFrom: item.effectiveFrom,
                    effectiveUntil: item.effectiveUntil || "",
                  });
                }}
              >
                Edit enrollment
              </button>
            </article>
          ))}
        </section>
      )}
    </>
  );
}

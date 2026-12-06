import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Plus } from "lucide-react";
import { getData, writeData } from "../services/api";
import { EmptyState, ErrorState, Loading } from "../components/ui/Feedback";

export default function Classes() {
  const [status, setStatus] = useState("active");
  const query = useQuery({
    queryKey: ["classes", status],
    queryFn: () => getData("/classes", { status }),
  });
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>My classes</h1>
          <p className="muted">
            Manage subjects, schedules, and class rosters.
          </p>
        </div>
        <Link className="button" to="/classes/new">
          <Plus size={16} />
          Create class
        </Link>
      </header>
      <div className="flex gap-2 mb-5" aria-label="Class status">
        {["active", "archived"].map((item) => (
          <button
            key={item}
            aria-pressed={item === status}
            className={`button capitalize ${item === status ? "" : "secondary"}`}
            onClick={() => setStatus(item)}
          >
            {item}
          </button>
        ))}
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} retry={query.refetch} />
      ) : !query.data.length ? (
        <EmptyState
          title={`No ${status} classes`}
          description={
            status === "active"
              ? "Create a class to enroll students and plan sessions."
              : "Archived classes appear here."
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {query.data.map((item) => (
            <Link
              key={item._id}
              className="panel hover:border-indigo-400"
              to={`/classes/${item._id}`}
            >
              <BookOpen
                style={{ color: item.color }}
                className="mb-4"
                size={22}
              />
              <h2>{item.subjectName}</h2>
              <p className="muted mt-2">
                {[
                  item.subjectCode,
                  item.department,
                  `Semester ${item.semester} · ${item.section}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className="muted mt-1">
                {item.academicYear} · {item.courseType}
              </p>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

export function ClassDetails() {
  const { id } = useParams();
  const client = useQueryClient();
  const [notice, setNotice] = useState("");
  const [edit, setEdit] = useState(null);
  const query = useQuery({
    queryKey: ["register", id],
    queryFn: () => getData(`/classes/${id}/register`),
  });
  const save = useMutation({
    mutationFn: () => writeData("patch", "/classes/" + id, edit),
    onSuccess: () => {
      setEdit(null);
      setNotice("Class updated");
      return client.invalidateQueries();
    },
  });
  const archive = useMutation({
    mutationFn: (archived) =>
      writeData("patch", `/classes/${id}/${archived ? "restore" : "archive"}`, {
        confirmPending: true,
      }),
    onSuccess: (item) => {
      setNotice(item.status === "active" ? "Class restored" : "Class archived");
      return client.invalidateQueries();
    },
  });
  if (query.isPending) return <Loading />;
  if (query.isError)
    return <ErrorState error={query.error} retry={query.refetch} />;
  const { subject, sessions, rows } = query.data;
  const pending = sessions.filter((item) => item.status === "scheduled").length;
  function changeStatus() {
    const archived = subject.status === "archived";
    const message = pending
      ? `Archive this class with ${pending} unresolved sessions?`
      : "Archive this class?";
    if (archived || window.confirm(message)) archive.mutate(archived);
  }
  return (
    <>
      <header className="page-heading">
        <div>
          <Link className="muted" to="/classes">
            ← My classes
          </Link>
          <h1>{subject.subjectName}</h1>
          <p className="muted">
            {subject.subjectCode} · Semester {subject.semester} · Section{" "}
            {subject.section} · {subject.academicYear}
          </p>
        </div>
        <div className="flex gap-2">
          <button className="button secondary" onClick={() => setEdit(subject)}>
            Edit details
          </button>
          <button
            className="button secondary"
            onClick={changeStatus}
            disabled={archive.isPending}
          >
            {subject.status === "archived" ? "Restore class" : "Archive class"}
          </button>
        </div>
      </header>
      {archive.isError && <ErrorState error={archive.error} />}
      {notice && (
        <p role="status" className="mb-4">
          {notice}
        </p>
      )}
      {edit && (
        <form
          className="panel mb-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <h2>Edit class details</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries({
              subjectName: "Subject name",
              subjectCode: "Subject code",
              department: "Department",
              semester: "Semester",
              section: "Section",
              academicYear: "Academic year",
              description: "Description",
              color: "Class color",
            }).map(([field, label]) => (
              <label className="field" key={field}>
                {label}
                <input
                  type={field === "color" ? "color" : "text"}
                  value={edit[field]}
                  required={[
                    "subjectName",
                    "semester",
                    "section",
                    "academicYear",
                  ].includes(field)}
                  onChange={(event) =>
                    setEdit({ ...edit, [field]: event.target.value })
                  }
                />
              </label>
            ))}
            <label className="field">
              Course type
              <select
                value={edit.courseType}
                onChange={(event) =>
                  setEdit({ ...edit, courseType: event.target.value })
                }
              >
                <option>Theory</option>
                <option>Laboratory</option>
              </select>
            </label>
          </div>
          {save.error && <ErrorState error={save.error} />}
          <button className="button mr-2" disabled={save.isPending}>
            Save details
          </button>
          <button
            className="button secondary"
            type="button"
            onClick={() => setEdit(null)}
          >
            Close
          </button>
        </form>
      )}
      <section className="panel mb-4">
        <h2>Class overview</h2>
        {subject.description && (
          <p className="muted my-2">{subject.description}</p>
        )}
        <p className="my-3">
          {rows.length} students ·{" "}
          {sessions.filter((item) => item.status === "completed").length}{" "}
          completed sessions · {pending} scheduled
        </p>
        <Link className="button" to={`/classes/${id}/register`}>
          Attendance register
        </Link>
        <Link className="button secondary ml-2" to={`/classes/${id}/schedule`}>
          Class schedule
        </Link>
        <Link className="button secondary ml-2" to={`/classes/${id}/students`}>
          Class students
        </Link>
      </section>
      <section className="panel">
        <h2>Attendance shortages</h2>
        {rows
          .filter((row) => row.compliant === false)
          .map((row) => (
            <p key={row.student._id} className="my-2">
              {row.student.name} · {row.percentage.toFixed(2)}% ·{" "}
              {row.canReach
                ? `Attend the next ${row.required} eligible sessions`
                : "85% cannot be reached with the current schedule"}
            </p>
          ))}
        {rows.every((row) => row.compliant !== false) && (
          <p className="muted mt-2">No recorded shortages.</p>
        )}
      </section>
    </>
  );
}

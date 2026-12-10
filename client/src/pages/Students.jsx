import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorState, Loading } from "../components/ui/Feedback";
import { getData, writeData } from "../services/api";

const fields = {
  usn: "Unique identifier",
  name: "Student name",
  rollNumber: "Roll number",
  email: "Email",
  phone: "Phone",
};

export function StudentForm({ initial = {}, onClose }) {
  const client = useQueryClient();
  const [values, setValues] = useState(initial);
  const save = useMutation({
    mutationFn: () =>
      writeData(
        initial._id ? "patch" : "post",
        "/students" + (initial._id ? "/" + initial._id : ""),
        values,
      ),
    onSuccess: () => {
      client.invalidateQueries();
      onClose();
    },
  });
  return (
    <form
      className="panel mb-4 space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <h2>{initial._id ? "Edit student" : "Add student"}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {Object.entries(fields).map(([field, label]) => (
          <label className="field" key={field}>
            {label}
            <input
              value={values[field] || ""}
              required={field === "usn" || field === "name"}
              type={
                field === "email" ? "email" : field === "phone" ? "tel" : "text"
              }
              onChange={(event) =>
                setValues({ ...values, [field]: event.target.value })
              }
            />
          </label>
        ))}
      </div>
      {save.isError && <ErrorState error={save.error} />}
      <button className="button mr-2" disabled={save.isPending}>
        Save student
      </button>
      <button className="button secondary" type="button" onClick={onClose}>
        Close
      </button>
    </form>
  );
}

export default function Students({ base = "/admin" }) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("usn");
  const [attendance, setAttendance] = useState("");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const query = useQuery({
    queryKey: ["students", search, sort, attendance, page],
    queryFn: () => getData("/students", { search, sort, attendance, page }),
  });
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Students</h1>
          <p className="muted">Find and manage student records.</p>
        </div>
        <button className="button" onClick={() => setAdding(true)}>
          Add student
        </button>
      </header>
      {adding && <StudentForm onClose={() => setAdding(false)} />}
      <section className="panel">
        <div className="flex flex-wrap gap-3 mb-4">
          <label className="field">
            Search student records
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className="field">
            Sort by
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value);
                setPage(1);
              }}
            >
              <option value="usn">USN</option>
              <option value="name">Name</option>
              <option value="rollNumber">Roll number</option>
            </select>
          </label>
          <label className="field">
            Attendance
            <select
              value={attendance}
              onChange={(event) => {
                setAttendance(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All students</option>
              <option value="below85">Below 85% only</option>
            </select>
          </label>
        </div>
        {query.isPending ? (
          <Loading />
        ) : query.isError ? (
          <ErrorState error={query.error} retry={query.refetch} />
        ) : (
          <>
            {!query.data.items.length && (
              <p className="muted">No students match.</p>
            )}
            <ul>
              {query.data.items.map((item) => (
                <li
                  className="border-t border-slate-200 py-3 dark:border-slate-700"
                  key={item._id}
                >
                  <Link
                    className="flex flex-wrap items-center justify-between gap-2"
                    to={base + "/students/" + item._id}
                  >
                    <div>
                      <strong>{item.name}</strong>
                      <p className="muted">
                        {item.usn}
                        {item.rollNumber && " · Roll " + item.rollNumber}
                      </p>
                    </div>
                    {item.attendance?.compliant === false ? (
                      <span className="rounded-full bg-red-50 px-3 py-1 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-200">
                        {item.attendance.percentage.toFixed(2)}% · Below 85%
                      </span>
                    ) : item.attendance ? (
                      <span className="muted tabular-nums">
                        {item.attendance.percentage.toFixed(2)}%
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center gap-3">
              <button
                className="button secondary"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <p className="muted">
                Page {page} of{" "}
                {Math.max(1, Math.ceil(query.data.total / query.data.limit))}
              </p>
              <button
                className="button secondary"
                disabled={page * query.data.limit >= query.data.total}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}

export function StudentDetails({ base = "/admin" }) {
  const { id } = useParams();
  const [editing, setEditing] = useState(false);
  const record = useQuery({
    queryKey: ["student", id],
    queryFn: () => getData("/students/" + id),
  });
  const attendance = useQuery({
    queryKey: ["analytics", "student", id],
    queryFn: () => getData("/students/" + id + "/attendance"),
  });
  if (record.isPending) return <Loading />;
  if (record.isError)
    return <ErrorState error={record.error} retry={record.refetch} />;
  const student = record.data;
  const metrics = attendance.data?.students[0];
  return (
    <>
      <header className="page-heading">
        <div>
          <Link className="muted" to={base + "/students"}>
            ← Students
          </Link>
          <h1>{student.name}</h1>
          <p className="muted">{student.usn}</p>
        </div>
        <button className="button secondary" onClick={() => setEditing(true)}>
          Edit student
        </button>
      </header>
      {editing && (
        <StudentForm
          key={student._id}
          initial={student}
          onClose={() => setEditing(false)}
        />
      )}
      <section className="panel">
        <h2>Attendance</h2>
        {attendance.isPending ? (
          <Loading />
        ) : attendance.isError ? (
          <ErrorState error={attendance.error} />
        ) : metrics ? (
          <p className="mt-3">
            {metrics.present} present · {metrics.absent} absent ·{" "}
            {metrics.percentage === null
              ? "N/A"
              : metrics.percentage.toFixed(2) + "%"}
          </p>
        ) : (
          <p className="muted mt-3">This student has no class enrollments.</p>
        )}
      </section>
    </>
  );
}

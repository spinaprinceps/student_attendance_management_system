import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EmptyState, ErrorState, Loading } from "../components/ui/Feedback";
import { getData, writeData } from "../services/api";

const accountsKey = ["admin-accounts"];
function useAccounts() {
  return useQuery({
    queryKey: accountsKey,
    queryFn: () => getData("/admin/accounts"),
  });
}

export function AdminAccounts() {
  const accounts = useAccounts();
  const client = useQueryClient();
  const [role, setRole] = useState("teacher");
  const [credential, setCredential] = useState(null);
  const create = useMutation({
    gcTime: 0,
    mutationFn: (data) => writeData("post", "/admin/accounts", data),
    onSuccess: (account) => {
      setCredential(account);
      return client.invalidateQueries({ queryKey: accountsKey });
    },
  });
  const manage = useMutation({
    gcTime: 0,
    mutationFn: ({ account, reset }) => {
      const path = "/admin/accounts/" + account._id;
      return reset
        ? writeData("post", path + "/reset-password")
        : writeData("patch", path, { disabled: !account.disabled });
    },
    onSuccess: (result, { account }) => {
      if (result.password)
        setCredential({ email: account.email, password: result.password });
      return client.invalidateQueries({ queryKey: accountsKey });
    },
  });

  function provision(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setCredential(null);
    manage.reset();
    create.mutate(Object.fromEntries(new FormData(form)), {
      onSuccess: () => form.reset(),
    });
  }

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Accounts</h1>
          <p className="muted">
            Create teacher logins and link student logins to their USNs.
          </p>
        </div>
      </header>
      <form className="panel mb-5 space-y-4" onSubmit={provision}>
        <h2>Create account</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="field">
            Role
            <select
              name="role"
              value={role}
              onChange={(event) => setRole(event.target.value)}
            >
              <option value="teacher">Teacher</option>
              <option value="student">Student</option>
            </select>
          </label>
          <label className="field">
            Sign-in email
            <input name="email" type="email" required maxLength={254} />
          </label>
          {role === "student" && (
            <label className="field">
              Student USN
              <input name="usn" required maxLength={100} />
            </label>
          )}
        </div>
        <button
          className="button"
          disabled={create.isPending || manage.isPending}
        >
          Create account
        </button>
      </form>
      {(create.error || manage.error) && (
        <ErrorState error={create.error || manage.error} />
      )}
      {credential && (
        <section
          className="panel my-5 space-y-3"
          aria-label="Initial sign-in credentials"
        >
          <h2>Sign-in credentials</h2>
          <p role="status" className="muted">
            Share this password with {credential.email} privately.
          </p>
          <input
            className="w-full font-mono sm:w-auto"
            aria-label="Generated password"
            value={credential.password}
            readOnly
            onFocus={(event) => event.target.select()}
          />
          <button
            className="button secondary sm:ml-3"
            onClick={() => {
              setCredential(null);
              create.reset();
              manage.reset();
            }}
          >
            Dismiss
          </button>
        </section>
      )}
      {accounts.isPending ? (
        <Loading />
      ) : accounts.isError ? (
        <ErrorState error={accounts.error} retry={accounts.refetch} />
      ) : (
        <section className="panel">
          <h2 className="mb-3">Teacher and student accounts</h2>
          {!accounts.data.length && (
            <p className="muted">No accounts have been created.</p>
          )}
          <ul className="divide-y divide-slate-200 dark:divide-slate-700">
            {accounts.data.map((account) => (
              <li
                key={account._id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <strong className="break-all">{account.email}</strong>
                  <p className="muted capitalize">
                    {account.role}
                    {account.disabled ? " · Disabled" : ""}
                    {account.studentId &&
                      " · " +
                        account.studentId.name +
                        " · " +
                        account.studentId.usn}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="button secondary"
                    disabled={manage.isPending || create.isPending}
                    onClick={() => manage.mutate({ account })}
                  >
                    {account.disabled ? "Enable" : "Disable"}
                  </button>
                  <button
                    className="button secondary"
                    disabled={manage.isPending || create.isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Reset the password for " + account.email + "?",
                        )
                      ) {
                        setCredential(null);
                        manage.mutate({ account, reset: true });
                      }
                    }}
                  >
                    Reset password
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function AssignmentForm({ subject, teachers, onClose }) {
  const client = useQueryClient();
  const [selected, setSelected] = useState(subject.teacherIds || []);
  const save = useMutation({
    mutationFn: () =>
      writeData("put", "/admin/classes/" + subject._id + "/teachers", {
        teacherIds: selected,
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["classes"] });
      onClose("Assignments saved for " + subject.subjectName + ".");
    },
  });
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <fieldset className="max-h-56 space-y-2 overflow-auto">
        <legend className="mb-2 font-medium">Assigned teachers</legend>
        {teachers.map((teacher) => (
          <label
            key={teacher._id}
            className="flex items-center gap-2 break-all"
          >
            <input
              type="checkbox"
              checked={selected.includes(teacher._id)}
              onChange={(event) =>
                setSelected(
                  event.target.checked
                    ? [...selected, teacher._id]
                    : selected.filter((id) => id !== teacher._id),
                )
              }
            />
            {teacher.email}
            {teacher.disabled ? " (disabled)" : ""}
          </label>
        ))}
        {!teachers.length && (
          <p className="muted">
            Create a teacher account before assigning this class.
          </p>
        )}
      </fieldset>
      {save.error && <ErrorState error={save.error} />}
      <div className="flex gap-2">
        <button className="button" disabled={save.isPending}>
          Save assignments
        </button>
        <button
          type="button"
          className="button secondary"
          onClick={() => onClose()}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function AdminAssignments() {
  const [status, setStatus] = useState("unassigned");
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState("");
  const accounts = useAccounts();
  const classes = useQuery({
    queryKey: ["classes"],
    queryFn: () => getData("/classes"),
  });
  const teachers = (accounts.data || []).filter(
    (item) => item.role === "teacher",
  );
  const labels = new Map(
    teachers.map((teacher) => [
      teacher._id,
      teacher.email + (teacher.disabled ? " (disabled)" : ""),
    ]),
  );
  const unassigned = (classes.data || []).filter(
    (item) => !item.teacherIds?.length,
  );
  const subjects = status === "unassigned" ? unassigned : classes.data || [];
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Class assignments</h1>
          <p className="muted">
            Assign teachers to classes so they can manage schedules and mark
            attendance.
          </p>
        </div>
        <Link className="button secondary" to="/admin/accounts">
          Manage accounts
        </Link>
      </header>
      <div className="mb-5 flex flex-wrap gap-2">
        {[
          ["unassigned", "Unassigned (" + unassigned.length + ")"],
          ["all", "All classes (" + (classes.data?.length || 0) + ")"],
        ].map(([value, label]) => (
          <button
            key={value}
            className={status === value ? "button" : "button secondary"}
            aria-pressed={status === value}
            onClick={() => {
              setEditing(null);
              setStatus(value);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {notice && (
        <p role="status" className="mb-4">
          {notice}
        </p>
      )}
      {classes.isPending || accounts.isPending ? (
        <Loading />
      ) : classes.isError || accounts.isError ? (
        <ErrorState
          error={classes.error || accounts.error}
          retry={() => {
            classes.refetch();
            accounts.refetch();
          }}
        />
      ) : !subjects.length ? (
        <EmptyState
          title={
            status === "unassigned" && classes.data.length
              ? "All classes have teachers"
              : "No classes yet"
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {subjects.map((subject) => (
            <section className="panel min-w-0 space-y-2" key={subject._id}>
              <h2>{subject.subjectName}</h2>
              <p className="muted">
                {[
                  subject.subjectCode,
                  subject.section && "Section " + subject.section,
                  subject.academicYear,
                  subject.status === "archived" && "Archived",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className="break-words text-sm">
                {subject.teacherIds
                  ?.map((id) => labels.get(id))
                  .filter(Boolean)
                  .join(", ") || "Unassigned"}
              </p>
              {editing === subject._id ? (
                <AssignmentForm
                  key={subject._id}
                  subject={subject}
                  teachers={teachers}
                  onClose={(message) => {
                    setEditing(null);
                    if (message) setNotice(message);
                  }}
                />
              ) : (
                <button
                  className="button secondary"
                  onClick={() => {
                    setNotice("");
                    setEditing(subject._id);
                  }}
                >
                  Edit teachers
                </button>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}

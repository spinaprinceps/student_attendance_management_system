import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { downloadReport, getData } from "../services/api";
import { ErrorState } from "../components/ui/Feedback";
import { today } from "../utils/dates";

const reportTypes = {
  class: "Class attendance register",
  monthly: "Monthly attendance",
  student: "Student attendance",
  shortages: "Attendance shortages",
  subjects: "Subject summary",
  session: "Session attendance",
};

export default function Reports() {
  const [type, setType] = useState("class");
  const [classId, setClassId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [month, setMonth] = useState(today().slice(0, 7));
  const [dates, setDates] = useState({ from: "", to: "" });
  const [format, setFormat] = useState("csv");
  const classes = useQuery({
    queryKey: ["classes"],
    queryFn: () => getData("/classes"),
  });
  const students = useQuery({
    queryKey: ["students", studentSearch],
    queryFn: () => getData("/students", { search: studentSearch }),
    enabled: type === "student",
  });
  const sessions = useQuery({
    queryKey: ["sessions", classId, "reports"],
    queryFn: () =>
      getData("/sessions", {
        classId,
        status: "completed",
        includeArchived: "true",
      }),
    enabled: type === "session" && !!classId,
  });
  const download = useMutation({
    mutationFn: () => {
      const selector = {
        class: classId,
        student: studentId,
        session: sessionId,
      }[type];
      return downloadReport(
        "/reports/" + type + (selector ? "/" + selector : ""),
        {
          format,
          classId: classId || undefined,
          ...(type === "monthly"
            ? { month }
            : { from: dates.from || undefined, to: dates.to || undefined }),
        },
      );
    },
  });
  const valid =
    type === "class"
      ? classId
      : type === "student"
        ? studentId
        : type === "session"
          ? sessionId
          : type === "monthly"
            ? month
            : true;
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Reports</h1>
          <p className="muted">Download attendance records and summaries.</p>
        </div>
      </header>
      <form
        className="panel max-w-3xl space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          download.mutate();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field">
            Report type
            <select
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                download.reset();
              }}
            >
              {Object.entries(reportTypes).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Class
            <select
              aria-label="Class"
              value={classId}
              onChange={(event) => {
                setClassId(event.target.value);
                setSessionId("");
              }}
            >
              <option value="">Choose a class</option>
              {classes.data?.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.subjectName} · {item.section}
                </option>
              ))}
            </select>
          </label>
          {type === "student" && (
            <>
              <label className="field">
                Search student
                <input
                  value={studentSearch}
                  onChange={(event) => setStudentSearch(event.target.value)}
                />
              </label>
              <label className="field">
                Student
                <select
                  value={studentId}
                  onChange={(event) => setStudentId(event.target.value)}
                >
                  <option value="">Choose a student</option>
                  {students.data?.items.map((item) => (
                    <option key={item._id} value={item._id}>
                      {item.usn} · {item.name}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {type === "session" && (
            <label className="field">
              Session
              <select
                value={sessionId}
                onChange={(event) => setSessionId(event.target.value)}
              >
                <option value="">Choose a completed session</option>
                {sessions.data?.map((item) => (
                  <option key={item._id} value={item._id}>
                    {new Date(item.startAt).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}
                  </option>
                ))}
              </select>
            </label>
          )}
          {type === "monthly" ? (
            <label className="field">
              Month
              <input
                type="month"
                value={month}
                onChange={(event) => setMonth(event.target.value)}
              />
            </label>
          ) : (
            ["from", "to"].map((field) => (
              <label className="field capitalize" key={field}>
                {field}
                <input
                  type="date"
                  value={dates[field]}
                  onChange={(event) =>
                    setDates({ ...dates, [field]: event.target.value })
                  }
                />
              </label>
            ))
          )}
          <label className="field">
            Format
            <select
              aria-label="Format"
              value={format}
              onChange={(event) => setFormat(event.target.value)}
            >
              <option value="csv">CSV</option>
              <option value="xlsx">Excel</option>
              <option value="pdf">PDF</option>
            </select>
          </label>
        </div>
        {download.isError && <ErrorState error={download.error} />}
        {download.isSuccess && <p role="status">Download started.</p>}
        <button className="button" disabled={!valid || download.isPending}>
          <Download size={16} />
          {download.isPending ? "Preparing…" : "Download report"}
        </button>
      </form>
    </>
  );
}

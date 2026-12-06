import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Bar,
  BarChart,
} from "recharts";
import { getData } from "../services/api";
import { ErrorState, Loading } from "../components/ui/Feedback";

const percentage = (value) => (value === null ? "N/A" : value.toFixed(2) + "%");

function StudentCharts({ students }) {
  const measured = students.filter((item) => item.percentage !== null);
  if (!measured.length) return null;
  const distribution = [
    {
      label: "Below 50%",
      students: measured.filter((item) => item.percentage < 50).length,
    },
    {
      label: "50% to <85%",
      students: measured.filter(
        (item) => item.percentage >= 50 && item.percentage < 85,
      ).length,
    },
    {
      label: "85% to 100%",
      students: measured.filter((item) => item.compliant).length,
    },
  ];
  const compliance = [
    {
      label: "Compliant",
      students: measured.filter((item) => item.compliant).length,
    },
    {
      label: "Shortage",
      students: measured.filter((item) => !item.compliant).length,
    },
  ];
  const frequent = measured
    .filter((item) => item.absent)
    .sort((a, b) => b.absent - a.absent)
    .slice(0, 8)
    .map((item) => ({
      label: item.student.usn,
      absences: item.absent,
    }));
  return (
    <div className="mt-4 grid gap-4 xl:grid-cols-3">
      {[
        ["Attendance distribution", distribution, "students"],
        ["Compliance and shortage", compliance, "students"],
        ["Most absences", frequent, "absences"],
      ].map(([title, data, key]) => (
        <section className="panel" key={title}>
          <h2>{title}</h2>
          {data.length ? (
            <ResponsiveContainer width="100%" height={210}>
              <BarChart data={data}>
                <XAxis dataKey="label" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey={key} fill="#6366f1" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="muted mt-4">No recorded absences.</p>
          )}
        </section>
      ))}
    </div>
  );
}

export default function Analytics() {
  const [filters, setFilters] = useState({});
  const [mode, setMode] = useState("daily");
  const classes = useQuery({
    queryKey: ["classes"],
    queryFn: () => getData("/classes"),
  });
  const [studentSearch, setStudentSearch] = useState("");
  const students = useQuery({
    queryKey: ["students", "analytics", studentSearch],
    queryFn: () => getData("/students", { search: studentSearch }),
  });
  const query = useQuery({
    queryKey: ["analytics", filters],
    queryFn: () => getData("/analytics/overview", filters),
  });
  const set = (name, value) =>
    setFilters((current) => ({ ...current, [name]: value || undefined }));
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Attendance analytics</h1>
          <p className="muted">
            Track attendance and check progress toward 85%.
          </p>
        </div>
      </header>
      <section className="panel mb-4 grid gap-3 md:grid-cols-3">
        <label className="field">
          Class
          <select
            value={filters.classId || ""}
            onChange={(event) => set("classId", event.target.value)}
          >
            <option value="">All classes</option>
            {classes.data?.map((item) => (
              <option key={item._id} value={item._id}>
                {item.subjectName} · {item.section}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Find student
          <input
            type="search"
            value={studentSearch}
            onChange={(event) => setStudentSearch(event.target.value)}
          />
        </label>
        <label className="field">
          Student
          <select
            value={filters.studentId || ""}
            onChange={(event) => set("studentId", event.target.value)}
          >
            <option value="">All students</option>
            {students.data?.items.map((item) => (
              <option key={item._id} value={item._id}>
                {item.usn} · {item.name}
              </option>
            ))}
          </select>
        </label>
        {Object.entries({
          subject: "Subject",
          semester: "Semester",
          section: "Section",
          academicYear: "Academic year",
          from: "From",
          to: "To",
        }).map(([field, label]) => (
          <label className="field" key={field}>
            {label}
            <input
              type={field === "from" || field === "to" ? "date" : "text"}
              value={filters[field] || ""}
              onChange={(event) => set(field, event.target.value)}
            />
          </label>
        ))}
      </section>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} retry={query.refetch} />
      ) : (
        <>
          <section className="grid gap-3 sm:grid-cols-3 mb-4">
            <div className="panel">
              <p className="muted">Present ÷ eligible completed records</p>
              <h2>{percentage(query.data.overall.percentage)}</h2>
            </div>
            <div className="panel">
              <p className="muted">Students at or above 85%</p>
              <h2>
                {
                  query.data.students.filter((item) => item.compliant === true)
                    .length
                }
              </h2>
            </div>
            <div className="panel">
              <p className="muted">Students below 85%</p>
              <h2>
                {
                  query.data.students.filter((item) => item.compliant === false)
                    .length
                }
              </h2>
            </div>
          </section>
          <div className="grid gap-4 xl:grid-cols-2">
            <section className="panel">
              <div className="flex justify-between gap-2">
                <h2>Attendance trend</h2>
                <select
                  aria-label="Trend interval"
                  value={mode}
                  onChange={(event) => setMode(event.target.value)}
                >
                  <option value="daily">Daily</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              {query.data[mode].length ? (
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={query.data[mode]}>
                    <CartesianGrid strokeDasharray="4 4" />
                    <XAxis dataKey="label" />
                    <YAxis domain={[0, 100]} unit="%" />
                    <Tooltip formatter={(value) => percentage(value)} />
                    <Line
                      dataKey="percentage"
                      name="Attendance"
                      stroke="#6366f1"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <p className="muted mt-4">
                  No completed attendance in this period.
                </p>
              )}
            </section>
            <section className="panel">
              <h2>Overall attendance by class</h2>
              {query.data.classStats.some(
                (item) => item.percentage !== null,
              ) ? (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={query.data.classStats}>
                    <XAxis dataKey="subjectName" />
                    <YAxis domain={[0, 100]} unit="%" />
                    <Tooltip formatter={(value) => percentage(value)} />
                    <Bar
                      dataKey="percentage"
                      name="Attendance"
                      fill="#6366f1"
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="muted mt-4">
                  No completed attendance in this period.
                </p>
              )}
            </section>
          </div>
          <StudentCharts students={query.data.students} />
          <section className="panel mt-4">
            <h2>Class comparison</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    {[
                      "Class",
                      "Planned",
                      "Completed",
                      "Cancelled",
                      "Remaining",
                      "Average student attendance",
                      "Compliance",
                      "Highest",
                      "Lowest",
                    ].map((item) => (
                      <th key={item} className="p-2">
                        {item}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {query.data.classStats.map((item) => (
                    <tr
                      key={item._id}
                      className="border-t border-slate-200 dark:border-slate-700"
                    >
                      <td className="p-2">
                        {item.subjectName} · {item.section}
                      </td>
                      <td>{item.planned}</td>
                      <td>{item.completed}</td>
                      <td>{item.cancelled}</td>
                      <td>{item.remaining}</td>
                      <td>{percentage(item.averageStudentAttendance)}</td>
                      <td>
                        {percentage(item.complianceRate)} ·{" "}
                        {item.compliantCount} / {item.shortageCount}
                      </td>
                      <td>{percentage(item.bestAttendance)}</td>
                      <td>{percentage(item.lowestAttendance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel mt-4">
            <h2>Student attendance and projections</h2>
            <p className="muted my-2">
              Projections assume the currently planned future schedule.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    {[
                      "Student",
                      "Attendance",
                      "Present",
                      "Absent",
                      "Absence streak",
                      "Projection",
                    ].map((item) => (
                      <th className="p-2" key={item}>
                        {item}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...query.data.students]
                    .sort((a, b) => b.absent - a.absent)
                    .map((item) => (
                      <tr
                        className="border-t border-slate-200 dark:border-slate-700"
                        key={item.student._id}
                      >
                        <td className="p-2">
                          {item.student.name}
                          <p className="muted">{item.student.usn}</p>
                        </td>
                        <td>{percentage(item.percentage)}</td>
                        <td>{item.present}</td>
                        <td>{item.absent}</td>
                        <td>{item.absenceStreak}</td>
                        <td>
                          {item.compliant === null
                            ? "No attendance record"
                            : item.compliant
                              ? `${item.safeAbsences} safe absences`
                              : item.canReach
                                ? `Attend the next ${item.required} eligible sessions`
                                : `85% is out of reach · maximum ${percentage(item.maximumPercentage)}`}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}

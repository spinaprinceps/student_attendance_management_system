import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import demoRosterUrl from "../../../samples/demo-students.csv?url";
import { ErrorState } from "../components/ui/Feedback";
import { getData, writeData } from "../services/api";
import { academicTime, sessionTime, today } from "../utils/dates";

const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const defaultSlot = { dayOfWeek: 1, startTime: "09:00", endTime: "10:00" };
const titles = [
  "Class information",
  "Student roster",
  "Weekly timetable",
  "Schedule preview",
  "Review",
];
const required = z.string().trim().min(1, "Required");
const classSchema = z.object({
  subjectName: required,
  semester: required,
  section: required,
  academicYear: required,
  subjectCode: z.string().default(""),
  department: z.string().default(""),
  description: z.string().default(""),
  color: z.string(),
  courseType: z.enum(["Theory", "Laboratory"]),
});

export default function CreateClass() {
  const [step, setStep] = useState(0);
  const [info, setInfo] = useState({});
  const [rosterId, setRosterId] = useState("");
  const [rosterName, setRosterName] = useState("");
  const [students, setStudents] = useState([]);
  const lastStudentInput = useRef(null);
  const focusAddedStudent = useRef(false);
  const [csv, setCsv] = useState(null);
  const [loadedCsvCount, setLoadedCsvCount] = useState(0);
  const [validOnly, setValidOnly] = useState(false);
  const [config, setConfig] = useState({
    schedulingMode: "target",
    startDate: today(),
    endDate: today(),
    targetSessionCount: 40,
    weeklyTimetable: [defaultSlot],
  });
  const [preview, setPreview] = useState(null);
  const [sessionEdit, setSessionEdit] = useState(null);
  const [acknowledge, setAcknowledge] = useState(false);

  useEffect(() => {
    if (focusAddedStudent.current) {
      lastStudentInput.current?.focus();
      focusAddedStudent.current = false;
    }
  }, [students.length]);

  const form = useForm({
    resolver: zodResolver(classSchema),
    defaultValues: { color: "#4f46e5", courseType: "Theory" },
  });
  const navigate = useNavigate();
  const client = useQueryClient();
  const rosters = useQuery({
    queryKey: ["rosters"],
    queryFn: () => getData("/rosters"),
  });
  const roster = useQuery({
    queryKey: ["roster", rosterId],
    queryFn: () => getData("/rosters/" + rosterId),
    enabled: !!rosterId,
  });
  const upload = useMutation({
    mutationFn: (file) => {
      const body = new FormData();
      body.append("file", file);
      return writeData("post", "/students/import/preview", body);
    },
    onSuccess: (draft) => {
      setCsv(draft);
      if (draft.mapping.usn && draft.mapping.name) {
        map.mutate(draft, {
          onSuccess: (result) => {
            if (result.validCount && !result.invalidCount) {
              useStudents(result.records);
            }
          },
        });
      }
    },
  });
  const map = useMutation({
    mutationFn: (draft) => writeData("post", "/students/import/preview", draft),
  });
  const generate = useMutation({
    mutationFn: () => writeData("post", "/schedules/preview", config),
    onSuccess: (data) => {
      setPreview(data);
      setSessionEdit(null);
      setAcknowledge(false);
      setStep(3);
    },
  });
  const rosterStudents = students.filter(
    (item) => item.usn.trim() || item.name.trim(),
  );
  const create = useMutation({
    mutationFn: () =>
      writeData("post", "/classes", {
        ...info,
        ...config,
        sessions: preview.sessions,
        acknowledgeConflicts: acknowledge,
        ...(rosterId
          ? { rosterId }
          : {
              students: rosterStudents,
              rosterName: rosterName.trim() || undefined,
            }),
      }),
    onSuccess: (item) => {
      client.invalidateQueries();
      navigate("/teacher/classes/" + item._id);
    },
  });
  const error = {
    1: rosters.error || roster.error,
    2: generate.error,
    4: create.error,
  }[step];
  const count = rosterId
    ? roster.data?.studentIds.length
    : rosterStudents.length;
  const mappedRequiredFields = csv?.mapping.usn && csv?.mapping.name;
  const reviewingCsv = csv && !loadedCsvCount;
  const incompleteStudent = rosterStudents.some(
    (item) => !item.usn.trim() || !item.name.trim(),
  );
  const setConfigField = (field, value) =>
    setConfig({ ...config, [field]: value });
  function setSlot(index, field, value) {
    setConfigField(
      "weeklyTimetable",
      config.weeklyTimetable.map((entry, position) =>
        position === index ? { ...entry, [field]: value } : entry,
      ),
    );
  }
  function useStudents(records) {
    const validStudents = records
      .filter((item) => !item.errors.length)
      .map((item) => item.student);
    setStudents(validStudents);
    setLoadedCsvCount(validStudents.length);
    setValidOnly(false);
  }
  function clearCsv() {
    setCsv(null);
    setLoadedCsvCount(0);
    map.reset();
    setValidOnly(false);
    upload.reset();
  }
  function uploadCsv(file) {
    if (!file || upload.isPending) return;
    clearCsv();
    upload.mutate(file);
  }
  function setCsvColumn(field, column) {
    map.reset();
    setValidOnly(false);
    setCsv({ ...csv, mapping: { ...csv.mapping, [field]: column } });
  }
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Create class</h1>
          <p className="muted">
            {step + 1} of 5 · {titles[step]}
          </p>
        </div>
      </header>
      {error && <ErrorState error={error} />}
      <section className="panel space-y-4">
        {step === 0 && (
          <form
            className="space-y-4"
            onSubmit={form.handleSubmit((data) => {
              setInfo(data);
              setStep(1);
            })}
          >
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
                    required={[
                      "subjectName",
                      "semester",
                      "section",
                      "academicYear",
                    ].includes(field)}
                    {...form.register(field)}
                  />
                  {form.formState.errors[field] && (
                    <span role="alert">
                      {form.formState.errors[field].message}
                    </span>
                  )}
                </label>
              ))}
              <label className="field">
                Course type
                <select {...form.register("courseType")}>
                  <option>Theory</option>
                  <option>Laboratory</option>
                </select>
              </label>
            </div>
            <button className="button">Continue</button>
          </form>
        )}
        {step === 1 && (
          <>
            <label className="field">
              Roster
              <select
                value={rosterId}
                onChange={(event) => setRosterId(event.target.value)}
              >
                <option value="">Create a new roster</option>
                {rosters.data?.map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            {!rosterId && (
              <>
                <label className="field">
                  Roster name
                  <input
                    value={rosterName}
                    onChange={(event) => setRosterName(event.target.value)}
                  />
                </label>
                <label
                  className="field"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    uploadCsv(event.dataTransfer.files[0]);
                  }}
                >
                  Upload student CSV
                  <input
                    type="file"
                    accept=".csv"
                    className="min-w-0"
                    disabled={upload.isPending}
                    onChange={(event) => {
                      uploadCsv(event.target.files[0]);
                      event.target.value = "";
                    }}
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <a
                    className="button secondary"
                    href="/students-template.csv"
                    download
                  >
                    Download CSV template
                  </a>
                  <a
                    className="button secondary"
                    href={demoRosterUrl}
                    download="demo-students.csv"
                  >
                    Download demo roster
                  </a>
                </div>
                {upload.isPending && (
                  <p role="status" className="muted">
                    Reading {upload.variables.name}…
                  </p>
                )}
                {upload.isError && <ErrorState error={upload.error} />}
                {loadedCsvCount > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <p role="status" className="break-all">
                      Loaded {loadedCsvCount} students from{" "}
                      {upload.variables.name}.
                    </p>
                    <button
                      className="button secondary"
                      onClick={() => {
                        map.reset();
                        setLoadedCsvCount(0);
                      }}
                    >
                      Change CSV mapping
                    </button>
                  </div>
                )}
                {reviewingCsv && (
                  <div className="space-y-3">
                    <p className="break-all">{upload.variables.name}</p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {Object.entries({
                        usn: "Unique identifier",
                        name: "Student name",
                        rollNumber: "Roll number (optional)",
                        email: "Email (optional)",
                        phone: "Phone (optional)",
                      }).map(([field, label]) => (
                        <label className="field min-w-0" key={field}>
                          {label}
                          <select
                            className="min-w-0"
                            value={csv.mapping[field]}
                            onChange={(event) =>
                              setCsvColumn(field, event.target.value)
                            }
                          >
                            <option value="">
                              {field === "usn" || field === "name"
                                ? "Choose a column"
                                : "Skip this field"}
                            </option>
                            {csv.headers.map((header) => (
                              <option key={header}>{header}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                    {!mappedRequiredFields && (
                      <p className="muted">
                        Map the unique identifier and student name to preview
                        the CSV.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        className="button secondary"
                        disabled={!mappedRequiredFields || map.isPending}
                        onClick={() => {
                          setValidOnly(false);
                          map.mutate(csv);
                        }}
                      >
                        {map.isPending ? "Previewing CSV…" : "Preview CSV"}
                      </button>
                      <button className="button secondary" onClick={clearCsv}>
                        {count ? "Keep current roster" : "Discard CSV"}
                      </button>
                    </div>
                    {map.isError && <ErrorState error={map.error} />}
                    {map.data && (
                      <>
                        <p role="status">
                          {map.data.validCount} valid · {map.data.invalidCount}{" "}
                          invalid
                        </p>
                        <ul className="max-h-48 overflow-auto">
                          {map.data.records.map((row) => (
                            <li key={row.row}>
                              {row.row} · {row.student.usn} · {row.student.name}{" "}
                              {row.existingId && "· Existing student"}{" "}
                              {row.errors.join(", ")}
                            </li>
                          ))}
                        </ul>
                        {!!map.data.invalidCount && (
                          <label>
                            <input
                              type="checkbox"
                              checked={validOnly}
                              onChange={(event) =>
                                setValidOnly(event.target.checked)
                              }
                            />{" "}
                            Use valid rows only
                          </label>
                        )}
                        <button
                          className="button secondary"
                          disabled={
                            !map.data.validCount ||
                            (!!map.data.invalidCount && !validOnly)
                          }
                          onClick={() => useStudents(map.data.records)}
                        >
                          Use previewed students
                        </button>
                      </>
                    )}
                  </div>
                )}
                {students.length > 0 && (
                  <p className="muted">Student ID (USN) and name</p>
                )}
                <div className="max-h-72 space-y-2 overflow-auto">
                  {students.map((student, index) => (
                    <div key={index} className="flex flex-wrap gap-2">
                      {["usn", "name"].map((field) => (
                        <input
                          key={field}
                          ref={
                            field === "usn" && index === students.length - 1
                              ? lastStudentInput
                              : null
                          }
                          aria-label={field + " for student " + (index + 1)}
                          placeholder={field === "usn" ? "USN" : "Student name"}
                          value={student[field]}
                          onChange={(event) =>
                            setStudents(
                              students.map((item, position) =>
                                position === index
                                  ? { ...item, [field]: event.target.value }
                                  : item,
                              ),
                            )
                          }
                        />
                      ))}
                      <button
                        className="button secondary"
                        onClick={() =>
                          setStudents(
                            students.filter(
                              (_item, position) => position !== index,
                            ),
                          )
                        }
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  className="button secondary mr-2"
                  onClick={() => {
                    focusAddedStudent.current = true;
                    setStudents([...students, { usn: "", name: "" }]);
                  }}
                >
                  Add student manually
                </button>
                {incompleteStudent && (
                  <p className="muted">
                    Fill in the identifier and name for each student, or remove
                    the incomplete row.
                  </p>
                )}
              </>
            )}
            {count != null && <p className="muted">{count} students</p>}
            {!rosterId && reviewingCsv && (
              <p className="muted" role="status">
                {count
                  ? "Finish reviewing the CSV or choose Keep current roster to continue."
                  : "Preview the CSV and choose Use previewed students to continue."}
              </p>
            )}
            <button
              className="button"
              disabled={
                !count ||
                (!rosterId &&
                  (reviewingCsv || upload.isPending || incompleteStudent))
              }
              onClick={() => setStep(2)}
            >
              Continue
            </button>
          </>
        )}
        {step === 2 && (
          <>
            <label className="field">
              Scheduling mode
              <select
                value={config.schedulingMode}
                onChange={(event) =>
                  setConfigField("schedulingMode", event.target.value)
                }
              >
                <option value="target">Target session count</option>
                <option value="range">Date range</option>
              </select>
            </label>
            <label className="field">
              Start date
              <input
                type="date"
                value={config.startDate}
                onChange={(event) =>
                  setConfigField("startDate", event.target.value)
                }
              />
            </label>
            {config.schedulingMode === "target" ? (
              <label className="field">
                Target sessions
                <input
                  type="number"
                  min="1"
                  value={config.targetSessionCount}
                  onChange={(event) =>
                    setConfigField(
                      "targetSessionCount",
                      Number(event.target.value),
                    )
                  }
                />
              </label>
            ) : (
              <label className="field">
                End date
                <input
                  type="date"
                  value={config.endDate}
                  onChange={(event) =>
                    setConfigField("endDate", event.target.value)
                  }
                />
              </label>
            )}
            {config.weeklyTimetable.map((slot, index) => (
              <div key={index} className="flex flex-wrap items-end gap-3">
                <label className="field">
                  Day
                  <select
                    aria-label="Day"
                    value={slot.dayOfWeek}
                    onChange={(event) =>
                      setSlot(index, "dayOfWeek", Number(event.target.value))
                    }
                  >
                    {days.map((day, value) => (
                      <option key={day} value={value}>
                        {day}
                      </option>
                    ))}
                  </select>
                </label>
                {["startTime", "endTime"].map((field) => (
                  <label className="field" key={field}>
                    {field === "startTime" ? "Start time" : "End time"}
                    <input
                      type="time"
                      value={slot[field]}
                      onChange={(event) =>
                        setSlot(index, field, event.target.value)
                      }
                    />
                  </label>
                ))}
                <button
                  className="button secondary"
                  disabled={config.weeklyTimetable.length === 1}
                  onClick={() =>
                    setConfigField(
                      "weeklyTimetable",
                      config.weeklyTimetable.filter(
                        (_item, position) => position !== index,
                      ),
                    )
                  }
                >
                  Remove slot
                </button>
              </div>
            ))}
            <button
              className="button secondary mr-2"
              onClick={() =>
                setConfigField("weeklyTimetable", [
                  ...config.weeklyTimetable,
                  defaultSlot,
                ])
              }
            >
              Add slot
            </button>
            <button
              className="button"
              disabled={generate.isPending}
              onClick={() => generate.mutate()}
            >
              Preview schedule
            </button>
          </>
        )}
        {step === 3 && (
          <>
            <p>
              {preview.sessions.length} sessions · {preview.firstDate} to{" "}
              {preview.lastDate}
            </p>
            <ul className="max-h-64 overflow-auto">
              {preview.sessions.map((item, index) => (
                <li
                  key={item.startAt}
                  className="flex flex-wrap items-center justify-between gap-2 py-1"
                >
                  <span>
                    {item.scheduleDate} · {sessionTime(item.startAt)}–
                    {sessionTime(item.endAt)} ·{" "}
                    {(+new Date(item.endAt) - +new Date(item.startAt)) / 60000}{" "}
                    minutes
                  </span>
                  <button
                    className="button secondary"
                    onClick={() =>
                      setSessionEdit({
                        index,
                        scheduleDate: item.scheduleDate,
                        startTime: sessionTime(item.startAt),
                        endTime: sessionTime(item.endAt),
                        holidayOverride: !!item.holidayOverride,
                      })
                    }
                  >
                    Adjust session
                  </button>
                </li>
              ))}
            </ul>
            {sessionEdit && (
              <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  const {
                    index,
                    scheduleDate,
                    startTime,
                    endTime,
                    holidayOverride,
                  } = sessionEdit;
                  const endDate =
                    endTime === "00:00"
                      ? academicTime(scheduleDate + "T12:00:00+05:30")
                          .add(1, "day")
                          .format("YYYY-MM-DD")
                      : scheduleDate;
                  const sessions = preview.sessions
                    .map((item, position) =>
                      position === index
                        ? {
                            scheduleDate,
                            startAt: new Date(
                              scheduleDate + "T" + startTime + ":00+05:30",
                            ).toISOString(),
                            endAt: new Date(
                              endDate + "T" + endTime + ":00+05:30",
                            ).toISOString(),
                            holidayOverride,
                          }
                        : item,
                    )
                    .sort((a, b) => a.startAt.localeCompare(b.startAt));
                  setPreview({
                    ...preview,
                    sessions,
                    firstDate: sessions[0].scheduleDate,
                    lastDate: sessions.at(-1).scheduleDate,
                    adjusted: true,
                  });
                  setSessionEdit(null);
                }}
              >
                {Object.entries({
                  scheduleDate: "Session date",
                  startTime: "Session start",
                  endTime: "Session end",
                }).map(([field, label]) => (
                  <label className="field" key={field}>
                    {label}
                    <input
                      required
                      type={field === "scheduleDate" ? "date" : "time"}
                      value={sessionEdit[field]}
                      onChange={(event) =>
                        setSessionEdit({
                          ...sessionEdit,
                          [field]: event.target.value,
                        })
                      }
                    />
                  </label>
                ))}
                <label>
                  <input
                    type="checkbox"
                    checked={sessionEdit.holidayOverride}
                    onChange={(event) =>
                      setSessionEdit({
                        ...sessionEdit,
                        holidayOverride: event.target.checked,
                      })
                    }
                  />{" "}
                  Allow holiday session
                </label>
                <button
                  className="button"
                  disabled={
                    sessionEdit.endTime <= sessionEdit.startTime &&
                    !(
                      sessionEdit.endTime === "00:00" &&
                      sessionEdit.startTime !== "00:00"
                    )
                  }
                >
                  Apply adjustment
                </button>
              </form>
            )}
            {preview.excludedHolidays.map((item) => (
              <p key={item.date}>
                Excluded {item.date} · {item.name}
              </p>
            ))}
            {(!!preview.conflicts.length || preview.adjusted) && (
              <label className="block">
                <input
                  type="checkbox"
                  checked={acknowledge}
                  onChange={(event) => setAcknowledge(event.target.checked)}
                />{" "}
                {preview.conflicts.length
                  ? "Acknowledge " +
                    preview.conflicts.length +
                    " overlapping sessions"
                  : "Accept overlaps if the adjustment creates any"}
              </label>
            )}
            <button
              className="button"
              disabled={!!preview.conflicts.length && !acknowledge}
              onClick={() => setStep(4)}
            >
              Review class
            </button>
          </>
        )}
        {step === 4 && (
          <>
            <h2>{info.subjectName}</h2>
            <p>
              {count} students · {preview.sessions.length} sessions ·{" "}
              {preview.firstDate} to {preview.lastDate}
            </p>
            <button
              className="button"
              disabled={create.isPending}
              onClick={() => create.mutate()}
            >
              Create class
            </button>
          </>
        )}
        {step > 0 && (
          <button
            className="button secondary ml-2"
            onClick={() => setStep(step - 1)}
          >
            Back
          </button>
        )}
      </section>
    </>
  );
}

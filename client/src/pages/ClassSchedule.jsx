import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorState, Loading } from "../components/ui/Feedback";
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
const newSession = () => ({
  scheduleDate: today(),
  startTime: "09:00",
  endTime: "10:00",
  sessionType: "extra",
  holidayOverride: false,
  acknowledgeConflicts: false,
});

export default function ClassSchedule() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const [selected, setSelected] = useState(params.get("session") || "");
  const [draft, setDraft] = useState(null);
  const [review, setReview] = useState(false);
  const [config, setConfig] = useState(null);
  const [acknowledge, setAcknowledge] = useState(false);
  const [notice, setNotice] = useState("");
  const client = useQueryClient();
  const subject = useQuery({
    queryKey: ["class", id],
    queryFn: () => getData("/classes/" + id),
  });
  const sessions = useQuery({
    queryKey: ["classes", id, "sessions"],
    queryFn: () => getData("/classes/" + id + "/sessions"),
  });
  const session = sessions.data?.find((item) => item._id === selected);
  const values =
    draft ||
    (session
      ? {
          ...newSession(),
          scheduleDate: session.scheduleDate,
          startTime: sessionTime(session.startAt),
          endTime: sessionTime(session.endAt),
          sessionType: session.sessionType,
          holidayOverride: session.holidayOverride,
        }
      : null);
  const action = useMutation({
    mutationFn: (reason) => {
      if (reason)
        return writeData("patch", "/sessions/" + selected + "/cancel", {
          revision: session.revision,
          reason,
        });
      if (selected)
        return writeData("patch", "/sessions/" + selected + "/reschedule", {
          ...values,
          revision: session.revision,
        });
      return writeData("post", "/sessions", { ...values, classId: id });
    },
    onSuccess: () => {
      setSelected("");
      setDraft(null);
      setReview(false);
      setNotice("Schedule saved");
      return client.invalidateQueries();
    },
  });
  const preview = useMutation({
    mutationFn: () =>
      writeData(
        "post",
        "/classes/" + id + "/schedules/regeneration-preview",
        config,
      ),
  });
  const regenerate = useMutation({
    mutationFn: () =>
      writeData("post", "/classes/" + id + "/schedules/regenerate", {
        ...config,
        acknowledgeConflicts: acknowledge,
        replaced: preview.data.replaced.map(
          (item) => item._id + "/" + item.revision,
        ),
      }),
    onSuccess: () => {
      setConfig(null);
      preview.reset();
      setNotice("Timetable regenerated");
      return client.invalidateQueries();
    },
  });
  function open(item) {
    setSelected(item?._id || "");
    setDraft(item ? null : newSession());
    setReview(false);
    action.reset();
  }
  function changeConfig(field, value) {
    setConfig({ ...config, [field]: value });
    preview.reset();
    setAcknowledge(false);
  }
  if (subject.isPending || sessions.isPending) return <Loading />;
  const error =
    subject.error ||
    sessions.error ||
    action.error ||
    preview.error ||
    regenerate.error;
  if (!subject.data || !sessions.data) return <ErrorState error={error} />;
  const editable = subject.data.status === "active";
  return (
    <>
      <header className="page-heading">
        <div>
          <Link className="muted" to={`/teacher/classes/${id}/overview`}>
            ← Class overview
          </Link>
          <h1>Class schedule</h1>
          <p className="muted">{subject.data.subjectName}</p>
        </div>
        {editable && (
          <div className="flex flex-wrap gap-2">
            <button
              className="button secondary"
              onClick={() => {
                const {
                  schedulingMode,
                  endDate,
                  targetSessionCount,
                  weeklyTimetable,
                } = subject.data;
                const startDate = academicTime()
                  .add(1, "day")
                  .format("YYYY-MM-DD");
                const futureCount = sessions.data.filter(
                  (item) =>
                    item.status === "scheduled" &&
                    item.sessionType === "regular" &&
                    item.scheduleDate >= startDate,
                ).length;
                setConfig({
                  schedulingMode,
                  startDate,
                  endDate,
                  targetSessionCount: futureCount || targetSessionCount || 1,
                  weeklyTimetable,
                });
                preview.reset();
              }}
            >
              Regenerate timetable
            </button>
            <button className="button" onClick={() => open()}>
              Add session
            </button>
          </div>
        )}
      </header>
      {error && <ErrorState error={error} />}
      {notice && (
        <p role="status" className="mb-3">
          {notice}
        </p>
      )}
      {editable && values && (
        <section className="panel mb-4 space-y-3">
          <h2>{selected ? "Reschedule session" : "Add a session"}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {Object.entries({
              scheduleDate: "Date",
              startTime: "Start time",
              endTime: "End time",
            }).map(([field, label]) => (
              <label className="field" key={field}>
                {label}
                <input
                  type={field === "scheduleDate" ? "date" : "time"}
                  value={values[field]}
                  onChange={(event) => {
                    setDraft({ ...values, [field]: event.target.value });
                    setReview(false);
                  }}
                />
              </label>
            ))}
          </div>
          <label className="field">
            Session type
            <select
              value={values.sessionType}
              onChange={(event) => {
                setDraft({ ...values, sessionType: event.target.value });
                setReview(false);
              }}
            >
              <option value="regular">Regular</option>
              <option value="extra">Extra</option>
              <option value="compensatory">Compensatory</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-4">
            {[
              ["holidayOverride", "Allow scheduling on a holiday"],
              ["acknowledgeConflicts", "Confirm any overlapping sessions"],
            ].map(([field, label]) => (
              <label key={field}>
                <input
                  type="checkbox"
                  checked={values[field]}
                  onChange={(event) =>
                    setDraft({ ...values, [field]: event.target.checked })
                  }
                />{" "}
                {label}
              </label>
            ))}
          </div>
          {review && (
            <p>
              {values.scheduleDate} · {values.startTime}–{values.endTime} ·{" "}
              {values.sessionType}
            </p>
          )}
          <div className="flex gap-2">
            <button
              className="button"
              disabled={action.isPending}
              onClick={() => (review ? action.mutate() : setReview(true))}
            >
              {review ? "Save session" : "Review change"}
            </button>
            <button
              className="button secondary"
              onClick={() => {
                setDraft(null);
                setSelected("");
              }}
            >
              Close
            </button>
          </div>
        </section>
      )}
      {editable && config && (
        <section className="panel mb-4 space-y-3">
          <h2>Preview future timetable</h2>
          <label className="field">
            Starting from
            <input
              type="date"
              value={config.startDate}
              onChange={(event) =>
                changeConfig("startDate", event.target.value)
              }
            />
          </label>
          {config.schedulingMode === "target" ? (
            <label className="field">
              Future regular sessions
              <input
                type="number"
                min="1"
                value={config.targetSessionCount}
                onChange={(event) =>
                  changeConfig("targetSessionCount", Number(event.target.value))
                }
              />
            </label>
          ) : (
            <label className="field">
              End date
              <input
                type="date"
                value={config.endDate || ""}
                onChange={(event) =>
                  changeConfig("endDate", event.target.value)
                }
              />
            </label>
          )}
          {config.weeklyTimetable.map((slot, index) => (
            <div className="flex flex-wrap gap-2" key={index}>
              <select
                aria-label={"Weekday for slot " + (index + 1)}
                value={slot.dayOfWeek}
                onChange={(event) =>
                  changeConfig(
                    "weeklyTimetable",
                    config.weeklyTimetable.map((item, position) =>
                      position === index
                        ? { ...item, dayOfWeek: Number(event.target.value) }
                        : item,
                    ),
                  )
                }
              >
                {days.map((day, position) => (
                  <option key={day} value={position}>
                    {day}
                  </option>
                ))}
              </select>
              {["startTime", "endTime"].map((field) => (
                <input
                  key={field}
                  aria-label={field + " for slot " + (index + 1)}
                  type="time"
                  value={slot[field]}
                  onChange={(event) =>
                    changeConfig(
                      "weeklyTimetable",
                      config.weeklyTimetable.map((item, position) =>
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
                disabled={config.weeklyTimetable.length < 2}
                onClick={() =>
                  changeConfig(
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
              changeConfig("weeklyTimetable", [
                ...config.weeklyTimetable,
                { dayOfWeek: 1, startTime: "09:00", endTime: "10:00" },
              ])
            }
          >
            Add slot
          </button>
          <button
            className="button secondary mr-2"
            disabled={preview.isPending}
            onClick={() => preview.mutate()}
          >
            Preview timetable
          </button>
          <button className="button secondary" onClick={() => setConfig(null)}>
            Close
          </button>
          {preview.data && (
            <>
              <p>
                {preview.data.replaced.length} sessions to replace ·{" "}
                {preview.data.sessions.length} new sessions
              </p>
              <ul className="max-h-40 overflow-auto">
                {preview.data.sessions.map((item) => (
                  <li key={item.startAt}>
                    {item.scheduleDate} · {sessionTime(item.startAt)}–
                    {sessionTime(item.endAt)}
                  </li>
                ))}
              </ul>
              {!!preview.data.conflicts.length && (
                <label className="block">
                  <input
                    type="checkbox"
                    checked={acknowledge}
                    onChange={(event) => setAcknowledge(event.target.checked)}
                  />{" "}
                  Confirm {preview.data.conflicts.length} scheduling conflicts
                </label>
              )}
              <button
                className="button"
                disabled={
                  regenerate.isPending ||
                  (!!preview.data.conflicts.length && !acknowledge)
                }
                onClick={() => regenerate.mutate()}
              >
                Apply timetable
              </button>
            </>
          )}
        </section>
      )}
      <section className="panel">
        <h2 className="mb-3">Sessions</h2>
        {sessions.data.map((item) => (
          <article
            className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 py-3 dark:border-slate-700"
            key={item._id}
          >
            <div>
              <strong>
                {item.scheduleDate} · {sessionTime(item.startAt)}–
                {sessionTime(item.endAt)}
              </strong>
              <p className="muted capitalize">
                {item.status} · {item.sessionType}
                {item.cancelledReason ? " · " + item.cancelledReason : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                className="button secondary"
                to={"/teacher/attendance/" + item._id}
              >
                Attendance
              </Link>
              {editable && item.status === "scheduled" && (
                <>
                  <button
                    className="button secondary"
                    onClick={() => open(item)}
                  >
                    Reschedule
                  </button>
                  <button
                    className="button secondary"
                    disabled={action.isPending}
                    onClick={() => {
                      const reason = window.prompt(
                        "Reason for cancelling this session",
                      );
                      if (reason?.trim())
                        writeData(
                          "patch",
                          "/sessions/" + item._id + "/cancel",
                          { revision: item.revision, reason },
                        )
                          .then(() => {
                            setNotice(
                              "Session cancelled. Add a compensatory session if needed.",
                            );
                            client.invalidateQueries();
                          })
                          .catch((failure) =>
                            setNotice(
                              failure.response?.data?.message ||
                                failure.message,
                            ),
                          );
                    }}
                  >
                    Cancel session
                  </button>
                </>
              )}
            </div>
          </article>
        ))}
      </section>
    </>
  );
}

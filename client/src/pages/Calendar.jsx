import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { getData, writeData } from "../services/api";
import { academicTime, sessionTime, today } from "../utils/dates";
import { ErrorState, Loading } from "../components/ui/Feedback";

function newHoliday(isAdmin) {
  return {
    name: "",
    reason: "",
    startDate: today(),
    endDate: today(),
    type: "holiday",
    scope: isAdmin ? "institution" : "classes",
    classIds: [],
  };
}

export default function Calendar({ isAdmin = false }) {
  const [mode, setMode] = useState("month");
  const [anchor, setAnchor] = useState(today);
  const [filter, setFilter] = useState({});
  const [holiday, setHoliday] = useState(null);
  const [action, setAction] = useState("keep");
  const client = useQueryClient();
  const reference = academicTime(anchor + "T12:00:00+05:30");
  const start = reference.startOf(mode).startOf("week");
  const end = reference.endOf(mode).endOf("week");
  const from = start.format("YYYY-MM-DD");
  const to = end.format("YYYY-MM-DD");
  const dates = Array.from(
    { length: end.diff(start, "day") + 1 },
    (_item, index) => start.add(index, "day"),
  );
  const query = useQuery({
    queryKey: ["calendar", from, to, filter],
    queryFn: () => getData("/calendar", { from, to, ...filter }),
  });
  const classes = useQuery({
    queryKey: ["classes", "active"],
    queryFn: () => getData("/classes", { status: "active" }),
  });
  const preview = useMutation({
    mutationFn: () => writeData("post", "/holidays/impact-preview", holiday),
  });
  const update = useMutation({
    mutationFn: (remove) => {
      const path = "/holidays" + (holiday._id ? "/" + holiday._id : "");
      return writeData(
        remove ? "delete" : holiday._id ? "patch" : "post",
        path,
        {
          ...holiday,
          action,
          affected: (preview.data || []).map(
            (item) => item._id + "/" + item.revision,
          ),
        },
      );
    },
    onSuccess: () => {
      setHoliday(null);
      client.invalidateQueries();
    },
  });
  function edit(item) {
    setHoliday(item);
    setAction("keep");
    preview.reset();
    update.reset();
  }
  function field(name, value) {
    setHoliday({ ...holiday, [name]: value });
    preview.reset();
  }
  const error = query.error || classes.error || preview.error || update.error;
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Academic calendar</h1>
          <p className="muted">
            Review class sessions, holidays, and examinations.
          </p>
        </div>
        <button className="button" onClick={() => edit(newHoliday(isAdmin))}>
          <Plus size={16} />
          Add calendar event
        </button>
      </header>
      {error && <ErrorState error={error} />}
      {holiday && (
        <section className="panel mb-5">
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              preview.mutate();
            }}
          >
            <h2>
              {holiday._id ? "Edit calendar event" : "New calendar event"}
            </h2>
            <div className="grid gap-3 md:grid-cols-3">
              {Object.entries({
                name: "Event name",
                reason: "Reason",
                startDate: "Start date",
                endDate: "End date",
              }).map(([name, label]) => (
                <label className="field" key={name}>
                  {label}
                  <input
                    required={name !== "reason"}
                    type={name.endsWith("Date") ? "date" : "text"}
                    value={holiday[name]}
                    onChange={(event) => field(name, event.target.value)}
                  />
                </label>
              ))}
              <label className="field">
                Type
                <select
                  value={holiday.type}
                  onChange={(event) => field("type", event.target.value)}
                >
                  <option value="holiday">Holiday</option>
                  <option value="examination">Examination</option>
                </select>
              </label>
              {isAdmin && (
                <label className="field">
                  Applies to
                  <select
                    value={holiday.scope}
                    onChange={(event) => field("scope", event.target.value)}
                  >
                    <option value="institution">All classes</option>
                    <option value="classes">Selected classes</option>
                  </select>
                </label>
              )}
              {holiday.scope === "classes" && (
                <label className="field">
                  Classes
                  <select
                    multiple
                    value={holiday.classIds}
                    onChange={(event) =>
                      field(
                        "classIds",
                        [...event.target.selectedOptions].map(
                          (option) => option.value,
                        ),
                      )
                    }
                  >
                    {classes.data?.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.subjectName} · {item.section}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="button secondary" disabled={preview.isPending}>
                Preview impact
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={() => setHoliday(null)}
              >
                Close
              </button>
              {holiday._id && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    if (window.confirm("Remove this calendar event?"))
                      update.mutate(true);
                  }}
                >
                  Remove event
                </button>
              )}
            </div>
          </form>
          {preview.data && (
            <div className="mt-4 space-y-3">
              <p>{preview.data.length} upcoming sessions affected</p>
              <ul className="max-h-48 overflow-auto">
                {preview.data.map((item) => (
                  <li key={item._id}>
                    {item.classId.subjectName} · {item.scheduleDate} ·{" "}
                    {sessionTime(item.startAt)}
                  </li>
                ))}
              </ul>
              {!!preview.data.length && (
                <label className="field">
                  Affected sessions
                  <select
                    value={action}
                    onChange={(event) => setAction(event.target.value)}
                  >
                    <option value="keep">Keep sessions scheduled</option>
                    <option value="cancel">Cancel affected sessions</option>
                  </select>
                </label>
              )}
              <button
                className="button"
                disabled={update.isPending}
                onClick={() => update.mutate(false)}
              >
                Save event
              </button>
            </div>
          )}
        </section>
      )}
      <div className="panel mb-4 flex flex-wrap items-center gap-3">
        <button
          className="icon-button"
          aria-label="Previous period"
          onClick={() =>
            setAnchor(reference.subtract(1, mode).format("YYYY-MM-DD"))
          }
        >
          <ChevronLeft />
        </button>
        <strong>{reference.format("MMMM YYYY")}</strong>
        <button
          className="icon-button"
          aria-label="Next period"
          onClick={() => setAnchor(reference.add(1, mode).format("YYYY-MM-DD"))}
        >
          <ChevronRight />
        </button>
        <button className="button secondary" onClick={() => setAnchor(today())}>
          Today
        </button>
        <select
          aria-label="Calendar view"
          value={mode}
          onChange={(event) => setMode(event.target.value)}
        >
          <option value="month">Month</option>
          <option value="week">Week</option>
        </select>
        <select
          aria-label="Class filter"
          value={filter.classId || ""}
          onChange={(event) =>
            setFilter({ ...filter, classId: event.target.value || undefined })
          }
        >
          <option value="">All classes</option>
          {classes.data?.map((item) => (
            <option key={item._id} value={item._id}>
              {item.subjectName} · {item.section}
            </option>
          ))}
        </select>
        <select
          aria-label="Session status"
          value={filter.status || ""}
          onChange={(event) =>
            setFilter({ ...filter, status: event.target.value || undefined })
          }
        >
          <option value="">All statuses</option>
          <option value="scheduled">Scheduled</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        {["semester", "section"].map((name) => (
          <select
            aria-label={name === "semester" ? "Semester" : "Section"}
            key={name}
            value={filter[name] || ""}
            onChange={(event) =>
              setFilter({ ...filter, [name]: event.target.value || undefined })
            }
          >
            <option value="">
              All {name === "semester" ? "semesters" : "sections"}
            </option>
            {[...new Set(classes.data?.map((item) => item[name]) || [])]
              .sort()
              .map((value) => (
                <option key={value}>{value}</option>
              ))}
          </select>
        ))}
      </div>
      {query.isPending && <Loading />}
      {query.data && (
        <div className="overflow-x-auto">
          <div className="grid min-w-[720px] grid-cols-7 gap-px rounded-lg border border-slate-200 bg-slate-200 dark:border-slate-700 dark:bg-slate-700">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div
                className="bg-white p-2 text-center text-sm dark:bg-slate-800"
                key={day}
              >
                {day}
              </div>
            ))}
            {dates.map((date) => {
              const key = date.format("YYYY-MM-DD");
              return (
                <div
                  className="min-h-28 bg-white p-2 dark:bg-slate-800"
                  key={key}
                >
                  <p className="muted mb-2">
                    {date.format("D")}
                    {key === today() && " · Today"}
                  </p>
                  {query.data.holidays
                    .filter(
                      (item) =>
                        item.startDate <= key &&
                        item.endDate >= key &&
                        (!filter.classId ||
                          item.scope === "institution" ||
                          item.classIds.includes(filter.classId)),
                    )
                    .map((item) => {
                      const style =
                        "mb-1 block w-full rounded bg-amber-100 p-1 text-left text-xs text-amber-950";
                      const label = item.name + " · " + item.type;
                      return isAdmin || item.canEdit ? (
                        <button
                          onClick={() => edit(item)}
                          className={style}
                          key={item._id}
                        >
                          {label}
                        </button>
                      ) : (
                        <div className={style} key={item._id}>
                          {label}
                        </div>
                      );
                    })}
                  {query.data.sessions
                    .filter((item) => item.scheduleDate === key)
                    .map((item) =>
                      isAdmin ? (
                        <div
                          className="mb-1 block border-l-2 p-1 text-xs"
                          style={{ borderColor: item.subject.color }}
                          key={item._id}
                        >
                          {sessionTime(item.startAt)} {item.subject.subjectName}{" "}
                          · {item.status}
                        </div>
                      ) : (
                        <Link
                          to={
                            item.status === "scheduled"
                              ? "/teacher/classes/" +
                                item.classId +
                                "/schedule?session=" +
                                item._id
                              : "/teacher/attendance/" + item._id
                          }
                          className="mb-1 block border-l-2 p-1 text-xs"
                          style={{ borderColor: item.subject.color }}
                          key={item._id}
                        >
                          {sessionTime(item.startAt)} {item.subject.subjectName}{" "}
                          · {item.status}
                        </Link>
                      ),
                    )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

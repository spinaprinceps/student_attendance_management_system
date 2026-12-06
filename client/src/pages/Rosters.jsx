import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorState, Loading } from "../components/ui/Feedback";
import { getData, writeData } from "../services/api";

function RosterEditor({ initial, onClose }) {
  const [name, setName] = useState(initial.name || "");
  const [selected, setSelected] = useState(initial.studentIds || []);
  const [search, setSearch] = useState("");
  const client = useQueryClient();
  const students = useQuery({
    queryKey: ["students", "roster", search],
    queryFn: () => getData("/students", { search, limit: 100 }),
  });
  const save = useMutation({
    mutationFn: () =>
      writeData(
        initial._id ? "patch" : "post",
        "/rosters" + (initial._id ? "/" + initial._id : ""),
        { ...initial, name, studentIds: selected.map((item) => item._id) },
      ),
    onSuccess: () => {
      client.invalidateQueries();
      onClose();
    },
  });
  return (
    <form
      className="panel mb-4 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <h2>{initial._id ? "Edit roster" : "Create roster"}</h2>
      <label className="field">
        Name
        <input
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="field">
        Find students
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <p className="muted">{selected.length} selected</p>
      <ul className="max-h-64 overflow-auto">
        {students.data?.items.map((item) => {
          const checked = selected.some((student) => student._id === item._id);
          return (
            <li key={item._id}>
              <label className="block py-1">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setSelected(
                      checked
                        ? selected.filter((student) => student._id !== item._id)
                        : [...selected, item],
                    )
                  }
                />{" "}
                {item.usn} · {item.name}
              </label>
            </li>
          );
        })}
      </ul>
      {students.isError && <ErrorState error={students.error} />}
      {save.isError && <ErrorState error={save.error} />}
      <button className="button mr-2" disabled={save.isPending}>
        Save roster
      </button>
      <button type="button" className="button secondary" onClick={onClose}>
        Close
      </button>
    </form>
  );
}

export default function Rosters() {
  const [selected, setSelected] = useState(null);
  const query = useQuery({
    queryKey: ["rosters"],
    queryFn: () => getData("/rosters"),
  });
  const roster = useQuery({
    queryKey: ["roster", selected],
    queryFn: () => getData("/rosters/" + selected),
    enabled: !!selected,
  });
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Student rosters</h1>
          <p className="muted">
            Manage groups you can reuse when creating classes.
          </p>
        </div>
        <button className="button" onClick={() => setSelected("")}>
          Create roster
        </button>
      </header>
      {selected === "" && (
        <RosterEditor
          key="new"
          initial={{}}
          onClose={() => setSelected(null)}
        />
      )}
      {selected &&
        (roster.isPending ? (
          <Loading />
        ) : roster.isError ? (
          <ErrorState error={roster.error} />
        ) : (
          <RosterEditor
            key={selected}
            initial={roster.data}
            onClose={() => setSelected(null)}
          />
        ))}
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} />
      ) : (
        <section className="panel">
          {!query.data.length && <p className="muted">No rosters yet.</p>}
          {query.data.map((item) => (
            <article
              className="flex items-center justify-between gap-3 border-b border-slate-200 py-3 dark:border-slate-700"
              key={item._id}
            >
              <div>
                <h2>{item.name}</h2>
                <p className="muted">{item.studentIds.length} students</p>
              </div>
              <button
                className="button secondary"
                onClick={() => setSelected(item._id)}
              >
                Edit roster
              </button>
            </article>
          ))}
        </section>
      )}
    </>
  );
}

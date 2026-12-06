import { useOutletContext } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getData } from "../services/api";

export default function Settings() {
  const { dark, toggleTheme } = useOutletContext();
  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => getData("/health"),
  });
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Settings</h1>
          <p className="muted">Workspace preferences and connection status.</p>
        </div>
      </header>
      <section className="panel space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2>Appearance</h2>
            <p className="muted">Use a light or dark theme on this device.</p>
          </div>
          <button className="button secondary" onClick={toggleTheme}>
            {dark ? "Switch to light" : "Switch to dark"}
          </button>
        </div>
        <div>
          <h2>Academic timezone</h2>
          <p className="muted">{health.data?.timezone || "Asia/Kolkata"}</p>
        </div>
        <div>
          <h2>Minimum attendance</h2>
          <p className="muted">85% of eligible completed sessions.</p>
        </div>
        <div>
          <h2>Database</h2>
          <p className="muted">
            {health.isPending
              ? "Checking connection…"
              : health.isError
                ? "Connection unavailable"
                : "Connected"}
          </p>
        </div>
      </section>
    </>
  );
}

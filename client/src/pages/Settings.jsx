import { useNavigate, useOutletContext } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getData, writeData } from "../services/api";
import { clearAccountSession } from "../services/accountSession";
import { ErrorState } from "../components/ui/Feedback";

export default function Settings() {
  const { dark, toggleTheme } = useOutletContext();
  const client = useQueryClient();
  const navigate = useNavigate();
  const password = useMutation({
    mutationFn: (data) => writeData("post", "/auth/password", data),
    onSuccess: async () => {
      await clearAccountSession(client);
      navigate("/login", { replace: true, state: { passwordChanged: true } });
    },
  });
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
      <form
        className="panel mt-4 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          password.mutate(
            Object.fromEntries(new FormData(event.currentTarget)),
          );
        }}
      >
        <h2>Change password</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="field">
            Current password
            <input
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              maxLength={256}
            />
          </label>
          <label className="field">
            New password (at least 12 characters)
            <input
              name="newPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={256}
            />
          </label>
        </div>
        {password.error && <ErrorState error={password.error} />}
        <button className="button" disabled={password.isPending}>
          Change password
        </button>
      </form>
    </>
  );
}

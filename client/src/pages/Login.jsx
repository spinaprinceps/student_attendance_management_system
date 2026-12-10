import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { AuthLayout } from "../components/layout/AuthLayout";
import { ErrorState, Loading } from "../components/ui/Feedback";
import { errorMessage, writeData } from "../services/api";
import {
  accountSessionKey,
  useAccountSession,
} from "../services/accountSession";
import NotFound from "./NotFound";

const legacyTeacherPath =
  /^\/(attendance|classes|reports|calendar|students|rosters|analytics|settings)(\/|$)/;
const portals = [
  ["admin", "Admin"],
  ["teacher", "Teacher"],
  ["student", "Student"],
];

export function PortalEntry({ legacy }) {
  const location = useLocation();
  if (!legacy) return <Navigate to="/login" replace />;
  if (legacyTeacherPath.test(location.pathname))
    return (
      <Navigate
        to={"/teacher" + location.pathname + location.search + location.hash}
        replace
      />
    );
  return <NotFound />;
}

export function RequirePortal({ role }) {
  const session = useAccountSession();
  const location = useLocation();
  if (session.isPending)
    return (
      <main>
        <Loading />
      </main>
    );
  if (session.isError)
    return (
      <main>
        <ErrorState error={session.error} retry={session.refetch} />
      </main>
    );
  if (!session.data) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search + location.hash }}
      />
    );
  }
  if (session.data.role !== role)
    return <Navigate to={"/" + session.data.role} replace />;
  return <Outlet />;
}

export default function Login() {
  const client = useQueryClient();
  const location = useLocation();
  const session = useAccountSession();
  const from = location.state?.from;
  const requestedPath = from?.split(/[?#]/, 1)[0];
  const requestedRole = requestedPath?.split("/")[1];
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  async function signIn(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const account = await writeData("post", "/auth/login", {
        role: form.get("role"),
        email: form.get("email"),
        password: form.get("password"),
      });
      await client.cancelQueries();
      client.getMutationCache().clear();
      client.removeQueries({
        predicate: (query) => query.queryKey[0] !== accountSessionKey[0],
      });
      client.setQueryData(accountSessionKey, account);
    } catch (failure) {
      setError(failure);
    } finally {
      setPending(false);
    }
  }

  if (session.data) {
    const home = "/" + session.data.role;
    const inPortal =
      requestedPath === home || requestedPath?.startsWith(home + "/");
    return <Navigate to={inPortal ? from : home} replace />;
  }

  return (
    <AuthLayout title="Sign in">
      {location.state?.passwordChanged && (
        <p className="muted mb-4" role="status">
          Password changed. Sign in with your new password.
        </p>
      )}
      <form className="space-y-4" onSubmit={signIn}>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Sign in as</legend>
          <div className="grid grid-cols-3 gap-2">
            {portals.map(([role, label]) => (
              <label className="cursor-pointer" key={role}>
                <input
                  type="radio"
                  name="role"
                  value={role}
                  defaultChecked={requestedRole === role}
                  className="peer sr-only"
                  required
                />
                <span className="block rounded-md border border-slate-300 px-2 py-2 text-center text-sm font-medium peer-checked:border-indigo-600 peer-checked:bg-indigo-50 peer-checked:text-indigo-800 peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 peer-focus-visible:ring-offset-2">
                  {label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="field">
          Email
          <input
            name="email"
            type="email"
            autoComplete="username"
            maxLength={254}
            required
          />
        </label>
        <label className="field">
          Password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            maxLength={256}
            required
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage(error)}
          </p>
        )}
        <button
          className="button w-full"
          disabled={pending || session.isPending}
        >
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </AuthLayout>
  );
}

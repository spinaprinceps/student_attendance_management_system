import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { GraduationCap } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { ErrorState, Loading } from "../components/ui/Feedback";
import { errorMessage, writeData } from "../services/api";
import {
  teacherSessionKey,
  useTeacherSession,
} from "../services/teacherSession";

export function RequireTeacher() {
  const session = useTeacherSession();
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
  return <Outlet />;
}

export default function Login() {
  const client = useQueryClient();
  const location = useLocation();
  const session = useTeacherSession();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  async function signIn(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const teacher = await writeData("post", "/auth/login", {
        email: form.get("email"),
        password: form.get("password"),
      });
      await client.cancelQueries({ queryKey: teacherSessionKey });
      client.setQueryData(teacherSessionKey, teacher);
    } catch (failure) {
      setError(failure);
    } finally {
      setPending(false);
    }
  }

  if (session.data)
    return <Navigate to={location.state?.from || "/"} replace />;

  return (
    <main className="grid min-h-screen place-items-center bg-indigo-50/60">
      <section
        aria-labelledby="login-title"
        className="panel w-full max-w-sm shadow-sm sm:p-8"
      >
        <div className="mb-6 flex items-center gap-3">
          <span className="brand-icon" aria-hidden="true">
            <GraduationCap size={24} />
          </span>
          <div>
            <h1 id="login-title" className="text-2xl">
              Teacher sign-in
            </h1>
            <p className="muted">Attendance workspace</p>
          </div>
        </div>
        <form className="space-y-4" onSubmit={signIn}>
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
      </section>
    </main>
  );
}

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { AuthLayout } from "../components/layout/AuthLayout";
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
    <AuthLayout title="Teacher sign-in">
      {location.state?.registeredEmail && (
        <p role="status" className="mb-4 text-sm text-emerald-700">
          Account created. Sign in with your new password.
        </p>
      )}
      <form className="space-y-4" onSubmit={signIn}>
        <label className="field">
          Email
          <input
            name="email"
            type="email"
            autoComplete="username"
            defaultValue={location.state?.registeredEmail}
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
      <p className="muted mt-4 text-sm">
        New here?{" "}
        <Link
          className="font-medium text-indigo-700 underline"
          to="/signup"
          state={{ from: location.state?.from }}
        >
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}

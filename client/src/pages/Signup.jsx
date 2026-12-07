import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AuthLayout } from "../components/layout/AuthLayout";
import { errorMessage, writeData } from "../services/api";
import { useTeacherSession } from "../services/teacherSession";

export default function Signup() {
  const location = useLocation();
  const navigate = useNavigate();
  const session = useTeacherSession();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const from = location.state?.from;

  async function signUp(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = form.get("password");
    if (password !== form.get("confirmPassword")) {
      setError("Passwords do not match.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const account = await writeData("post", "/auth/signup", {
        email: form.get("email"),
        password,
      });
      navigate("/login", {
        replace: true,
        state: { from, registeredEmail: account.email },
      });
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  if (session.data) return <Navigate to={from || "/"} replace />;

  return (
    <AuthLayout title="Create a teacher account">
      <p className="muted mb-4 text-sm">
        Teacher accounts have access to the shared attendance workspace.
      </p>
      <form className="space-y-4" onSubmit={signUp}>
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
            autoComplete="new-password"
            aria-describedby="signup-password-help"
            minLength={12}
            maxLength={256}
            required
          />
          <span id="signup-password-help" className="muted text-sm">
            Use at least 12 characters.
          </span>
        </label>
        <label className="field">
          Confirm password
          <input
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={256}
            required
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <button
          className="button w-full"
          disabled={pending || session.isPending}
        >
          {pending ? "Creating account…" : "Create account"}
        </button>
      </form>
      <p className="muted mt-4 text-sm">
        Already have an account?{" "}
        <Link
          className="font-medium text-indigo-700 underline"
          to="/login"
          state={{ from }}
        >
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}

import { GraduationCap } from "lucide-react";

export function AuthLayout({ title, children }) {
  return (
    <main className="grid min-h-screen place-items-center bg-indigo-50/60 p-4">
      <section
        aria-labelledby="auth-title"
        className="panel w-full max-w-sm shadow-sm sm:p-8"
      >
        <div className="mb-6 flex items-center gap-3">
          <span className="brand-icon" aria-hidden="true">
            <GraduationCap size={24} />
          </span>
          <div>
            <h1 id="auth-title" className="text-2xl">
              {title}
            </h1>
            <p className="muted">Attendance workspace</p>
          </div>
        </div>
        {children}
      </section>
    </main>
  );
}

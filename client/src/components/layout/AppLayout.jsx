import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  LayoutDashboard,
  BookOpen,
  Users,
  ClipboardCheck,
  Layers,
  ChartNoAxesCombined,
  FileDown,
  Settings,
  Menu,
  Moon,
  Sun,
  GraduationCap,
  LogOut,
} from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { clearTeacherSession } from "../../services/teacherSession";

const navigation = [
  [
    "Overview",
    [
      ["/", "Dashboard", LayoutDashboard],
      ["/attendance", "Daily attendance", ClipboardCheck],
      ["/calendar", "Calendar", CalendarDays],
    ],
  ],
  [
    "Management",
    [
      ["/classes", "My classes", BookOpen],
      ["/students", "Students", Users],
      ["/rosters", "Student rosters", Layers],
    ],
  ],
  [
    "Insights",
    [
      ["/analytics", "Analytics", ChartNoAxesCombined],
      ["/reports", "Reports", FileDown],
    ],
  ],
  ["Preferences", [["/settings", "Settings", Settings]]],
];

export function AppLayout() {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(localStorage.getItem("theme") === "dark");
  const signOut = useMutation({
    mutationFn: async () => {
      try {
        await api.post("/auth/logout");
      } catch (error) {
        if (error.response?.status !== 401) throw error;
      }
    },
    onSuccess: () => clearTeacherSession(client),
  });
  function toggleTheme() {
    localStorage.setItem("theme", dark ? "light" : "dark");
    setDark(!dark);
  }
  return (
    <div className={dark ? "app dark" : "app"}>
      <aside className={`sidebar ${open ? "is-open" : ""}`}>
        <NavLink to="/" className="brand">
          <span className="brand-icon">
            <GraduationCap size={22} />
          </span>
          Attendance
        </NavLink>
        <div className="workspace-label">TEACHER WORKSPACE</div>
        <nav aria-label="Main navigation">
          {navigation.map(([group, links]) => (
            <div className="nav-group" key={group}>
              <p>{group}</p>
              {links.map(([path, label, Icon]) => (
                <NavLink
                  end={path === "/"}
                  to={path}
                  key={path}
                  onClick={() => setOpen(false)}
                >
                  <Icon size={18} />
                  {label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <button className="theme-toggle" onClick={toggleTheme}>
          {dark ? <Sun size={18} /> : <Moon size={18} />}
          {dark ? "Light theme" : "Dark theme"}
        </button>
        <button
          className="flex items-center gap-3 p-3 text-[13px]"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate()}
        >
          <LogOut size={18} />
          {signOut.isPending ? "Signing out…" : "Sign out"}
        </button>
        {signOut.isError && (
          <p role="alert" className="muted px-3">
            {errorMessage(signOut.error)}
          </p>
        )}
        <div className="sidebar-footer">Local teacher workspace</div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label="Toggle navigation"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Menu />
          </button>
          <span>Academic workspace</span>
          <span className="muted text-sm">Asia/Kolkata · IST</span>
        </header>
        <main>
          <Outlet context={{ dark, toggleTheme }} />
        </main>
      </div>
    </div>
  );
}

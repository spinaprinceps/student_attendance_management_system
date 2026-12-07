import { useState } from "react";
import { matchPath, NavLink, Outlet, useLocation } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  BookOpen,
  Users,
  ClipboardCheck,
  Layers,
  ChartNoAxesCombined,
  FileDown,
  Settings,
  Menu,
  ChevronDown,
  Ellipsis,
  CircleUserRound,
  GraduationCap,
  LogOut,
} from "lucide-react";
import { api, errorMessage } from "../../services/api";
import { clearTeacherSession } from "../../services/teacherSession";

const primaryLinks = [
  ["/attendance", "Today", ClipboardCheck],
  ["/classes", "My classes", BookOpen],
  ["/reports", "Reports", FileDown],
];

const moreLinks = [
  ["/calendar", "Calendar", CalendarDays],
  ["/students", "Students", Users],
  ["/rosters", "Student rosters", Layers],
  ["/analytics", "Analytics", ChartNoAxesCombined],
];

export function AppLayout() {
  const client = useQueryClient();
  const { pathname } = useLocation();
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
  const inMore = moreLinks.some(([path]) =>
    matchPath({ path, end: false }, pathname),
  );
  const inSettings = pathname === "/settings";

  function renderLinks(links) {
    return links.map(([path, label, Icon]) => (
      <NavLink
        className="sidebar-item"
        to={path}
        key={path}
        onClick={() => setOpen(false)}
      >
        <Icon size={18} aria-hidden="true" />
        {label}
      </NavLink>
    ));
  }

  return (
    <div className={dark ? "app dark" : "app"}>
      <aside
        id="workspace-sidebar"
        className={`sidebar ${open ? "is-open" : ""}`}
      >
        <NavLink
          to="/"
          end
          className="brand"
          aria-label="Attendance dashboard"
          onClick={() => setOpen(false)}
        >
          <span className="brand-icon" aria-hidden="true">
            <GraduationCap size={22} />
          </span>
          Attendance
        </NavLink>
        <nav aria-label="Main navigation" className="sidebar-nav">
          {renderLinks(primaryLinks)}
          <details
            key={inMore ? pathname : "more"}
            open={inMore}
            className="sidebar-disclosure"
          >
            <summary className="sidebar-item">
              <Ellipsis size={18} aria-hidden="true" />
              More
              <ChevronDown
                size={15}
                className="sidebar-chevron"
                aria-hidden="true"
              />
            </summary>
            <div className="sidebar-submenu">{renderLinks(moreLinks)}</div>
          </details>
        </nav>
        <details
          key={inSettings ? "settings" : "account"}
          open={inSettings}
          className="sidebar-disclosure sidebar-account"
        >
          <summary className="sidebar-item">
            <CircleUserRound size={18} aria-hidden="true" />
            Account
            <ChevronDown
              size={15}
              className="sidebar-chevron"
              aria-hidden="true"
            />
          </summary>
          <div className="sidebar-submenu">
            {renderLinks([["/settings", "Settings", Settings]])}
            <button
              type="button"
              className="sidebar-item"
              disabled={signOut.isPending}
              onClick={() => signOut.mutate()}
            >
              <LogOut size={18} aria-hidden="true" />
              {signOut.isPending ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </details>
        {signOut.isError && (
          <p role="alert" className="muted px-3">
            {errorMessage(signOut.error)}
          </p>
        )}
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label="Toggle navigation"
            aria-controls="workspace-sidebar"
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

import { Suspense, useState } from "react";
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
import { clearAccountSession } from "../../services/accountSession";
import { Loading } from "../ui/Feedback";

const teacherLinks = [
  ["/attendance", "Today", ClipboardCheck],
  ["/classes", "My classes", BookOpen],
  ["/reports", "Reports", FileDown],
];

const teacherMoreLinks = [
  ["/calendar", "Calendar", CalendarDays],
  ["/students", "Students", Users],
  ["/rosters", "Student rosters", Layers],
  ["/analytics", "Analytics", ChartNoAxesCombined],
];

const portalLinks = {
  teacher: teacherLinks,
  admin: [
    ["", "Class assignments", BookOpen],
    ["/accounts", "Accounts", CircleUserRound],
    ["/students", "Student records", Users],
    ["/calendar", "Calendar", CalendarDays],
    ["/reports", "Reports", FileDown],
  ],
  student: [
    ["", "My attendance", ClipboardCheck],
    ["/timetable", "Timetable", CalendarDays],
  ],
};

const portalNames = {
  teacher: "Teacher workspace",
  admin: "Admin workspace",
  student: "Student portal",
};

export function AppLayout({ role }) {
  const client = useQueryClient();
  const { pathname } = useLocation();
  const base = "/" + role;
  const moreLinks = role === "teacher" ? teacherMoreLinks : [];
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
    onSuccess: () => clearAccountSession(client),
  });
  function toggleTheme() {
    localStorage.setItem("theme", dark ? "light" : "dark");
    setDark(!dark);
  }
  const inMore = moreLinks.some(([path]) =>
    matchPath({ path: base + path, end: false }, pathname),
  );
  const inSettings = pathname === base + "/settings";

  function renderLinks(links) {
    return links.map(([path, label, Icon]) => (
      <NavLink
        className="sidebar-item"
        to={base + path}
        end={!path}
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
          to={base}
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
          {renderLinks(portalLinks[role])}
          {moreLinks.length > 0 && (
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
          )}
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
          <span>{portalNames[role]}</span>
          <span className="muted text-sm">Asia/Kolkata · IST</span>
        </header>
        <main>
          <Suspense fallback={<Loading />}>
            <Outlet context={{ dark, toggleTheme }} />
          </Suspense>
        </main>
      </div>
    </div>
  );
}

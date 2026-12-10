import { lazy, Suspense } from "react";
import {
  createBrowserRouter,
  createRoutesFromElements,
  RouterProvider,
  Route,
  Navigate,
} from "react-router-dom";
import { AppLayout } from "./components/layout/AppLayout";
import Dashboard from "./pages/Dashboard";
import NotFound from "./pages/NotFound";
import DailyAttendance from "./pages/DailyAttendance";
import MarkAttendance from "./pages/MarkAttendance";
import AttendanceRegister from "./pages/AttendanceRegister";
import Classes, { ClassDetails } from "./pages/Classes";
import { Loading } from "./components/ui/Feedback";
import Reports from "./pages/Reports";
import Calendar from "./pages/Calendar";
import ClassSchedule from "./pages/ClassSchedule";
import Students, { StudentDetails } from "./pages/Students";
import Rosters from "./pages/Rosters";
import ClassStudents from "./pages/ClassStudents";
import Settings from "./pages/Settings";
import Login, { PortalEntry, RequirePortal } from "./pages/Login";

const Analytics = lazy(() => import("./pages/Analytics"));
const ClassOverview = lazy(() => import("./pages/ClassOverview"));
const CreateClass = lazy(() => import("./pages/CreateClass"));
const AdminAccounts = lazy(() =>
  import("./pages/AdminPortal").then(({ AdminAccounts }) => ({
    default: AdminAccounts,
  })),
);
const AdminAssignments = lazy(() =>
  import("./pages/AdminPortal").then(({ AdminAssignments }) => ({
    default: AdminAssignments,
  })),
);
const StudentPortal = lazy(() => import("./pages/StudentPortal"));

const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      <Route path="login" element={<Login />} />
      <Route path="signup" element={<Navigate to="/login" replace />} />
      <Route index element={<PortalEntry />} />
      <Route path="admin" element={<RequirePortal role="admin" />}>
        <Route element={<AppLayout role="admin" />}>
          <Route index element={<AdminAssignments />} />
          <Route path="accounts" element={<AdminAccounts />} />
          <Route path="students" element={<Students />} />
          <Route path="students/:id" element={<StudentDetails />} />
          <Route path="reports" element={<Reports />} />
          <Route path="calendar" element={<Calendar isAdmin />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<NotFound home="/admin" />} />
        </Route>
      </Route>
      <Route path="student" element={<RequirePortal role="student" />}>
        <Route element={<AppLayout role="student" />}>
          <Route index element={<StudentPortal />} />
          <Route
            path="timetable"
            element={<StudentPortal view="timetable" />}
          />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<NotFound home="/student" />} />
        </Route>
      </Route>
      <Route path="teacher" element={<RequirePortal role="teacher" />}>
        <Route element={<AppLayout role="teacher" />}>
          <Route index element={<Dashboard />} />
          <Route path="attendance" element={<DailyAttendance />} />
          <Route path="attendance/:sessionId" element={<MarkAttendance />} />
          <Route path="classes" element={<Classes />} />
          <Route
            path="classes/new"
            element={
              <Suspense fallback={<Loading />}>
                <CreateClass />
              </Suspense>
            }
          />
          <Route path="classes/:id" element={<ClassDetails />}>
            <Route index element={<Navigate to="register" replace />} />
            <Route path="register" element={<AttendanceRegister />} />
            <Route
              path="overview"
              element={
                <Suspense fallback={<Loading />}>
                  <ClassOverview />
                </Suspense>
              }
            />
          </Route>
          <Route path="classes/:id/schedule" element={<ClassSchedule />} />
          <Route path="classes/:id/students" element={<ClassStudents />} />
          <Route
            path="analytics"
            element={
              <Suspense fallback={<Loading />}>
                <Analytics />
              </Suspense>
            }
          />
          <Route path="reports" element={<Reports />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="students" element={<Students base="/teacher" />} />
          <Route
            path="students/:id"
            element={<StudentDetails base="/teacher" />}
          />
          <Route path="rosters" element={<Rosters />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<NotFound home="/teacher" />} />
        </Route>
      </Route>
      <Route path="*" element={<PortalEntry legacy />} />
    </>,
  ),
);

export default function App() {
  return <RouterProvider router={router} />;
}

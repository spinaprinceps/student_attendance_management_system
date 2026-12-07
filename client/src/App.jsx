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
import Login, { RequireTeacher } from "./pages/Login";
import Signup from "./pages/Signup";

const Analytics = lazy(() => import("./pages/Analytics"));
const ClassOverview = lazy(() => import("./pages/ClassOverview"));
const CreateClass = lazy(() => import("./pages/CreateClass"));

const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      <Route path="login" element={<Login />} />
      <Route path="signup" element={<Signup />} />
      <Route element={<RequireTeacher />}>
        <Route element={<AppLayout />}>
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
          <Route path="students" element={<Students />} />
          <Route path="students/:id" element={<StudentDetails />} />
          <Route path="rosters" element={<Rosters />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </>,
  ),
);

export default function App() {
  return <RouterProvider router={router} />;
}

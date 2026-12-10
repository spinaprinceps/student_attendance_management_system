import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { AttendanceForm } from "../src/pages/MarkAttendance";
import { SessionList } from "../src/pages/DailyAttendance";
import { writeData } from "../src/services/api";

vi.mock("../src/services/api", async (importOriginal) => ({
  ...(await importOriginal()),
  writeData: vi.fn(),
}));

afterEach(cleanup);

function mount(element) {
  const client = new QueryClient();
  const router = createMemoryRouter([{ path: "/", element }]);
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

it("blocks incomplete attendance and persists the bulk selection with an individual exception", async () => {
  const user = userEvent.setup();
  const subject = { subjectName: "Synthetic Biology Course" };
  const session = {
    _id: "session1",
    scheduleDate: "2025-01-06",
    startAt: "2025-01-06T03:30Z",
    endAt: "2025-01-06T04:30Z",
    revision: 0,
    status: "scheduled",
  };
  const enrollments = [
    { _id: "enrollment1", studentId: { name: "Student One", usn: "001" } },
    { _id: "enrollment2", studentId: { name: "Student Two", usn: "002" } },
  ];
  vi.mocked(writeData).mockResolvedValue({ revision: 1 });
  mount(
    <AttendanceForm
      data={{ subject, session, enrollments, records: [] }}
      onSaved={() => {}}
    />,
  );
  const save = screen.getByRole("button", { name: "Save attendance" });
  expect(save).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Mark all present" }));
  await user.click(screen.getByRole("button", { name: "Student Two absent" }));
  expect(
    screen.getByText("2 eligible · 1 present · 1 absent · 0 unmarked"),
  ).toBeInTheDocument();
  await user.click(save);
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Attendance saved",
  );
  expect(writeData).toHaveBeenCalledWith(
    "put",
    "/sessions/session1/attendance",
    expect.objectContaining({
      revision: 0,
      records: [
        { enrollmentId: "enrollment1", status: "present" },
        { enrollmentId: "enrollment2", status: "absent" },
      ],
    }),
  );
});

it("offers independent attendance actions for separate periods on the same day", () => {
  const subject = {
    subjectName: "Synthetic class",
    semester: "7",
    section: "A",
  };
  const sessions = [
    {
      _id: "period1",
      startAt: "2025-01-06T03:30Z",
      endAt: "2025-01-06T04:30Z",
    },
    {
      _id: "period2",
      startAt: "2025-01-06T08:30Z",
      endAt: "2025-01-06T09:30Z",
    },
  ].map((item) => ({
    ...item,
    subject,
    scheduleDate: "2025-01-06",
    displayStatus: "attendance pending",
    studentCount: 60,
  }));
  mount(<SessionList sessions={sessions} />);
  expect(
    screen
      .getAllByRole("link", { name: "Mark attendance" })
      .map((item) => item.getAttribute("href")),
  ).toEqual(["/teacher/attendance/period1", "/teacher/attendance/period2"]);
});

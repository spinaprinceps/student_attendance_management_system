import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import CreateClass from "../src/pages/CreateClass";
import AttendanceRegister from "../src/pages/AttendanceRegister";
import DailyAttendance from "../src/pages/DailyAttendance";
import Login from "../src/pages/Login";
import { getData, writeData } from "../src/services/api";

vi.mock("../src/services/api", async (importOriginal) => ({
  ...(await importOriginal()),
  getData: vi.fn(),
  writeData: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function mount(element, path = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter([{ path, element }], {
    initialEntries: [path.replace(":id", "class1")],
  });
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

it("requires a portal selection and submits the selected role with the credentials", async () => {
  vi.mocked(getData).mockResolvedValue(null);
  vi.mocked(writeData).mockRejectedValue(
    new Error("Choose the role assigned to your account."),
  );
  const user = userEvent.setup();
  mount(<Login />);
  const email = await screen.findByRole("textbox", { name: "Email" });
  await user.type(email, "student@example.com");
  await user.type(screen.getByLabelText("Password"), "example-password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(writeData).not.toHaveBeenCalled();
  expect(screen.getByRole("radio", { name: "Admin" })).not.toBeChecked();
  expect(screen.getByRole("radio", { name: "Teacher" })).not.toBeChecked();
  await user.click(screen.getByText("Student", { exact: true }));
  expect(screen.getByRole("radio", { name: "Student" })).toBeChecked();
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Choose the role assigned to your account.",
  );
  expect(writeData).toHaveBeenCalledWith("post", "/auth/login", {
    role: "student",
    email: "student@example.com",
    password: "example-password",
  });
});

async function openStudentRoster(user) {
  mount(<CreateClass />);
  await user.type(screen.getByLabelText("Subject name"), "Synthetic Course");
  await user.type(screen.getByLabelText("Semester"), "7");
  await user.type(screen.getByLabelText("Section"), "A");
  await user.type(screen.getByLabelText("Academic year"), "2026");
  await user.click(screen.getByRole("button", { name: "Continue" }));
}

it("loads a valid CSV roster automatically and lets an unused manual row stay blank", async () => {
  vi.mocked(getData).mockResolvedValue([]);
  const draft = {
    headers: ["USN", "Student Name"],
    rows: [["001", "Example Learner"]],
    mapping: { usn: "USN", name: "Student Name" },
  };
  vi.mocked(writeData)
    .mockResolvedValueOnce(draft)
    .mockResolvedValueOnce({
      validCount: 1,
      invalidCount: 0,
      records: [
        { student: { usn: "001", name: "Example Learner" }, errors: [] },
      ],
    });
  const user = userEvent.setup();
  await openStudentRoster(user);
  await user.upload(
    screen.getByLabelText("Upload student CSV"),
    new File(["USN,Student Name\n001,Example Learner"], "roster.csv", {
      type: "text/csv",
    }),
  );

  expect(
    await screen.findByDisplayValue("Example Learner"),
  ).toBeInTheDocument();
  expect(writeData).toHaveBeenNthCalledWith(
    2,
    "post",
    "/students/import/preview",
    draft,
  );
  await user.click(screen.getByRole("button", { name: "Change CSV mapping" }));
  expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Keep current roster" }));
  expect(screen.getByLabelText("usn for student 1")).toHaveValue("001");
  await user.click(
    screen.getByRole("button", { name: "Add student manually" }),
  );
  expect(screen.getByLabelText("usn for student 2")).toHaveFocus();
  await user.click(screen.getByRole("button", { name: "Continue" }));
  expect(
    screen.getByRole("button", { name: "Preview schedule" }),
  ).toBeInTheDocument();
});

it("maps arbitrary CSV headers in the class wizard and carries valid rows into the review flow", async () => {
  vi.mocked(getData).mockResolvedValue([]);
  vi.mocked(writeData)
    .mockResolvedValueOnce({
      headers: ["Student key", "Person"],
      rows: [["001", "Example Learner"]],
      mapping: { usn: "", name: "", rollNumber: "", email: "", phone: "" },
    })
    .mockResolvedValueOnce({
      validCount: 1,
      invalidCount: 0,
      records: [
        {
          row: 2,
          student: { usn: "001", name: "Example Learner" },
          errors: [],
        },
      ],
    });
  const user = userEvent.setup();
  await openStudentRoster(user);
  expect(
    screen.getByRole("link", { name: "Download demo roster" }),
  ).toHaveAttribute("download", "demo-students.csv");
  await user.upload(
    screen.getByLabelText("Upload student CSV"),
    new File(["Student key,Person\n001,Example Learner"], "students.csv", {
      type: "text/csv",
    }),
  );
  await user.selectOptions(
    await screen.findByLabelText("Unique identifier"),
    "Student key",
  );
  expect(screen.getByRole("button", { name: "Preview CSV" })).toBeDisabled();
  await user.selectOptions(
    screen.getByLabelText("Student name", { exact: true }),
    "Person",
  );
  await user.click(screen.getByRole("button", { name: "Preview CSV" }));
  expect(await screen.findByText("1 valid · 0 invalid")).toBeInTheDocument();
  await user.click(
    screen.getByRole("button", { name: "Use previewed students" }),
  );
  expect(screen.getByLabelText("usn for student 1")).toHaveValue("001");
  await user.click(screen.getByRole("button", { name: "Continue" }));
  expect(
    screen.getByRole("button", { name: "Preview schedule" }),
  ).toBeInTheDocument();
});

it("requires fresh CSV preview approval after remapping or replacing the file", async () => {
  const draft = {
    headers: ["USN", "Student Name", "Email"],
    rows: [
      ["001", "Example Learner", ""],
      ["002", "", ""],
    ],
    mapping: {
      usn: "USN",
      name: "Student Name",
      rollNumber: "",
      email: "",
      phone: "",
    },
  };
  const preview = {
    validCount: 1,
    invalidCount: 1,
    records: [
      {
        row: 2,
        student: { usn: "001", name: "Example Learner" },
        errors: [],
      },
      {
        row: 3,
        student: { usn: "002", name: "" },
        errors: ["Name is required"],
      },
    ],
  };
  const replacement = Promise.withResolvers();
  vi.mocked(getData).mockResolvedValue([]);
  vi.mocked(writeData)
    .mockResolvedValueOnce(draft)
    .mockResolvedValueOnce(preview)
    .mockResolvedValueOnce(preview)
    .mockReturnValueOnce(replacement.promise)
    .mockResolvedValueOnce(draft)
    .mockResolvedValueOnce(preview);
  const user = userEvent.setup();
  await openStudentRoster(user);
  const input = screen.getByLabelText("Upload student CSV");
  const file = new File(
    ["USN,Student Name,Email\n001,Example Learner,"],
    "students.csv",
    {
      type: "text/csv",
    },
  );
  await user.upload(input, file);
  await user.click(await screen.findByLabelText("Use valid rows only"));
  expect(
    screen.getByRole("button", { name: "Use previewed students" }),
  ).toBeEnabled();
  await user.selectOptions(screen.getByLabelText("Email (optional)"), "Email");
  await user.click(screen.getByRole("button", { name: "Preview CSV" }));
  expect(await screen.findByLabelText("Use valid rows only")).not.toBeChecked();

  await user.upload(input, file);
  expect(screen.getByRole("status")).toHaveTextContent("Reading students.csv");
  expect(
    screen.queryByRole("button", { name: "Use previewed students" }),
  ).toBeNull();
  replacement.reject(new Error("Could not read replacement CSV"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Could not read replacement CSV",
  );
  await user.upload(input, file);
  expect(await screen.findByLabelText("Use valid rows only")).not.toBeChecked();
});

it("renders dated register columns and leaves unmarked sessions blank for the calculation", async () => {
  const user = userEvent.setup();
  vi.mocked(getData).mockResolvedValue({
    subject: { subjectName: "Synthetic Course" },
    sessions: [
      {
        _id: "one",
        scheduleDate: "2026-01-01",
        startAt: "2026-01-01T03:30Z",
        status: "completed",
      },
      {
        _id: "two",
        scheduleDate: "2026-01-01",
        startAt: "2026-01-01T08:30Z",
        status: "scheduled",
      },
    ],
    rows: [
      {
        student: { _id: "student1", name: "Example Learner", usn: "001" },
        marks: ["present", null],
        present: 1,
        conducted: 1,
        percentage: 100,
        compliant: true,
      },
    ],
  });
  mount(<AttendanceRegister />, "/classes/:id/register");
  const table = await screen.findByRole("table");
  expect(
    within(table).getByRole("link", { name: "2026-01-01 09:00" }),
  ).toHaveAttribute("href", "/teacher/attendance/one");
  expect(
    within(table).queryByRole("link", { name: "2026-01-01 14:00" }),
  ).toBeNull();
  await user.click(screen.getByRole("checkbox", { name: "Show all sessions" }));
  expect(
    within(table).getByRole("link", { name: "2026-01-01 14:00" }),
  ).toHaveAttribute("href", "/teacher/attendance/two");
  expect(within(table).getByText("—")).toBeInTheDocument();
  expect(within(table).getByText("100.00%")).toBeInTheDocument();
});

it("edits one student's mark for the chosen session and keeps the other marks", async () => {
  const user = userEvent.setup();
  const learner = { _id: "student1", name: "Example Learner", usn: "001" };
  const sessions = ["one", "two"].map((id, index) => ({
    _id: id,
    scheduleDate: "2026-01-01",
    startAt: index ? "2026-01-01T08:30Z" : "2026-01-01T03:30Z",
    status: "completed",
    revision: 3,
  }));
  let mark = "present";
  vi.mocked(getData).mockImplementation(async (path) => {
    if (path === "/sessions/one/attendance") {
      return {
        session: sessions[0],
        enrollments: [
          { _id: "enrollment1", studentId: learner },
          { _id: "enrollment2", studentId: { _id: "student2" } },
        ],
        records: [
          { enrollmentId: "enrollment1", status: "present" },
          { enrollmentId: "enrollment2", status: "present" },
        ],
      };
    }
    return {
      sessions,
      rows: [
        {
          student: learner,
          marks: [mark, "present"],
          present: mark === "present" ? 2 : 1,
          conducted: 2,
          percentage: mark === "present" ? 100 : 50,
          compliant: mark === "present",
        },
      ],
    };
  });
  vi.mocked(writeData).mockImplementation(async () => {
    mark = "absent";
  });

  mount(<AttendanceRegister />, "/classes/:id/register");
  await user.click(
    await screen.findByRole("button", {
      name: "Edit attendance for Example Learner",
    }),
  );
  await user.selectOptions(screen.getByLabelText("Session date"), "one");
  await user.selectOptions(screen.getByLabelText("Mark"), "absent");
  await user.click(screen.getByRole("button", { name: "Save mark" }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Attendance saved",
  );
  expect(writeData).toHaveBeenCalledWith(
    "put",
    "/sessions/one/attendance",
    expect.objectContaining({
      revision: 3,
      records: [
        { enrollmentId: "enrollment1", status: "absent" },
        { enrollmentId: "enrollment2", status: "present" },
      ],
    }),
  );
  const row = within(screen.getByRole("table")).getByRole("row", {
    name: /Example Learner/,
  });
  expect(within(row).getByText("A")).toBeInTheDocument();
  expect(within(row).getByText("P")).toBeInTheDocument();
});

it("requests a new date when the teacher changes the daily filter", async () => {
  vi.mocked(getData).mockImplementation(async (_path, params) =>
    params.date === "2026-01-11"
      ? [
          {
            _id: "session",
            scheduleDate: params.date,
            startAt: params.date + "T04:30Z",
            endAt: params.date + "T05:30Z",
            subject: {
              subjectName: "Filtered class",
              semester: "7",
              section: "A",
            },
            studentCount: 1,
            displayStatus: "attendance pending",
          },
        ]
      : [],
  );
  mount(<DailyAttendance />);
  const date = screen.getByLabelText("Session date");
  const { fireEvent } = await import("@testing-library/react");
  fireEvent.change(date, { target: { value: "2026-01-11" } });
  expect(
    await screen.findByRole("heading", { name: "Filtered class" }),
  ).toBeInTheDocument();
});

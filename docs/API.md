# REST API

Use the local API base `http://127.0.0.1:5000/api/v1`. JSON responses contain `success`, `message`, and `data` on success, or `success`, `message`, and `errors` on failure. Validation failures use 422, missing records use 404, and conflicts or stale revisions use 409.

| Resource        | Requests                                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Health          | `GET /health`                                                                                                                               |
| Sessions and passwords | `POST /auth/login`, `GET /auth/session`, `POST /auth/logout`, `POST /auth/password` |
| Admin accounts | `GET/POST /admin/accounts`, `PATCH /admin/accounts/:accountId`, `POST /admin/accounts/:accountId/reset-password` |
| Class assignments | `PUT /admin/classes/:classId/teachers` |
| Student portal | `GET /student/overview` |
| Dashboard       | `GET /dashboard/summary`, `/dashboard/today`, `/dashboard/pending`                                                                          |
| Classes         | `GET/POST /classes`, `GET/PATCH /classes/:classId`, `PATCH /classes/:classId/archive` and `/restore`                                        |
| Class views     | `GET /classes/:classId/students`, `/sessions`, `/register`, `/attendance/summary`, `/attendance/shortage`                                   |
| Enrollment      | `POST /classes/:classId/enrollments`, `PATCH /classes/:classId/enrollments/:enrollmentId`, `POST /classes/:classId/enrollments/sync-roster` |
| Students        | `GET/POST /students`, `GET/PATCH /students/:studentId`, `GET /students/:studentId/attendance`                                               |
| CSV             | `POST /students/import/preview`, `POST /students/import/confirm`                                                                            |
| Rosters         | `GET/POST /rosters`, `GET/PATCH /rosters/:rosterId`                                                                                         |
| Scheduling      | `POST /schedules/preview`, `POST /classes/:classId/schedules/regeneration-preview` and `/regenerate`                                        |
| Sessions        | `GET/POST /sessions`, `GET/PATCH /sessions/:sessionId`, `PATCH /sessions/:sessionId/reschedule` and `/cancel`                               |
| Attendance      | `GET/PUT /sessions/:sessionId/attendance`                                                                                                   |
| Calendar        | `GET /calendar`, `GET/POST /holidays`, `POST /holidays/impact-preview`, `PATCH/DELETE /holidays/:holidayId`                                 |
| Analytics       | `GET /analytics/overview`, `/classes/:classId`, `/students/:studentId`, `/trends`, `/shortages`                                             |
| Reports         | `GET /reports/class/:classId`, `/student/:studentId`, `/monthly`, `/shortages`, `/subjects`, `/session/:sessionId`                          |

## Request examples

Send `email` and `password` to `POST /auth/login` to receive an HttpOnly JWT cookie. The sign-in page also sends the selected `role` (`admin`, `teacher`, or `student`). Valid credentials with a mismatched role return 403 without creating a session. Login and `GET /auth/session` return the account email and role. `POST /auth/logout` revokes the session and returns 204. `POST /auth/password` accepts `currentPassword` and a `newPassword` of at least 12 characters, revokes existing sessions, and returns 204.

Admins can create a new account with `email`, `role` (`teacher` or `student`), and `usn` for students. Account creation and password resets return a generated password once. Admins can enable or disable an account with `{ "disabled": true }` or `{ "disabled": false }`, and replace a class’s assignments with `{ "teacherIds": [...] }`.

Teachers can work with assigned classes and the associated records. Admins can read institution-wide data and manage institution-wide calendar events. Attendance submissions require an assigned teacher. Students can access their own subject summaries, recorded marks, and upcoming sessions through `GET /student/overview`. The API derives the student identity from the account.

Schedule preview accepts a body such as:

```json
{
  "schedulingMode": "target",
  "startDate": "2026-12-07",
  "targetSessionCount": 40,
  "weeklyTimetable": [
    { "dayOfWeek": 1, "startTime": "09:00", "endTime": "10:00" }
  ]
}
```

Use `schedulingMode: "range"` with `endDate` to generate through an inclusive end date. Sunday is 0 and Saturday is 6. Class creation additionally takes subject and section details and one roster source, either `rosterId`, `studentIds`, or validated `students`. Adjusted session previews may be included in `sessions`.

Upload a CSV as multipart field `file` to the preview endpoint. The response includes `headers`, `rows`, and a suggested `mapping`. Send these fields back as JSON for a validated preview. Confirm using the same data, with optional `validOnly: true` and `rosterName`.

Attendance submissions take `revision`, a client-generated `submissionKey`, and `records`, an array of `{ enrollmentId, status }`. The session's current revision and enrolled students are returned from the GET endpoint. Retry an identical submission using the same key. Use a new key for an edit.

Holiday and regeneration confirmations include the previewed revision of each affected session as `sessionId/revision`. Holidays use `affected` and an `action` of `keep` or `cancel`. Regeneration takes `replaced` and preserves completed sessions.

Use `from` and `to` as inclusive `YYYY-MM-DD` filters. Analytics accepts `classId`, `studentId`, `subject`, `semester`, `section`, and `academicYear`. Student search accepts `search`, `page`, `limit`, `sort`, and `direction`. Set `attendance=below85` to show students below 85% across their recorded marks in completed sessions. Each student includes an `attendance` summary with `percentage` and `compliant`, or `null` when they have no qualifying marks. Downloads use `format=csv|xlsx|pdf`; monthly reports accept `month=YYYY-MM`.

# Attendance system goals

The pasted **MERN Stack — Teacher Attendance Management System** specification is the source of truth. Keep this checklist current as work is verified. An implemented feature remains open until its acceptance workflow has been checked against real MongoDB.

- [x] Scaffold the React and Express workspaces, MongoDB replica-set configuration, shared layout, and health endpoint.
- [x] Complete class and subject management, the five-step class wizard, student management, mapped CSV import, reusable rosters, and effective enrollment dates.
- [x] Complete target-count and inclusive date-range scheduling, same-day periods, holiday exclusions, overlap warnings, preview and regeneration, extra and compensatory sessions, and rescheduling.
- [x] Complete daily attendance, overdue reminders, bulk and individual present/absent marking, revision-safe edits, and the date-wise register.
- [x] Complete academic calendar week/month views, holiday and examination management, impact previews, and explicit overrides.
- [x] Complete dashboard statistics, attendance analytics and charts, and the fixed 85% shortage calculator with recovery and safe-absence projections.
- [x] Complete filtered class, monthly, student, shortage, subject, and session reports in CSV, Excel, and PDF.
- [x] Complete archiving and restoration, settings, dark mode, responsive UI, accessible interactions, setup documentation, samples, and synthetic seed data.
- [x] Pass the full test suite, lint, production build, responsive UI checks, and the 25-step acceptance workflow. Verify both scheduling modes separately.
- [x] Add admin, teacher, and student portals with shared sign-in, scoped access, and a migration path for existing teacher accounts and class history.

## Acceptance workflow

Start the client, API, and MongoDB. Create Natural Language Processing from a CSV with 60 students and arbitrary headers. Map the required columns, preview the rows, configure five weekly periods with two on the same day, and save 40 sessions excluding holidays. Open the daily dashboard, mark everyone present, change selected students to absent, then save and reload. Check the register, percentages, and shortage projections. Reuse the roster in another subject, reschedule a period, add an extra period, and preview a holiday's impact. Export CSV, Excel, and PDF. Archive the class and verify its history. Independently verify inclusive date-range generation.

## Verified progress

- The final test run passed 20 tests across the frontend and server. Lint and the production build passed.
- Browser walkthroughs against the running local API and MongoDB verified the 60-student import with arbitrary headers, five weekly periods, 40 sessions with a holiday excluded, attendance persistence after reload, the date-wise register, all three download formats, roster reuse, independent date-range scheduling, rescheduling, extra sessions, holiday impact, and history after archiving.
- API checks verified preview-confirm timetable regeneration and all six report types in CSV, Excel, and PDF. Tests cover 85% boundaries, shortage projections, effective enrollment dates, attendance revisions, idempotency, and archive restoration.
- Browser smoke checks covered all primary routes, the analytics charts, the 390px attendance layout, and unsaved-change protection.

## Scope constraints

The app binds to loopback by default and supports admin, teacher, and student roles for one institution. Store real data in MongoDB, preserve historical attendance, and use Asia/Kolkata by default.

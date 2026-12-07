# Implementation progress

The supplied specification is the acceptance contract. Implement the eight milestones in order, testing each milestone before progressing. The project starts from an empty workspace.

1. Foundation — npm workspaces, local Express API, React layout, database setup, error handling.
2. Management — normalized models, validated CSV preview/import, rosters, transactional class wizard and enrollment periods.
3. Scheduling — bounded timezone-aware generation, conflict detection, previewed edits, cancellation and regeneration.
4. Attendance — revision-checked transactional submissions, eligibility, register and daily workflow.
5. Calendar — month/week views, holiday impact previews and explicit overrides.
6. Analytics — shared integer-based 85% calculations and real-record charts.
7. Reports — filtered CSV, Excel and paginated PDF exports.
8. Verification — automated tests, browser walkthrough, production build, lint and complete documentation.

## Contracts and decisions

API responses use `{ success, message, data }` or `{ success: false, message, errors }` under `/api/v1`. Dates use `YYYY-MM-DD` in the academic timezone. Instants are UTC. Enrollment periods use inclusive date-only boundaries. Attendance has present/absent values and belongs to a session plus enrollment. Every configured session counts as one unit.

Class creation and attendance writes use MongoDB transactions. Each session carries a revision for optimistic concurrency. Preview requests do not persist class, session or enrollment records. Student identity is a normalized uppercase string that preserves leading zeros. Roster reuse creates independent class enrollments.

MongoDB is a real local replica set. Docker Compose and a development launcher using the MongoDB binary provide alternatives. The development launcher stores data on disk. Tests use isolated replica sets.

The server binds to loopback by default and limits browser origins. Teacher sign-up stores a scrypt password hash in MongoDB. Sign-in verifies the password for the account and issues a JWT in an HttpOnly cookie. MongoDB stores expiring session IDs so the API can revoke a session immediately on sign-out. Teacher accounts share the same workspace. The attendance threshold is fixed at 85%.

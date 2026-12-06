# Teacher Attendance Management System

A local MERN workspace for college teachers. Import or reuse a student roster, turn a weekly timetable into dated class sessions, take attendance, and see who is below the 85% requirement. The same attendance records feed the register, analytics, and CSV, Excel, and PDF reports.

- [Installation and first sign-in](#installation-and-first-sign-in)
- [Demo and presentation pitch](#demo-and-presentation-pitch)
- [Architecture and request flow](#architecture-and-request-flow)
- [How the modules work together](#how-the-modules-work-together)
- [Data model and attendance rules](#data-model-and-attendance-rules)
- [API, configuration, and development](#api-configuration-and-development)
- [Troubleshooting](#troubleshooting)

## Installation and first sign-in

Open a terminal in the project folder that contains `package.json` and `compose.yaml`. Install Node.js **24 LTS** with npm and, for the Docker setup below, start Docker Desktop with Docker Compose available. [Node.js downloads](https://nodejs.org/en/download) · [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/)

**1. Install the dependencies**

```powershell
node --version
npm --version
docker compose version
npm ci
```

Run `npm ci` from the project root. The root lockfile covers both npm workspaces, `client` and `server`. If Windows PowerShell blocks `npm.ps1`, use `npm.cmd` in the same commands, for example `npm.cmd ci`.

**2. Start MongoDB**

```powershell
docker compose up -d --wait mongo
docker compose exec mongo mongosh --quiet --eval "db.hello().isWritablePrimary"
```

The second command should print `true`. Compose runs MongoDB 7.0 as a single-node replica set named `rs0`, reachable at `127.0.0.1:27017`. The named `mongo-data` volume keeps data across container restarts. The replica set is required for transactions that save related records together. [Docker Compose configuration](compose.yaml)

To run without Docker, use `npm run db` in a separate terminal and wait for `MongoDB ready`. The launcher may download MongoDB the first time and stores its files in `server/.data/mongodb`. Choose one launcher because both use port `27017`. Run the seed command again if you switch to a fresh database. [Local database launcher](server/scripts/database.js)

**3. Create your teacher login once**

```powershell
npm run teacher:setup
```

The default email is `teacher@attendance.local`. Save the generated password printed in your terminal. The setup script writes the password hash and JWT secret to the ignored `server/.env` file. To choose the email on first setup, use `npm run teacher:setup -- teacher@example.com`. If you need custom environment settings, prepare `.env` from the examples before running setup. [Teacher setup script](server/scripts/setupTeacher.js)

**4. Load the demo and start the app**

```powershell
npm run seed
npm run dev
```

Seeding is optional for a blank workspace. The dev command starts Express on port `5000` and Vite on port `5173`. Keep that terminal open. Sign in using the credentials from step 3. [Teacher sign-in](http://127.0.0.1:5173/login) · [API health](http://127.0.0.1:5000/api/v1/health)

Press **Ctrl+C** in the dev terminal to stop the frontend and API. Use `docker compose stop mongo` to stop the database container and keep its volume.

## Demo and presentation pitch

> A teacher can import a class roster, generate a semester timetable, and mark an entire session in one workflow. The system uses the same saved marks to build a date-wise register, flag students below 85%, and export reports. React handles the teacher’s workflow, Express validates and processes requests, and MongoDB transactions keep attendance marks and session status in sync.

For a live walkthrough, run `npm run seed` before presenting. The seed script creates **Natural Language Processing** (`DEMO-NLP`) with **60 fictional students**, **40 sessions**, and sample attendance for **four past sessions**. Rerunning the command reuses the demo class and preserves recorded attendance. Another person can run the same command on their own database. [Seed script](server/scripts/seed.js) · [Demo CSV](samples/demo-students.csv)

| Show                                                               | What to explain                                                                                                                                 |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sign in → Dashboard**                                            | The workspace requires a teacher session and shows the schedule, pending attendance, and shortages.                                             |
| **My classes → Natural Language Processing → Attendance register** | Each column is a dated session. The same student can have two separate marks for two periods on one day.                                        |
| **Daily attendance → a started, unmarked session**                 | Select the relevant date if needed. Mark everyone present, change individual exceptions, and save. Reopen the register to show the saved marks. |
| **Students → Attendance → Below 85% only**                         | The red flag uses the student’s recorded attendance across classes. The filter applies before pagination.                                       |
| **Analytics → Reports**                                            | Show the sessions needed to recover to 85% and download a report for the same underlying records.                                               |
| **Create class → Student roster**                                  | Download and upload the 20-student demo roster. Recognized columns and valid rows load automatically and enable **Continue**.                   |

## Architecture and request flow

On startup, `server.js` checks the teacher configuration, connects to the MongoDB replica set, and initializes the model indexes before Express listens for requests. [Server entry point](server/src/server.js)

| Layer                   | Responsibility                                                                                                                                                                                                                                           | Entry point                                                                                          |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Browser                 | React renders the interface, React Router handles navigation, and React Hook Form manages the class information form. TanStack Query manages server data and Axios sends requests. Tailwind CSS styles the layout and Recharts renders analytics charts. | [App routes](client/src/App.jsx) · [API client](client/src/services/api.js)                          |
| Development proxy       | Vite serves the frontend and forwards `/api/v1` requests to Express. The browser can use the app’s own origin for both the page and API requests.                                                                                                        | [Vite configuration](client/vite.config.js)                                                          |
| Express middleware      | Helmet sets response headers, CORS applies the origin policy, the JSON parser reads JSON bodies, and Morgan logs the method, path, status, and duration. API middleware checks the origin of writes and authenticates protected requests.                | [Express app](server/src/app.js) · [Teacher middleware](server/src/middleware/teacherAuth.js)        |
| Routes and controllers  | Routers match the HTTP method and URL. Controllers extract parameters, query values, or the body, call services, and send a response. Some routes, including authentication and reporting, use handlers directly in the router.                          | [Routes](server/src/routes) · [Controllers](server/src/controllers)                                  |
| Services and validation | Zod checks incoming data. Services implement scheduling, import, attendance, calendar, analytics, and reporting rules. Related writes run inside MongoDB transactions where needed.                                                                      | [Validators](server/src/validators/schemas.js) · [Services](server/src/services)                     |
| Persistence             | Mongoose models define fields, relationships, and indexes. MongoDB stores academic records and active teacher sessions.                                                                                                                                  | [Mongoose models](server/src/models/index.js) · [Database connection](server/src/config/database.js) |

### Example request that saves attendance

```mermaid
sequenceDiagram
    participant UI as React attendance page
    participant MW as Express middleware
    participant Route as Attendance route and controller
    participant Service as Attendance service
    participant DB as Mongoose and MongoDB

    UI->>MW: PUT /api/v1/sessions/{id}/attendance
    MW->>DB: Verify the JWT session ID is active
    DB-->>MW: Active teacher session
    MW->>Route: Match the protected attendance route
    Route->>Service: Pass session ID, revision, key, and marks
    Service->>DB: Check revision and eligible enrollments in a transaction
    Service->>DB: Upsert marks and complete the session
    DB-->>Service: Commit and return the updated session
    Service-->>Route: Updated session
    Route-->>UI: Return the JSON response
```

1. The [attendance page](client/src/pages/MarkAttendance.jsx) first fetches the session, roster, existing marks, and current revision with `GET /api/v1/sessions/:sessionId/attendance`. When the teacher saves, Axios sends the revision, a `submissionKey`, and one mark per eligible enrollment.
2. The request passes the shared Express middleware. `checkRequestOrigin` checks the browser origin on writes, and `requireTeacher` verifies the JWT and looks up its session ID in MongoDB. A rejected request ends here before attendance code runs.
3. The [class router](server/src/routes/classRoutes.js) matches the `PUT` endpoint. `classController.writeAttendance` passes `req.params.sessionId` and `req.body` to `saveAttendance`. [Class controller](server/src/controllers/classController.js)
4. The service validates the payload, checks that the session can accept attendance, and confirms that the submitted revision and enrollments are current. It saves the marks and updates the session status and revision in one transaction. A repeat of the same submission key and payload returns the saved result. A stale revision or reuse of a key for different marks returns `409`. [Attendance service](server/src/services/attendanceService.js)
5. The controller returns the updated session. React invalidates the cached data after saving, so the next register or dashboard read reflects the new marks. Express forwards raised errors to the shared error handler. [Error handler](server/src/middleware/errorHandler.js)

## How the modules work together

### Teacher login and session protection

1. The [login page](client/src/pages/Login.jsx) calls `POST /api/v1/auth/login`. The router rate-limits attempts and validates the submitted credentials. The server compares the password against its scrypt hash. [Auth routes](server/src/routes/authRoutes.js) · [Password hashing](server/src/utils/password.js)
2. The server signs an eight-hour HS256 JWT with the configured secret, stores its session ID and expiration in MongoDB, and sets an `HttpOnly`, `SameSite=Strict` cookie. Production mode adds the `Secure` cookie flag for HTTPS.
3. On refresh, React calls `GET /api/v1/auth/session`. Protected requests verify the JWT signature, issuer, audience, subject, expiration, and live session record. The public health endpoint reports MongoDB connectivity.
4. Sign-out clears the cookie, deletes its session record, and clears cached workspace data in React. The workspace is designed for one configured teacher on loopback. [Teacher middleware](server/src/middleware/teacherAuth.js) · [Client session handling](client/src/services/teacherSession.js)

### Students, rosters, and class creation

- **Student** is the reusable identity, keyed by a normalized uppercase USN. The USN and roll number remain strings so leading zeros survive imports.
- **Roster** groups student IDs. A class can use a saved roster, a CSV, or manually entered students. Each class receives its own **enrollment** records with effective dates.
- **CSV preview** uses Multer to read the `.csv` upload and `csv-parse` to parse headings and cells. The API suggests column mappings and validates each row in a second preview, checking for duplicate or conflicting student identities. Imports allow up to 2 MiB and 5,000 rows. Clean uploads with recognized required columns load into the wizard. Custom headers and invalid rows can be reviewed there. Saving the class commits the accepted students, roster, enrollments, and sessions together. The API also has a standalone CSV confirm endpoint. [Student routes](server/src/routes/studentRoutes.js) · [CSV service](server/src/services/csvService.js) · [Class service](server/src/services/classService.js)

### Scheduling and calendar

- A weekly timetable can generate a **target session count** or all sessions in an **inclusive date range**. The schedule preview shows excluded holidays and overlapping sessions. Two adjacent periods are valid, and multiple slots on the same day are separate attendance units. Generation is bounded to 1,000 sessions and roughly ten years.
- Teachers can reschedule, cancel, add extra or compensatory sessions, and regenerate a timetable. Calendar events can apply to the institution or selected classes. Holiday-impact and regeneration workflows preview affected sessions and check their revisions when applying changes. Completed attendance and archived class history are preserved. [Schedule generation](server/src/services/scheduleService.js) · [Session management](server/src/services/sessionService.js) · [Calendar service](server/src/services/calendarService.js)

### Register, dashboard, analytics, and reports

- The **register** joins sessions, enrollment periods, and marks so each eligible student has the right dated entries. The **dashboard** combines active-class analytics with sessions due today, overdue attendance, holidays, and upcoming conflicts.
- **Analytics** summarizes the same saved marks by student, class, day, and month. It calculates shortage, the number of consecutive sessions needed to reach 85%, and the maximum reachable percentage from the remaining schedule. The student directory shows overall attendance and offers a below-85% filter.
- **Reports** apply the requested filters and return attachments for class, student, shortage, monthly, subject, and session views. The report layer uses ExcelJS for `.xlsx` and PDFKit for PDF. [Register service](server/src/services/registerService.js) · [Analytics service](server/src/services/analyticsService.js) · [Dashboard and report routes](server/src/routes/insightRoutes.js) · [Report service](server/src/services/reportService.js)

## Data model and attendance rules

```mermaid
erDiagram
    ROSTER }o--o{ STUDENT : groups
    ROSTER o|--o{ COURSE_CLASS : supplies
    STUDENT ||--o{ ENROLLMENT : has
    COURSE_CLASS ||--o{ ENROLLMENT : includes
    COURSE_CLASS ||--o{ SESSION : schedules
    ENROLLMENT ||--o{ ATTENDANCE : receives
    SESSION ||--o{ ATTENDANCE : records
```

`Holiday` documents hold academic date ranges and their scope. `TeacherSession` documents hold signed-in session IDs with a time-to-live index. The unique student USN and the unique attendance pair `(sessionId, enrollmentId)` protect identity and mark integrity. A partial unique index on `(classId, startAt)` prevents duplicate non-cancelled sessions within a class. [Model definitions](server/src/models/index.js) · [Database reference](docs/DATABASE.md)

The default academic timezone is `Asia/Kolkata`. Day.js handles date conversions. Academic dates use `YYYY-MM-DD`, and start and end instants are stored in UTC. Enrollment start and end dates are inclusive. A mark is tied to an enrollment, so roster changes can preserve eligibility for previously completed sessions. [Date utilities](server/src/utils/dateUtils.js)

The attendance percentage is `100 × present marks ÷ recorded marks in eligible completed sessions`. Scheduled, cancelled, and unmarked sessions contribute no marks, and an empty denominator displays as `N/A`. The backend checks `100 × present >= 85 × counted` before display rounding, so exactly **85%** meets the requirement. For example, 16 present out of 20 is 80%, and the student needs seven consecutive present sessions to reach 85% if the schedule allows it. [Attendance calculations](server/src/utils/attendanceUtils.js)

## API, configuration, and development

The local API base is `http://127.0.0.1:5000/api/v1`. The frontend normally uses the relative `/api/v1` path through Vite. JSON success responses contain `success`, `message`, and `data`. Errors include `success`, `message`, and `errors`. File downloads use attachment responses and sign-out returns `204 No Content`. [Complete REST reference](docs/API.md)

Common error responses include `401` for a missing or expired session, `403` for a disallowed write origin, `404` for a missing resource, `409` for a stale revision or conflicting record, `422` for invalid input, and `429` for too many sign-in attempts.

| Method and path under `/api/v1`                                  | Purpose                                                       |
| ---------------------------------------------------------------- | ------------------------------------------------------------- |
| `GET /health`                                                    | Check database readiness.                                     |
| `POST /auth/login`, `GET /auth/session`, `POST /auth/logout`     | Create, check, and revoke a teacher session.                  |
| `GET /students?attendance=below85`, `GET /rosters`               | List flagged students or reusable rosters.                    |
| `POST /students/import/preview`, `POST /students/import/confirm` | Parse, validate, and confirm a CSV import.                    |
| `POST /schedules/preview`, `POST /classes`                       | Generate dated slots and save a class.                        |
| `GET` or `PUT /sessions/:sessionId/attendance`                   | Retrieve a marking roster or save attendance.                 |
| `GET /classes/:classId/register`, `GET /analytics/overview`      | Retrieve the register or attendance metrics.                  |
| `GET /calendar`, `POST /holidays/impact-preview`                 | Inspect academic events and preview their impact on sessions. |
| `GET /reports/class/:classId?format=xlsx`                        | Download a filtered class report.                             |

| Variable                                               | Purpose                                                                                                                                                        |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HOST`, `PORT`                                         | Express listener. Defaults are `127.0.0.1` and `5000`.                                                                                                         |
| `MONGODB_URI`                                          | MongoDB replica-set connection string. Defaults to `mongodb://127.0.0.1:27017/attendance_management?replicaSet=rs0`.                                           |
| `CLIENT_URL`                                           | Comma-separated browser origins. Defaults allow `127.0.0.1` and `localhost` on ports `5173` and `4173`.                                                        |
| `APP_TIMEZONE`                                         | Server academic timezone. Default is `Asia/Kolkata`, which the client uses for academic date displays.                                                         |
| `TEACHER_EMAIL`, `TEACHER_PASSWORD_HASH`, `JWT_SECRET` | Generated by teacher setup and used by the API for authentication.                                                                                             |
| `NODE_ENV`                                             | Controls production behavior such as the `Secure` cookie flag. The local setup uses development mode.                                                          |
| `VITE_API_URL`                                         | Optional client-side API base override. If the API uses a different port, update this or the Vite proxy target and allow the browser’s origin in `CLIENT_URL`. |

Use the [server environment example](server/.env.example) and [client environment example](client/.env.example) as templates. Restart the affected process after changing its environment. Keep credential values in your local `.env`.

| Command                                           | Purpose                                                                                                                                  |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                     | Start the Vite and Express dev servers together.                                                                                         |
| `npm run dev -w server` / `npm run dev -w client` | Run one dev workspace separately.                                                                                                        |
| `npm run teacher:setup` / `npm run seed`          | Create the teacher credentials or populate the reusable demo.                                                                            |
| `npm test`                                        | Run frontend component tests and server unit and integration tests. The server integration suite starts an isolated MongoDB replica set. |
| `npm run lint`                                    | Run ESLint on the project.                                                                                                               |
| `npm run build`                                   | Generate the frontend bundle in `client/dist`.                                                                                           |
| `npm run format`                                  | Format source and documentation with Prettier.                                                                                           |

Start with the [React routes](client/src/App.jsx), [Express app](server/src/app.js), or [startup scripts](server/scripts) when presenting the code. For more depth, see the [implementation notes](docs/IMPLEMENTATION.md), [database reference](docs/DATABASE.md), and [original acceptance checklist](GOALS.md).

## Troubleshooting

| Symptom                                       | What to check                                                                                                                                                                                                                                                                           |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ECONNREFUSED 127.0.0.1:27017`                | Start Docker Desktop and run the MongoDB commands in step 2, or use `npm run db`. Verify that the replica set has a writable primary, then restart the API.                                                                                                                             |
| `Teacher authentication is not configured`    | Run `npm run teacher:setup` in the project root and restart the API. For a partial setup, check the three authentication values described above.                                                                                                                                        |
| `Email or password is incorrect`              | Use the email and generated password from your original setup output. To generate new credentials, clear the three authentication entries from `server/.env` and any shell overrides, rerun setup, then restart the API. This rotates the JWT secret and invalidates previous sign-ins. |
| Login or API writes fail after changing ports | Use the frontend URL shown by Vite, check the API URL and proxy target, and include the frontend origin in `CLIENT_URL`. Restart after editing `.env`.                                                                                                                                  |
| `npm.ps1` cannot be loaded in PowerShell      | Use `npm.cmd` for npm commands.                                                                                                                                                                                                                                                         |
| Demo class missing                            | Start MongoDB and run `npm run seed` against the same `MONGODB_URI` the API uses. Open **My classes** after signing in.                                                                                                                                                                 |
| CSV is awaiting review                        | Map both **Unique identifier** and **Student name**, then preview and resolve invalid rows. Use `samples/demo-students.csv` to try automatic mapping.                                                                                                                                   |
| No attendance appears for today               | Pick a date with a completed session in the class register, or select a started session in **Daily attendance** to enter marks.                                                                                                                                                         |

# School Assignment & Homework Management Portal

A complete, database-backed homework portal for a real school. Three roles — **Admin**, **Teacher** and **Student** — each get their own dashboard, permissions and workflow. Nothing on the screens is mocked: every number, list and form is served by the Express REST API and stored through Prisma.

**Live demo:** https://e5hcefigxz.dev.ap-jt.com

---

## 1. Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 18 + Vite, React Router, React Bootstrap / Bootstrap 5, Chart.js, Axios |
| Backend | Node.js + Express (REST API) |
| Database | MySQL (canonical) via **Prisma ORM** |
| Auth | JWT access tokens + bcrypt password hashing |
| Uploads | Multer (local disk, extension + MIME + size validation) |
| Security | helmet, CORS allow-list, rate limiting, zod validation, audit log |

> MySQL is the production datasource. Prisma is used with MySQL — never Mongoose. When no MySQL server is reachable (for example in a sandbox demo container), the app falls back to a bundled SQLite datasource so the portal still runs end to end. See [Deployment](#9-deployment).

---

## 2. Project structure

```
backend/
  prisma/            schema.prisma (MySQL) + schema.sqlite.prisma (demo) + seed.js
  src/
    config/          env, prisma client
    controllers/     auth, admin, teacher, student, class, subject,
                     assignment, submission, evaluation, result,
                     notification, report, file
    middleware/      auth (JWT + roles), classroom authorization,
                     validate (zod), upload (multer), error handler
    routes/          /api/* routers
    services/        business logic (permissions, grading, analytics)
    utils/           ApiError, pagination, helpers
  scripts/           prisma-prepare, db-push
  tests/             api.test.js — end-to-end API scenarios
frontend/
  src/
    components/      ui.jsx (tables, cards, pills, pagination), charts.jsx
    context/         AuthContext
    hooks/           useFetch
    layouts/         PortalLayout (role-aware sidebar), PublicLayout
    pages/           public/, admin/, teacher/, student/
    routes/          role-guarded route tables
    services/        api.js (Axios instance + token handling)
Dockerfile
.env.example
```

---

## 3. Roles and features

### Admin
Secure login and a stats dashboard (students, teachers, classrooms, subjects, assignments, submissions, pending approvals). Manages teacher accounts and credentials, activates/deactivates users, creates and assigns subjects and classrooms, reviews **teacher classroom requests**, monitors student approval status, and reads class-wise / subject-wise / teacher-wise / student-wise reports. Every action is written to the audit log.

### Teacher
Sees only the classrooms and subjects they are assigned to. Views enrolled students and approves/rejects their registration requests, requests additional classrooms, publishes homework (title, subject, class, instructions, question attachment, max marks, publish date, deadline, late-submission and resubmission flags), closes assignments, reviews the submission queue, and evaluates homework: opens written answers and uploaded photos/PDFs, awards marks (**validated against maximum marks**), comments, saves drafts, publishes marks and requests corrections.

### Student
Registers with **full name, mobile number, class, section and contact number** only. The mobile number becomes the sign-in ID and a one-time temporary password is issued at registration. The account stays **pending** until a teacher of that classroom approves it, and no homework is visible before approval. Afterwards the student sees their dashboard (assignments, submitted, pending, reviewed, late, overall percentage, recent results and comments), browses homework with filters, submits written answers and multiple photo/PDF attachments with preview, sees late status, and views published results and permanent per-session history with performance charts.

---

## 4. Classroom workflow (both paths)

**Admin created:** admin creates the classroom → assigns teacher → assigns subject → teacher manages it → students register → teacher approves.

**Teacher requested:** teacher requests a classroom → admin approves/rejects → teacher creates it → students request to join → teacher approves.

Classroom authorization is enforced in the **backend** for every read and write; the UI never decides permissions alone.

---

## 5. Database design (Prisma)

17 models: `User`, `TeacherProfile`, `StudentProfile`, `AcademicSession`, `Classroom`, `Subject`, `TeacherClassSubject`, `StudentEnrollment`, `ClassroomRequest`, `Assignment`, `AssignmentAttachment`, `Submission`, `SubmissionAttempt`, `SubmissionFile`, `Evaluation`, `Notification`, `AuditLog`.

Includes primary/foreign keys, unique constraints (email, admission number, employee id, join code, one submission per student+assignment), indexes on foreign keys and query columns, and `createdAt`/`updatedAt` timestamps. Submission attempts and evaluations are kept as history so resubmissions and regrades stay auditable.

---

## 6. Local setup

### Prerequisites
Node.js 20+ and (optionally) a MySQL 8 server.

### Install
```bash
npm install            # installs backend + frontend workspaces
cp .env.example .env   # then edit values
```

### MySQL (recommended)
```bash
# .env
DATABASE_URL="mysql://school_user:StrongPassword@localhost:3306/school_portal"
```
```bash
npm run db:setup   # prisma generate + db push against MySQL
npm run seed       # admin + academic sessions + subjects (no teachers/students)
npm run dev        # API on :3000, Vite dev server on :5173
```

### Demo mode without MySQL
Leave `DATABASE_URL="file:./demo.db"`. The server creates the SQLite schema and seeds demo data automatically on first start.

### Scripts
| Command | Purpose |
| --- | --- |
| `npm run dev` | API + frontend dev servers |
| `npm run build` | Generate Prisma client and build the React client |
| `npm start` | Serve API and built client on `PORT` (default 3000) |
| `npm test` | End-to-end API scenarios (18 checks) |
| `npm run seed` | Reset and seed core data: admin, sessions, subjects |
| `npm run db:clear-people` | Delete every teacher and student, keeping admin, sessions and subjects |
| `SEED_DEMO_DATA=true npm run seed` | Seed the full demo school (teachers, classrooms, students, marks) |
| `npm run db:setup` | Prisma generate + push schema |

---

## 7. Demo accounts

| Role | Login | Password |
| --- | --- | --- |
| Admin | `admin@school.edu` | `Admin@12345` |

The default seed creates **no teachers and no students**: the portal starts empty so the admin adds real staff and students register themselves.

- Create teacher accounts in **Admin → Teachers**; the admin sets the password.
- Students register at `/register` with only **full name, mobile number, class, section and contact**. The mobile number becomes the sign-in ID and the portal issues a one-time temporary password. The account stays pending until a class teacher approves it.
- For a populated demo school (two teachers, two classrooms, five students, assignments and published marks) run `SEED_DEMO_DATA=true npm run seed`; demo logins are then `priya.sharma@school.edu` / `Demo@12345` (teacher) and `aarav@student.edu` / `Demo@12345` (student).
- `npm run db:clear-people` removes every teacher and student plus their dependent records from an existing database.

Change the admin password before any real deployment, and leave `SEED_DEMO_DATA` unset in production.

---

## 8. API surface

REST endpoints under `/api/auth`, `/api/admin`, `/api/teachers`, `/api/students`, `/api/classes`, `/api/subjects`, `/api/assignments`, `/api/submissions`, `/api/evaluations`, `/api/results`, `/api/notifications`, `/api/reports`, plus `/api/files/:id` for authorized downloads.

Every protected route runs: JWT verification → role check → classroom-level authorization → zod input validation. Passwords and password hashes are never returned in any response.

**Security measures:** bcrypt hashing, signed JWTs with expiry, helmet headers, CORS allow-list, rate limiting on auth and write routes, file extension/MIME/size validation, centralized error handling without stack leaks, and audit logging of privileged actions. The admin account is created from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (or the seed script) — no production password is hardcoded.

---

## 9. Deployment

The app ships as a **single service**: Express serves the built React client and the API on `0.0.0.0:$PORT`.

```bash
docker build -t homework-portal .
docker run -p 3000:3000 -e JWT_SECRET=... -e DATABASE_URL=... homework-portal
```

The Dockerfile uses `node:26-alpine`, runs the build, prunes dev dependencies, refreshes OS packages, and runs as a non-root user.

### Production checklist
1. **Set `DATABASE_URL`** to your MySQL instance and run `npx prisma migrate deploy` (or `npm run db:setup`) before first boot.
2. **Set `JWT_SECRET`** to a long random value. If unset, the server generates an ephemeral secret and all sessions are invalidated on restart.
3. Set `SEED_DEMO_DATA="false"` and create the admin via `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
4. Set `NODE_ENV=production` and `TRUST_PROXY` to match your proxy depth.
5. Serve over HTTPS and keep uploads on a volume (or switch the Multer storage to your cloud bucket).

The demo container runs on the SQLite fallback because no MySQL instance is attached; point `DATABASE_URL` at MySQL to use the production schema.

---

## 10. Testing

```bash
npm test
```

Runs 18 end-to-end API scenarios against a real database: logins for all three roles, role-based route protection, classroom-scoped homework visibility, draft→publish assignment flow, cross-teacher publish denial, written + file submission, marks-above-maximum rejection, draft→published evaluation, percentage recalculation, cross-student access denial, authorized file download, notification creation and admin reports.

`npm test` output is the acceptance evidence for the backend; the deployed URL was additionally checked in a browser for public pages and authenticated dashboards.

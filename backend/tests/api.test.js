'use strict';
/**
 * End-to-end API test for the simplified School Homework Portal.
 *
 * Runs against a throw-away SQLite database (same Prisma models as MySQL):
 *   prisma generate -> db push -> seed -> HTTP requests -> assertions
 *
 * Usage: npm test   (from the repository root)
 */
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./test.db';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-not-for-production';
process.env.ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'ahmad@school.edu';
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Ahmad@123';
process.env.DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'Demo@12345';
process.env.SEED_DEMO_DATA = 'true';

const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { once } = require('node:events');

const backendDir = path.resolve(__dirname, '..');
const dbFile = path.join(backendDir, 'prisma', 'test.db');

let passed = 0;
const failures = [];

function step(name, fn) {
  return async () => {
    try {
      await fn();
      passed += 1;
      console.log(`  ok  ${name}`);
    } catch (error) {
      failures.push({ name, error });
      console.log(`  FAIL ${name}: ${error.message}`);
    }
  };
}

async function main() {
  if (fs.existsSync(dbFile)) fs.unlinkSync(dbFile);

  const runNode = (file) =>
    execFileSync(process.execPath, [file], { cwd: backendDir, env: process.env, stdio: 'pipe' });

  console.log('[test] preparing database…');
  runNode(path.join(backendDir, 'scripts', 'prisma-prepare.mjs'));
  runNode(path.join(backendDir, 'scripts', 'db-push.mjs'));
  runNode(path.join(backendDir, 'prisma', 'seed.js'));

  const app = require('../src/app');
  const prisma = require('../src/config/db');

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  const request = async (method, urlPath, options = {}) => {
    const headers = {};
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    let body;
    if (options.form) {
      body = options.form;
    } else if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
    const response = await fetch(`${base}${urlPath}`, { method, headers, body });
    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await response.json()
      : Buffer.from(await response.arrayBuffer());
    return { status: response.status, body: payload, headers: Object.fromEntries(response.headers) };
  };

  const login = async (identifier, password) => {
    const res = await request('POST', '/api/auth/login', { body: { identifier, password } });
    assert.equal(res.status, 200, `login ${identifier} -> ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
    return { token: res.body.data.token, user: res.body.data.user };
  };

  const registerStudent = async (payload) => {
    const res = await request('POST', '/api/auth/register', { body: payload });
    assert.equal(res.status, 201, JSON.stringify(res.body).slice(0, 300));
    const { user, loginId, temporaryPassword } = res.body.data;
    const session = await login(loginId, temporaryPassword);
    return { user, token: session.token, loginId, temporaryPassword };
  };

  /** New accounts wait in the admin queue until an administrator approves them. */
  const approveStudent = async (studentUserId) => {
    const res = await request('PATCH', `/api/admin/students/${studentUserId}/approval`, {
      token: ctx.admin.token,
      body: { approvalStatus: 'APPROVED' },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
  };

  const ctx = {};

  const tests = [
    step('health endpoint reports the datasource', async () => {
      const res = await request('GET', '/api/health');
      assert.equal(res.status, 200);
      assert.equal(res.body.data.status, 'ok');
    }),

    step('admin signs in with the configured credentials', async () => {
      ctx.admin = await login('ahmad@school.edu', 'Ahmad@123');
      assert.equal(ctx.admin.user.role, 'ADMIN');
    }),

    step('admin dashboard counts students, teachers and homework', async () => {
      const res = await request('GET', '/api/admin/overview', { token: ctx.admin.token });
      assert.equal(res.status, 200);
      const stats = res.body.data.stats;
      assert.ok(stats.students >= 1, 'student total present');
      assert.ok(stats.teachers >= 1, 'teacher total present');
      assert.ok(stats.homework >= 1, 'homework total present');
    }),

    step('admin sees database storage usage for the pie chart', async () => {
      const res = await request('GET', '/api/admin/storage', { token: ctx.admin.token });
      assert.equal(res.status, 200);
      const info = res.body.data;
      assert.equal(info.engine, 'sqlite', 'storage report names the database engine');
      assert.ok(Number(info.usedBytes) > 0, 'database reports a real size in bytes');
      assert.ok(Number(info.capacityBytes) > 0, 'a capacity is reported for the chart');
      assert.ok(Number(info.tableCount) > 0, 'tables are counted');
      assert.ok(Number(info.percentUsed) >= 0 && Number(info.percentUsed) <= 100, 'percent used is a valid share');
      assert.ok(Number(info.freeBytes) >= 0, 'free space is reported');
    }),

    step('database size stays the same when people log in', async () => {
      const before = await request('GET', '/api/admin/storage', { token: ctx.admin.token });
      assert.equal(before.status, 200);
      const firstSize = before.body.data.usedBytes;

      // Signing in writes a "last login" timestamp; that must not change the
      // figure the admin dashboard shows for database storage.
      await login('ahmad@school.edu', 'Ahmad@123');
      await login('ahmad@school.edu', 'Ahmad@123');

      const after = await request('GET', '/api/admin/storage', { token: ctx.admin.token });
      assert.equal(after.status, 200);
      assert.equal(
        after.body.data.usedBytes,
        firstSize,
        `storage size must not change on login (was ${firstSize}, now ${after.body.data.usedBytes})`
      );
      assert.equal(after.body.data.percentUsed, before.body.data.percentUsed, 'used percentage stays stable too');
      assert.ok(Number.isFinite(Number(after.body.data.journalBytes)), 'temporary journal size is reported separately');
    }),

    step('database storage grows when new records are stored', async () => {
      const before = await request('GET', '/api/admin/storage', { token: ctx.admin.token });
      assert.equal(before.status, 200);
      assert.ok(String(before.headers['cache-control'] || '').includes('no-store'), 'storage figure is never cached');
      const beforeBytes = Number(before.body.data.usedBytes);

      // Store records the way the admin panel does, then measure again.
      for (let i = 0; i < 25; i += 1) {
        const created = await request('POST', '/api/admin/teachers', {
          token: ctx.admin.token,
          body: { fullName: `Storage Growth Teacher ${i}`, email: `growth.teacher.${i}@school.edu`, department: 'Science' },
        });
        assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
      }

      const after = await request('GET', '/api/admin/storage', { token: ctx.admin.token });
      assert.equal(after.status, 200);
      assert.ok(
        Number(after.body.data.usedBytes) > beforeBytes,
        `storage must grow when records are stored (was ${beforeBytes}, now ${after.body.data.usedBytes})`
      );
      assert.ok(Number(after.body.data.fileBytes) >= Number(after.body.data.usedBytes), 'file size covers the data footprint');
      assert.ok(Number.isFinite(Number(after.body.data.reusableBytes)), 'reusable space is reported');
    }),

    step('admin sees student name and class in the student list', async () => {
      const res = await request('GET', '/api/admin/students', { token: ctx.admin.token });
      assert.equal(res.status, 200);
      const items = res.body.data.items || res.body.data.students;
      assert.ok(items.length >= 1, 'students listed');
      const row = items.find((item) => item.name === 'Aarav Sharma');
      assert.ok(row, 'seeded student appears');
      assert.equal(row.className, 'Class 5 - A', 'class label is exposed for the admin');
      assert.ok(!JSON.stringify(res.body).includes('passwordHash'), 'no password hashes in the API output');
    }),

    step('admin opens one student profile with their results', async () => {
      const list = await request('GET', '/api/admin/students', { token: ctx.admin.token });
      const items = list.body.data.items || list.body.data.students;
      const row = items.find((item) => item.name === 'Aarav Sharma');
      const res = await request('GET', `/api/admin/students/${row.id}`, { token: ctx.admin.token });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.student.name, 'Aarav Sharma');
      assert.equal(res.body.data.student.className, 'Class 5 - A');
      assert.ok(Array.isArray(res.body.data.results), 'academic history returned');
    }),

    step('teacher signs in and sees the seeded class and homework', async () => {
      ctx.teacher = await login('priya.sharma@school.edu', 'Demo@12345');
      assert.equal(ctx.teacher.user.role, 'TEACHER');
      const res = await request('GET', '/api/teachers/homework', { token: ctx.teacher.token });
      assert.equal(res.status, 200);
      assert.ok(res.body.data.homeworks.some((item) => item.title === 'Addition practice'), 'homework listed');
      assert.ok(res.body.data.classes.some((item) => item.label === 'Class 5 - A'), 'class listed');
    }),

    step('admin adds a new teacher who can sign in', async () => {
      const created = await request('POST', '/api/admin/teachers', {
        token: ctx.admin.token,
        body: { fullName: 'Rahul Verma', email: 'rahul.verma@school.edu', department: 'Science' },
      });
      assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
      const { teacher, credentials } = created.body.data;
      assert.equal(teacher.name, 'Rahul Verma');
      assert.ok(teacher.employeeId, 'employee id generated when left blank');
      assert.ok(credentials.password && credentials.password.length >= 6, 'password returned once');

      const listed = await request('GET', '/api/admin/teachers', { token: ctx.admin.token });
      assert.equal(listed.status, 200);
      assert.ok(
        listed.body.data.teachers.some((row) => row.email === 'rahul.verma@school.edu'),
        'new teacher appears in the admin list',
      );
      assert.ok(!JSON.stringify(listed.body).includes('passwordHash'), 'no password hashes exposed');

      const session = await login('rahul.verma@school.edu', credentials.password);
      assert.equal(session.user.role, 'TEACHER');

      const duplicate = await request('POST', '/api/admin/teachers', {
        token: ctx.admin.token,
        body: { fullName: 'Someone Else', email: 'rahul.verma@school.edu' },
      });
      assert.equal(duplicate.status, 409, 'duplicate email rejected');

      const forbidden = await request('POST', '/api/admin/teachers', {
        token: ctx.teacher.token,
        body: { fullName: 'Not Allowed', email: 'not.allowed@school.edu' },
      });
      assert.ok([401, 403].includes(forbidden.status), 'only the admin can add teachers');
    }),

    step('admin can permanently delete a teacher account', async () => {
      const created = await request('POST', '/api/admin/teachers', {
        token: ctx.admin.token,
        body: { fullName: 'Temp Teacher', email: 'temp.teacher@school.edu' },
      });
      assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));

      const before = await request('GET', '/api/admin/teachers', { token: ctx.admin.token });
      const row = before.body.data.teachers.find((item) => item.email === 'temp.teacher@school.edu');
      assert.ok(row, 'temp teacher listed before delete');

      const forbidden = await request('DELETE', `/api/admin/teachers/${row.id}/permanent`, { token: ctx.teacher.token });
      assert.ok([401, 403].includes(forbidden.status), 'only the admin can delete a teacher');

      const removed = await request('DELETE', `/api/admin/teachers/${row.id}/permanent`, { token: ctx.admin.token });
      assert.equal(removed.status, 200, JSON.stringify(removed.body).slice(0, 300));

      const after = await request('GET', '/api/admin/teachers', { token: ctx.admin.token });
      assert.ok(
        !after.body.data.teachers.some((item) => item.email === 'temp.teacher@school.edu'),
        'deleted teacher is gone from the admin list',
      );

      const signIn = await request('POST', '/api/auth/login', {
        body: { identifier: 'temp.teacher@school.edu', password: 'Teach@1234' },
      });
      assert.ok([400, 401, 403].includes(signIn.status), 'deleted teacher cannot sign in');
    }),

    step('teacher gives homework to a class with no admin setup step', async () => {
      const form = new FormData();
      form.append('classLevel', '7');
      form.append('section', 'B');
      form.append('subject', 'Science');
      form.append('title', 'Plants around us');
      form.append('instructions', 'Write five lines about a plant near your home.');
      form.append('maxMarks', '20');
      form.append('dueDate', new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString().slice(0, 10));
      form.append('attachments', new Blob(['%PDF-1.4 questions'], { type: 'application/pdf' }), 'questions.pdf');

      const res = await request('POST', '/api/teachers/homework', { token: ctx.teacher.token, form });
      assert.equal(res.status, 201, JSON.stringify(res.body).slice(0, 300));
      const homework = res.body.data.homework;
      assert.equal(homework.status, 'PUBLISHED', 'homework is published immediately');
      assert.equal(homework.className, 'Class 7 - B');
      assert.equal(homework.maxMarks, 20);
      assert.equal(homework.attachments.length, 1, 'question attachment stored');
      ctx.homeworkId = homework.id;
    }),

    step('a new student waits for admin approval before seeing homework', async () => {
      ctx.student = await registerStudent({
        fullName: 'Riya Patel',
        mobile: '9111100001',
        classLevel: '7',
        section: 'B',
        parentName: 'Mahesh Patel',
      });
      assert.equal(ctx.student.user.role, 'STUDENT');
      assert.equal(ctx.student.user.status, 'ACTIVE', 'the account can sign in right away');

      const blocked = await request('GET', '/api/students/homework', { token: ctx.student.token });
      assert.equal(blocked.status, 200);
      assert.equal(blocked.body.data.homeworks.length, 0, 'no homework is listed before approval');

      const blockedDetail = await request('GET', `/api/students/homework/${ctx.homeworkId}`, { token: ctx.student.token });
      assert.equal(blockedDetail.status, 403, 'homework stays hidden until the admin approves');

      const queue = await request('GET', '/api/admin/students/pending', { token: ctx.admin.token });
      assert.equal(queue.status, 200);
      assert.ok(
        queue.body.data.students.some((row) => row.name === 'Riya Patel'),
        'the admin sees the new registration in the approval queue',
      );

      await approveStudent(ctx.student.user.id);

      const res = await request('GET', '/api/students/homework', { token: ctx.student.token });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.className, 'Class 7 - B');
      const found = res.body.data.homeworks.find((item) => item.id === ctx.homeworkId);
      assert.ok(found, 'approved student receives the class homework');
      assert.equal(found.status, 'TODO');
      assert.equal(found.attachments.length, 1, 'student can download the question paper');
    }),

    step('a student in another class does not see that homework', async () => {
      ctx.outsider = await registerStudent({
        fullName: 'Kabir Singh',
        mobile: '9222200001',
        classLevel: '9',
        section: 'A',
        parentName: 'Jaspreet Singh',
      });
      await approveStudent(ctx.outsider.user.id);
      const res = await request('GET', '/api/students/homework', { token: ctx.outsider.token });
      assert.equal(res.status, 200);
      assert.ok(!res.body.data.homeworks.some((item) => item.id === ctx.homeworkId), 'no cross-class homework');
    }),

    step('student sends a written answer with a photo of the work', async () => {
      const form = new FormData();
      form.append('answer', 'A plant needs water, air and sunlight to grow.');
      form.append('files', new Blob(['fake image bytes'], { type: 'image/png' }), 'notebook.png');
      const res = await request('POST', `/api/students/homework/${ctx.homeworkId}/submit`, {
        token: ctx.student.token,
        form,
      });
      assert.equal(res.status, 201, JSON.stringify(res.body).slice(0, 300));
      assert.equal(res.body.data.isLate, false);
      ctx.submissionId = res.body.data.submissionId;
      assert.ok(ctx.submissionId, 'submission id returned');
    }),

    step('the sent answer appears on the student page and in the teacher list', async () => {
      const mine = await request('GET', `/api/students/homework/${ctx.homeworkId}`, { token: ctx.student.token });
      assert.equal(mine.status, 200);
      assert.equal(mine.body.data.homework.status, 'SUBMITTED');
      assert.match(mine.body.data.homework.myAnswer, /plant needs water/);
      assert.equal(mine.body.data.homework.myFiles.length, 1);

      const detail = await request('GET', `/api/teachers/homework/${ctx.homeworkId}`, { token: ctx.teacher.token });
      assert.equal(detail.status, 200);
      const row = detail.body.data.students.find((item) => item.name === 'Riya Patel');
      assert.ok(row, 'student listed for the class');
      assert.equal(row.submissionId, ctx.submissionId);
      assert.equal(row.className, 'Class 7 - B');
      assert.equal(row.files.length, 1, 'uploaded photo visible to the teacher');

      const overview = await request('GET', '/api/students/overview', { token: ctx.student.token });
      assert.equal(overview.status, 200);
      const sent = overview.body.data.sentList.find((item) => item.id === ctx.homeworkId);
      assert.ok(sent, 'sent homework stays reachable from the student dashboard');
      assert.equal(sent.title, 'Plants around us');
      assert.ok(sent.submittedAt, 'sent homework keeps its submission time');
    }),

    step('student can change an answer that was already sent', async () => {
      const form = new FormData();
      form.append('answer', 'A plant needs water, air, soil and sunlight to grow.');
      const res = await request('POST', `/api/students/homework/${ctx.homeworkId}/submit`, {
        token: ctx.student.token,
        form,
      });
      assert.equal(res.status, 201, JSON.stringify(res.body).slice(0, 300));
      assert.match(res.body.message, /updated/i, 'student is told the answer was updated');

      const mine = await request('GET', `/api/students/homework/${ctx.homeworkId}`, { token: ctx.student.token });
      assert.equal(mine.status, 200);
      assert.equal(
        mine.body.data.homework.myAnswer,
        'A plant needs water, air, soil and sunlight to grow.',
        'the newest answer replaces the old one for the student',
      );
      assert.equal(mine.body.data.homework.canSubmit, true, 'answer stays editable before the last date');

      const detail = await request('GET', `/api/teachers/homework/${ctx.homeworkId}`, { token: ctx.teacher.token });
      const row = detail.body.data.students.find((item) => item.name === 'Riya Patel');
      assert.match(row.answerText, /soil and sunlight/, 'teacher sees the edited answer');
      assert.equal(row.files.length, 1, 'the photo sent earlier is still there');
    }),

    step('student profile shows the parent name', async () => {
      const res = await request('GET', '/api/students/profile', { token: ctx.student.token });
      assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
      assert.equal(res.body.data.user.studentProfile.parentName, 'Mahesh Patel');
      assert.equal(res.body.data.user.studentProfile.className, 'Class 7 - B');
    }),

    step('student edits name, parent name and section without approval', async () => {
      const res = await request('PATCH', '/api/students/profile', {
        token: ctx.student.token,
        body: { fullName: 'Riya Patel', parentName: 'Mahesh Patel Senior', classLevel: '7', section: 'A' },
      });
      assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
      assert.equal(res.body.data.user.fullName, 'Riya Patel');
      assert.equal(res.body.data.user.studentProfile.parentName, 'Mahesh Patel Senior');
      assert.equal(res.body.data.user.studentProfile.className, 'Class 7 - A', 'section applies right away');

      const back = await request('PATCH', '/api/students/profile', {
        token: ctx.student.token,
        body: { classLevel: '7', section: 'B' },
      });
      assert.equal(back.status, 200);
      assert.equal(back.body.data.user.studentProfile.className, 'Class 7 - B');
      assert.equal(back.body.data.user.studentProfile.parentName, 'Mahesh Patel Senior', 'name stays after a later edit');
    }),

    step('student changes password after giving the current password', async () => {
      const wrong = await request('PATCH', '/api/students/profile', {
        token: ctx.student.token,
        body: { currentPassword: 'not-the-password', newPassword: 'NewPass@12345' },
      });
      assert.equal(wrong.status, 400, 'wrong current password is rejected');

      const changed = await request('PATCH', '/api/students/profile', {
        token: ctx.student.token,
        body: { currentPassword: ctx.student.temporaryPassword, newPassword: 'NewPass@12345' },
      });
      assert.equal(changed.status, 200, JSON.stringify(changed.body).slice(0, 300));
      const fresh = await login(ctx.student.loginId, 'NewPass@12345');
      ctx.student.token = fresh.token;
      ctx.student.temporaryPassword = 'NewPass@12345';
    }),

    step('class change waits for admin approval and old class keeps working', async () => {
      const req = await request('PATCH', '/api/students/profile', {
        token: ctx.student.token,
        body: { classLevel: '8' },
      });
      assert.equal(req.status, 200, JSON.stringify(req.body).slice(0, 300));
      assert.match(req.body.message || '', /approval/i);
      assert.equal(req.body.data.user.studentProfile.className, 'Class 7 - B', 'old class is still active');
      assert.equal(req.body.data.user.studentProfile.pendingClassName, 'Class 8 - B');

      const homework = await request('GET', '/api/students/homework', { token: ctx.student.token });
      assert.equal(homework.status, 200);
      assert.equal(homework.body.data.className, 'Class 7 - B', 'student still sees the old class');
      assert.ok(homework.body.data.homeworks.some((item) => item.id === ctx.homeworkId), 'old class homework still visible');

      const queue = await request('GET', '/api/admin/students/class-requests', { token: ctx.admin.token });
      assert.equal(queue.status, 200);
      const row = queue.body.data.students.find((item) => item.id === ctx.student.user.id);
      assert.ok(row, 'admin sees the class change request');
      assert.equal(row.className, 'Class 7 - B');
      assert.equal(row.pendingClassName, 'Class 8 - B');

      const list = await request('GET', '/api/admin/students', { token: ctx.admin.token });
      const listRow = list.body.data.students.find((item) => item.id === ctx.student.user.id);
      assert.equal(listRow.pendingClassName, 'Class 8 - B', 'student list shows the requested class');

      const approve = await request('PATCH', `/api/admin/students/${ctx.student.user.id}/class-change`, {
        token: ctx.admin.token,
        body: { decision: 'APPROVE' },
      });
      assert.equal(approve.status, 200, JSON.stringify(approve.body).slice(0, 300));

      const after = await request('GET', '/api/students/profile', { token: ctx.student.token });
      assert.equal(after.body.data.user.studentProfile.className, 'Class 8 - B');
      assert.equal(after.body.data.user.studentProfile.pendingClassName, null);
      const switched = await request('GET', '/api/students/homework', { token: ctx.student.token });
      assert.equal(switched.body.data.className, 'Class 8 - B', 'new class applies once approved');
    }),

    step('admin rejects a class request and student stays in old class', async () => {
      const req = await request('PATCH', '/api/students/profile', {
        token: ctx.student.token,
        body: { classLevel: '9' },
      });
      assert.equal(req.status, 200);
      assert.equal(req.body.data.user.studentProfile.pendingClassName, 'Class 9 - B');

      const reject = await request('PATCH', `/api/admin/students/${ctx.student.user.id}/class-change`, {
        token: ctx.admin.token,
        body: { decision: 'REJECT' },
      });
      assert.equal(reject.status, 200, JSON.stringify(reject.body).slice(0, 300));
      const after = await request('GET', '/api/students/profile', { token: ctx.student.token });
      assert.equal(after.body.data.user.studentProfile.className, 'Class 8 - B');
      assert.equal(after.body.data.user.studentProfile.pendingClassName, null);

      const queue = await request('GET', '/api/admin/students/class-requests', { token: ctx.admin.token });
      assert.ok(!queue.body.data.students.some((item) => item.id === ctx.student.user.id), 'request leaves the queue');
    }),

    step('student cancels a pending class request and returns to the original class for the rest of the run', async () => {
      const req = await request('PATCH', '/api/students/profile', {
        token: ctx.student.token,
        body: { classLevel: '7' },
      });
      assert.equal(req.status, 200);
      assert.equal(req.body.data.user.studentProfile.className, 'Class 8 - B');
      assert.equal(req.body.data.user.studentProfile.pendingClassName, 'Class 7 - B');

      const cancel = await request('PATCH', '/api/students/profile', {
        token: ctx.student.token,
        body: { cancelClassRequest: true },
      });
      assert.equal(cancel.status, 200);
      assert.equal(cancel.body.data.user.studentProfile.pendingClassName, null);

      const back = await request('PATCH', '/api/students/profile', {
        token: ctx.student.token,
        body: { classLevel: '7', section: 'B' },
      });
      assert.equal(back.status, 200);
      const approve = await request('PATCH', `/api/admin/students/${ctx.student.user.id}/class-change`, {
        token: ctx.admin.token,
        body: { decision: 'APPROVE' },
      });
      assert.equal(approve.status, 200);
      const after = await request('GET', '/api/students/profile', { token: ctx.student.token });
      assert.equal(after.body.data.user.studentProfile.className, 'Class 7 - B');
      assert.equal(after.body.data.user.studentProfile.parentName, 'Mahesh Patel Senior');
    }),

    step('marks above the maximum are rejected', async () => {
      const res = await request('POST', `/api/teachers/submissions/${ctx.submissionId}/grade`, {
        token: ctx.teacher.token,
        body: { marks: 21, comment: 'Too many' },
      });
      assert.equal(res.status, 400, `expected 400, got ${res.status}`);
    }),

    step('teacher saves marks and the student sees them with a percentage', async () => {
      const res = await request('POST', `/api/teachers/submissions/${ctx.submissionId}/grade`, {
        token: ctx.teacher.token,
        body: { marks: 18, comment: 'Good work, write a little more next time.' },
      });
      assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));

      const results = await request('GET', '/api/students/results', { token: ctx.student.token });
      assert.equal(results.status, 200);
      const row = results.body.data.results.find((item) => item.id === ctx.homeworkId);
      assert.ok(row, 'result visible to the student');
      assert.equal(row.marks, 18);
      assert.equal(row.maxMarks, 20);
      assert.match(row.comment, /Good work/);
      assert.equal(results.body.data.summary.percentage, 90, 'percentage uses checked homework only');
    }),

    step('student sends homework again and the marks already given are kept', async () => {
      const form = new FormData();
      form.append('answer', 'A plant needs water, air, soil and sunlight to grow well.');
      const res = await request('POST', `/api/students/homework/${ctx.homeworkId}/submit`, {
        token: ctx.student.token,
        form,
      });
      assert.equal(res.status, 201, JSON.stringify(res.body).slice(0, 300));

      const detail = await request('GET', `/api/teachers/homework/${ctx.homeworkId}`, { token: ctx.teacher.token });
      const row = detail.body.data.students.find((item) => item.name === 'Riya Patel');
      assert.equal(row.status, 'RESUBMITTED', 'teacher sees the answer came back for another look');
      assert.equal(row.marks, 18, 'marks given before the resubmission are not deleted');
      assert.match(row.answerText, /grow well/, 'teacher sees the newest answer');

      const mine = await request('GET', `/api/students/homework/${ctx.homeworkId}`, { token: ctx.student.token });
      assert.equal(mine.body.data.homework.status, 'RESUBMITTED');
      assert.equal(mine.body.data.homework.marks, 18, 'student still sees the marks the teacher gave');

      const results = await request('GET', '/api/students/results', { token: ctx.student.token });
      const resultRow = results.body.data.results.find((item) => item.id === ctx.homeworkId);
      assert.equal(resultRow.marks, 18, 'results page keeps the previous marks');

      const profile = await request('GET', '/api/students/profile', { token: ctx.student.token });
      assert.equal(profile.status, 200);
    }),

    step('another student cannot download this submission file', async () => {
      const detail = await request('GET', `/api/students/homework/${ctx.homeworkId}`, { token: ctx.student.token });
      const file = detail.body.data.homework.myFiles[0];
      const res = await request('GET', file.url, { token: ctx.outsider.token });
      assert.ok([403, 404].includes(res.status), `expected 403/404, got ${res.status}`);

      const owner = await request('GET', file.url, { token: ctx.student.token });
      assert.equal(owner.status, 200);
      assert.ok(owner.body.length > 0, 'owner receives the file bytes');
    }),

    step('question paper can be read inline and downloaded with its own name', async () => {
      const detail = await request('GET', `/api/students/homework/${ctx.homeworkId}`, { token: ctx.student.token });
      const file = detail.body.data.homework.attachments[0];
      assert.match(file.url, /^\/api\/files\/assignment\/\d+$/, 'file url is served from /api/files');

      const inline = await request('GET', file.url, { token: ctx.student.token });
      assert.equal(inline.status, 200, 'student can open the question paper');
      assert.match(String(inline.headers['content-disposition']), /^inline/, 'opens in the browser to read');
      assert.match(String(inline.headers['content-disposition']), /questions\.pdf/, 'real file name kept');

      const save = await request('GET', `${file.url}?download=1`, { token: ctx.student.token });
      assert.equal(save.status, 200);
      assert.match(String(save.headers['content-disposition']), /^attachment/, 'download forces a save dialog');
    }),

    step('teacher can view the uploaded homework photo of a student', async () => {
      const detail = await request('GET', `/api/teachers/homework/${ctx.homeworkId}`, { token: ctx.teacher.token });
      const row = detail.body.data.students.find((item) => item.name === 'Riya Patel');
      const file = row.files[0];
      const res = await request('GET', file.url, { token: ctx.teacher.token });
      assert.equal(res.status, 200, 'teacher opens the student document');
      assert.match(String(res.headers['content-type']), /^image\/png/, 'correct content type for preview');
      assert.ok(res.body.length > 0, 'document bytes delivered');
    }),

    step('roles cannot reach each other’s modules', async () => {
      const adminArea = await request('GET', '/api/admin/overview', { token: ctx.student.token });
      assert.equal(adminArea.status, 403);
      const teacherArea = await request('GET', '/api/teachers/homework', { token: ctx.student.token });
      assert.equal(teacherArea.status, 403);
      const studentArea = await request('GET', '/api/students/overview', { token: ctx.teacher.token });
      assert.equal(studentArea.status, 403);
    }),

    step('registration rejects duplicate mobiles and invalid input', async () => {
      const duplicate = await request('POST', '/api/auth/register', {
        body: { fullName: 'Copy Cat', mobile: '9111100001', classLevel: '7', section: 'B', parentName: 'Copy Parent' },
      });
      assert.equal(duplicate.status, 409);

      const badMobile = await request('POST', '/api/auth/register', {
        body: { fullName: 'Bad Mobile', mobile: 'abc', classLevel: '7', section: 'B', parentName: 'Bad Parent' },
      });
      assert.ok([400, 422].includes(badMobile.status), `invalid mobile -> ${badMobile.status}`);

      const noClass = await request('POST', '/api/auth/register', {
        body: { fullName: 'No Class', mobile: '9333300001', section: 'B', parentName: 'No Class Parent' },
      });
      assert.ok([400, 422].includes(noClass.status), `missing class -> ${noClass.status}`);

      const badSection = await request('POST', '/api/auth/register', {
        body: { fullName: 'Bad Section', mobile: '9333300002', classLevel: '7', section: 'C', parentName: 'Section Parent' },
      });
      assert.ok([400, 422].includes(badSection.status), `section outside A/B -> ${badSection.status}`);
    }),

    step('admin removes an account and that student can no longer sign in', async () => {
      const removed = await request('DELETE', `/api/admin/users/${ctx.outsider.user.id}`, { token: ctx.admin.token });
      assert.equal(removed.status, 200, JSON.stringify(removed.body).slice(0, 200));

      const blocked = await request('POST', '/api/auth/login', {
        body: { identifier: ctx.outsider.loginId, password: ctx.outsider.temporaryPassword },
      });
      assert.ok([401, 403].includes(blocked.status), `removed account login -> ${blocked.status}`);
    }),

    step('teacher can close homework so answers stop', async () => {      const closed = await request('PATCH', `/api/teachers/homework/${ctx.homeworkId}`, {
        token: ctx.teacher.token,
        body: { status: 'CLOSED' },
      });
      assert.equal(closed.status, 200);

      const form = new FormData();
      form.append('answer', 'Late answer attempt');
      const res = await request('POST', `/api/students/homework/${ctx.homeworkId}/submit`, {
        token: ctx.student.token,
        form,
      });
      assert.equal(res.status, 400, 'closed homework rejects new answers');
    }),

    step('only the administrator can download or restore a backup', async () => {
      const teacherDownload = await request('GET', '/api/admin/backup', { token: ctx.teacher.token });
      assert.equal(teacherDownload.status, 403);

      const form = new FormData();
      form.append('file', new Blob(['{}'], { type: 'application/json' }), 'x.json');
      const studentUpload = await request('POST', '/api/admin/backup/restore', {
        token: ctx.student.token,
        form,
      });
      assert.equal(studentUpload.status, 403);
    }),

    step('admin downloads a full backup of every table', async () => {
      const res = await request('GET', '/api/admin/backup', { token: ctx.admin.token });
      assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
      assert.match(res.headers['content-disposition'] || '', /attachment; filename="school-portal-backup-.*\.json"/);

      const dump = Buffer.isBuffer(res.body) ? JSON.parse(res.body.toString('utf8')) : res.body;
      ctx.backup = dump;
      assert.equal(dump.format, 'school-portal-backup');
      assert.ok(dump.tables.user.length >= 3, 'every account is in the backup');
      assert.ok(dump.tables.assignment.length >= 1, 'homework is in the backup');
      assert.ok(dump.tables.evaluation.length >= 1, 'marks are in the backup');
      assert.equal(dump.totalRecords, Object.values(dump.counts).reduce((sum, n) => sum + n, 0));
      assert.ok(dump.tables.user.some((user) => user.role === 'ADMIN'), 'administrator included');
      assert.ok(dump.tables.user.every((user) => typeof user.passwordHash === 'string'), 'logins keep passwords');
    }),

    step('admin downloads student, teacher, homework and report sections separately', async () => {
      const expected = {
        students: { header: /Admission No,Roll No,Student Name,Login Mobile/, file: 'student-logins' },
        teachers: { header: /Employee ID,Teacher Name,Login Email/, file: 'teacher-logins' },
        homework: { header: /Homework ID,Title,Class,Subject,Teacher/, file: 'homework' },
        reports: { header: /Student,Admission No,Class,Homework,Subject,Submitted/, file: 'student-homework-reports' },
      };
      for (const [section, expectedSection] of Object.entries(expected)) {
        // eslint-disable-next-line no-await-in-loop
        const res = await request('GET', `/api/admin/backup/export/${section}`, { token: ctx.admin.token });
        assert.equal(res.status, 200, `${section} -> ${res.status}`);
        assert.match(res.headers['content-type'] || '', /text\/csv/);
        assert.match(res.headers['content-disposition'] || '', new RegExp(`${expectedSection.file}-.*\\.csv`));
        const csv = res.body.toString('utf8');
        assert.match(csv, expectedSection.header, `${section} headers`);
        assert.ok(csv.trim().split('\r\n').length >= 2, `${section} has at least one data row`);
      }
      const unknown = await request('GET', '/api/admin/backup/export/nonsense', { token: ctx.admin.token });
      assert.equal(unknown.status, 404);
    }),

    step('backup upload rejects a file that is not a backup', async () => {
      const form = new FormData();
      form.append('file', new Blob([JSON.stringify({ hello: 'world' })], { type: 'application/json' }), 'nope.json');
      const res = await request('POST', '/api/admin/backup/restore', { token: ctx.admin.token, form });
      assert.equal(res.status, 400);
      assert.match(res.body.message, /not created by the portal/i);
    }),

    step('uploading the backup puts every account and mark back after maintenance', async () => {
      const before = {
        evaluations: await prisma.evaluation.count(),
        users: await prisma.user.count(),
        assignments: await prisma.assignment.count(),
      };
      const student = await prisma.studentProfile.findFirst({ include: { user: true } });
      const originalName = student.user.fullName;

      // Simulate the data loss an administrator might hit during maintenance.
      await prisma.evaluation.deleteMany({});
      await prisma.user.update({ where: { id: student.userId }, data: { fullName: 'Maintenance Placeholder' } });
      assert.equal(await prisma.evaluation.count(), 0);

      const form = new FormData();
      form.append(
        'file',
        new Blob([JSON.stringify(ctx.backup)], { type: 'application/json' }),
        'school-portal-backup.json'
      );
      const res = await request('POST', '/api/admin/backup/restore', { token: ctx.admin.token, form });
      assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
      assert.equal(res.body.data.totalRecords, ctx.backup.totalRecords);

      assert.equal(await prisma.user.count(), before.users, 'accounts restored');
      assert.equal(await prisma.assignment.count(), before.assignments, 'homework restored');
      assert.equal(await prisma.evaluation.count(), before.evaluations, 'marks restored');
      const restored = await prisma.user.findUnique({ where: { id: student.userId } });
      assert.equal(restored.fullName, originalName, 'restored student name');

      // The administrator can still sign in with the restored password.
      const again = await login('ahmad@school.edu', 'Ahmad@123');
      assert.equal(again.user.role, 'ADMIN');
      ctx.admin = again;
    }),
  ];

  console.log('\n[test] running API scenarios');
  for (const test of tests) {
    // eslint-disable-next-line no-await-in-loop
    await test();
  }

  server.close();
  await prisma.$disconnect().catch(() => {});
  if (fs.existsSync(dbFile)) fs.unlinkSync(dbFile);

  console.log(`\n[test] ${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    for (const failure of failures) {
      console.error(`\n--- ${failure.name}\n${failure.error.stack || failure.error.message}`);
    }
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error('[test] harness error:', error);
  process.exitCode = 1;
});

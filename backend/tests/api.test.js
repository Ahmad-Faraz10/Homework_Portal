'use strict';
/**
 * End-to-end API test for the School Homework Portal.
 *
 * Runs against a throw-away SQLite database (same Prisma models as the MySQL
 * schema) so the whole stack can be exercised without a MySQL server:
 *   prisma generate -> db push -> demo seed -> HTTP requests -> assertions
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
    execFileSync(process.execPath, [file], {
      cwd: backendDir,
      env: process.env,
      stdio: 'pipe',
    });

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
    return { status: response.status, body: payload, headers: response.headers };
  };

  const login = async (email, password) => {
    const res = await request('POST', '/api/auth/login', { body: { email, password } });
    assert.equal(res.status, 200, `login ${email} -> ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
    const token = res.body.data?.token || res.body.token;
    assert.ok(token, 'login response contains a token');
    return { token, user: res.body.data?.user || res.body.user };
  };

  const classroom = await prisma.classroom.findFirst({ where: { name: 'Grade 10' } });
  const subject = await prisma.subject.findFirst({ where: { code: 'MATH10' } });
  const aarav = await prisma.studentProfile.findFirst({ where: { user: { email: 'aarav@student.edu' } } });
  const sara = await prisma.studentProfile.findFirst({ where: { user: { email: 'sara@student.edu' } } });
  assert.ok(classroom && subject && aarav && sara, 'seed data present');

  const ctx = {};
  const tests = [
    step('health endpoint reports the datasource', async () => {
      const res = await request('GET', '/api/health');
      assert.equal(res.status, 200);
      assert.equal(res.body.data.status, 'ok');
    }),

    step('admin logs in and reads dashboard statistics', async () => {
      ctx.admin = await login('ahmad@school.edu', 'Ahmad@123');
      assert.equal(ctx.admin.user.role, 'ADMIN');
      const res = await request('GET', '/api/admin/stats', { token: ctx.admin.token });
      assert.equal(res.status, 200);
      assert.ok(res.body.data, 'dashboard payload present');
    }),

    step('admin password hash is never exposed', async () => {
      const res = await request('GET', '/api/admin/teachers?limit=5', { token: ctx.admin.token });
      assert.equal(res.status, 200);
      const serialized = JSON.stringify(res.body);
      assert.ok(!serialized.includes('passwordHash'), 'no password hashes in API output');
      assert.ok(!serialized.includes('Ahmad@123'), 'no passwords in API output');
    }),

    step('admin teacher actions accept the id returned by the teacher list', async () => {
      const created = await request('POST', '/api/admin/teachers', {
        token: ctx.admin.token,
        body: {
          fullName: 'Regression Teacher',
          email: 'regression.teacher@school.edu',
          employeeId: 'EMP-REG-1',
          password: 'Teacher@123',
        },
      });
      assert.equal(created.status, 201, JSON.stringify(created.body));

      const list = await request('GET', '/api/admin/teachers?limit=100&search=regression.teacher', { token: ctx.admin.token });
      assert.equal(list.status, 200);
      const item = (list.body.data?.items || []).find((row) => row.email === 'regression.teacher@school.edu');
      assert.ok(item, 'created teacher appears in the list');
      assert.ok(item.teacherProfile?.id, 'list exposes the teacher profile id');

      // Screens send the row id from this list, which is the user account id.
      const status = await request('PATCH', `/api/admin/teachers/${item.id}/status`, {
        token: ctx.admin.token,
        body: { status: 'INACTIVE' },
      });
      assert.equal(status.status, 200, `status by user id -> ${status.status} ${JSON.stringify(status.body)}`);

      const activity = await request('GET', `/api/admin/teachers/${item.id}/activity`, { token: ctx.admin.token });
      assert.equal(activity.status, 200, `activity by user id -> ${activity.status}`);

      const reset = await request('POST', `/api/admin/teachers/${item.id}/reset-password`, { token: ctx.admin.token });
      assert.equal(reset.status, 200, `reset by user id -> ${reset.status}`);

      const byProfile = await request('POST', `/api/admin/teachers/${item.teacherProfile.id}/reset-password`, { token: ctx.admin.token });
      assert.equal(byProfile.status, 200, 'teacher profile id is still accepted');

      await request('PATCH', `/api/admin/teachers/${item.id}/status`, { token: ctx.admin.token, body: { status: 'ACTIVE' } });
      ctx.regressionTeacher = item;
    }),

    step('admin can create a classroom with the teacher id from the list', async () => {
      const session = await prisma.academicSession.findFirst({ where: { isActive: true } });
      assert.ok(session, 'active session exists');

      const res = await request('POST', '/api/admin/classes', {
        token: ctx.admin.token,
        body: {
          name: 'Grade 12',
          section: 'C',
          academicSessionId: session.id,
          teacherId: ctx.regressionTeacher.id,
        },
      });
      assert.equal(res.status, 201, `classroom with teacher user id -> ${res.status} ${JSON.stringify(res.body)}`);
      assert.equal(res.body.data.classroom.teacherId, ctx.regressionTeacher.teacherProfile.id, 'classroom stored the teacher profile id');
    }),

    step('teacher logs in and sees an assigned classroom', async () => {
      ctx.teacher = await login('priya.sharma@school.edu', 'Demo@12345');
      assert.equal(ctx.teacher.user.role, 'TEACHER');
      const res = await request('GET', '/api/teachers/classrooms', { token: ctx.teacher.token });
      assert.equal(res.status, 200);
      const payload = JSON.stringify(res.body.data);
      assert.ok(payload.includes('Grade 10'), 'assigned classroom is listed');
    }),

    step('student logs in and gets dashboard analytics', async () => {
      ctx.student = await login('aarav@student.edu', 'Demo@12345');
      assert.equal(ctx.student.user.role, 'STUDENT');
      const res = await request('GET', '/api/students/dashboard', { token: ctx.student.token });
      assert.equal(res.status, 200);
      assert.equal(typeof res.body.data.marks.percentage, 'number');
      assert.ok(res.body.data.marks.percentage > 0, 'published evaluations produce a percentage');
    }),

    step('role based authorization blocks students from admin routes', async () => {
      const res = await request('GET', '/api/admin/stats', { token: ctx.student.token });
      assert.equal(res.status, 403);
    }),

    step('students only see homework from approved classrooms', async () => {
      const res = await request('GET', '/api/assignments?limit=50', { token: ctx.student.token });
      assert.equal(res.status, 200);
      const items = res.body.data.items;
      assert.ok(items.length > 0, 'assignments are visible');
      for (const item of items) {
        assert.equal(item.classroom.name, 'Grade 10', 'no Grade 9 homework leaks to a Grade 10 student');
      }
    }),

    step('teacher creates a draft assignment, then publishes it', async () => {
      const created = await request('POST', '/api/assignments', {
        token: ctx.teacher.token,
        body: {
          title: 'API Test Worksheet',
          instructions: 'Solve every question and upload photographs of your work.',
          classroomId: classroom.id,
          subjectId: subject.id,
          maxMarks: 25,
          dueDate: new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString(),
          allowLate: true,
          allowResubmission: true,
        },
      });
      assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
      ctx.assignmentId = created.body.data.id || created.body.data.assignment?.id;
      assert.ok(ctx.assignmentId, 'assignment id returned');

      const published = await request('POST', `/api/assignments/${ctx.assignmentId}/publish`, {
        token: ctx.teacher.token,
      });
      assert.equal(published.status, 200);
    }),

    step('teacher cannot publish homework for a classroom they do not teach', async () => {
      const otherClassroom = await prisma.classroom.findFirst({ where: { name: 'Grade 9' } });
      const res = await request('POST', '/api/assignments', {
        token: ctx.teacher.token,
        body: {
          title: 'Unauthorized Classroom Homework',
          instructions: 'This must be rejected by classroom level access control.',
          classroomId: otherClassroom.id,
          subjectId: subject.id,
          maxMarks: 10,
          dueDate: new Date(Date.now() + 86400000).toISOString(),
        },
      });
      assert.ok(res.status === 403 || res.status === 400, `expected rejection, got ${res.status}`);
    }),

    step('student submits written answer with an attached PDF', async () => {
      const form = new FormData();
      form.append('assignmentId', String(ctx.assignmentId));
      form.append('answerText', 'Answers for every question are attached as a PDF.');
      form.append('files', new Blob(['%PDF-1.4 test homework'], { type: 'application/pdf' }), 'answers.pdf');
      const res = await request('POST', '/api/submissions', { token: ctx.student.token, form });
      assert.equal(res.status, 201, JSON.stringify(res.body).slice(0, 300));
      ctx.submissionId = res.body.data.submissionId || res.body.data.id || res.body.data.submission?.id;
      assert.ok(ctx.submissionId, 'submission id returned');
      assert.equal(res.body.data.isLate ?? false, false);
    }),

    step('submitted homework appears in the student history and teacher queue', async () => {
      const mine = await request('GET', '/api/submissions/my?limit=50', { token: ctx.student.token });
      assert.equal(mine.status, 200);
      assert.ok(
        mine.body.data.items.some((item) => item.id === ctx.submissionId),
        'submission listed in student history'
      );

      const queue = await request('GET', '/api/submissions/pending?limit=50', { token: ctx.teacher.token });
      assert.equal(queue.status, 200);
      const queueItems = queue.body.data.items || queue.body.data.submissions || [];
      assert.ok(
        queueItems.some((item) => item.id === ctx.submissionId),
        'submission listed for evaluation'
      );
    }),

    step('teacher cannot award more marks than the maximum', async () => {
      const res = await request('PUT', `/api/evaluations/${ctx.submissionId}`, {
        token: ctx.teacher.token,
        body: { marks: 999, comments: 'Out of range', publish: true },
      });
      assert.ok([400, 422].includes(res.status), 'marks above maximum are rejected');
    }),

    step('teacher saves a draft evaluation, then publishes the marks', async () => {
      const draft = await request('PUT', `/api/evaluations/${ctx.submissionId}`, {
        token: ctx.teacher.token,
        body: { marks: 21, comments: 'Draft feedback', publish: false },
      });
      assert.equal(draft.status, 200, JSON.stringify(draft.body).slice(0, 300));

      const hidden = await request('GET', '/api/students/results', { token: ctx.student.token });
      assert.equal(hidden.status, 200);
      assert.ok(
        !hidden.body.data.results.some((row) => row.submissionId === ctx.submissionId),
        'draft marks stay hidden from the student'
      );

      const published = await request('PUT', `/api/evaluations/${ctx.submissionId}`, {
        token: ctx.teacher.token,
        body: { marks: 21, comments: 'Well structured answers.', publish: true },
      });
      assert.equal(published.status, 200);

      const visible = await request('GET', '/api/students/results', { token: ctx.student.token });
      const row = visible.body.data.results.find((entry) => entry.submissionId === ctx.submissionId);
      assert.ok(row, 'published result visible to the student');
      assert.equal(row.obtainedMarks, 21);
      assert.equal(row.maxMarks, 25);
      assert.equal(row.comments, 'Well structured answers.');
    }),

    step('published marks update the student percentage', async () => {
      const res = await request('GET', '/api/students/performance', { token: ctx.student.token });
      assert.equal(res.status, 200);
      assert.ok(res.body.data.marks.evaluatedMax >= 25, 'evaluated maximum includes the new evaluation');
      assert.ok(res.body.data.marks.percentage > 0);
    }),

    step('another student cannot read or download this submission', async () => {
      ctx.other = await login('sara@student.edu', 'Demo@12345');
      const detail = await request('GET', `/api/submissions/${ctx.submissionId}`, { token: ctx.other.token });
      assert.ok([403, 404].includes(detail.status), `expected 403/404, got ${detail.status}`);

      const file = await prisma.submissionFile.findFirst({
        where: { attempt: { submissionId: ctx.submissionId } },
      });
      assert.ok(file, 'uploaded file persisted');
      const download = await request('GET', `/api/files/submission/${file.id}`, { token: ctx.other.token });
      assert.ok([403, 404].includes(download.status), `expected 403/404 for file, got ${download.status}`);
    }),

    step('owner downloads their uploaded homework file', async () => {
      const file = await prisma.submissionFile.findFirst({
        where: { attempt: { submissionId: ctx.submissionId } },
      });
      const res = await request('GET', `/api/files/submission/${file.id}`, { token: ctx.student.token });
      assert.equal(res.status, 200);
      assert.ok(res.body.length > 0, 'file bytes returned');
    }),

    step('evaluation raises a notification for the student', async () => {
      const res = await request('GET', '/api/notifications?limit=20', { token: ctx.student.token });
      assert.equal(res.status, 200);
      assert.ok(res.body.data.items.length > 0, 'notifications exist');
      assert.ok(res.body.data.unread >= 1, 'unread counter is tracked');
    }),

    step('student registration accepts only name, mobile, class, section and contact', async () => {
      const res = await request('POST', '/api/auth/register', {
        body: { fullName: 'Meera Nair', mobile: '9000000001', classLevel: 'Grade 10', section: 'A', contact: '9000000002' },
      });
      assert.equal(res.status, 201, JSON.stringify(res.body).slice(0, 300));
      const { user, loginId, temporaryPassword } = res.body.data;
      assert.equal(user.studentProfile.approvalStatus, 'PENDING');
      assert.equal(user.studentProfile.requestedClass, 'Grade 10');
      assert.equal(user.studentProfile.requestedSection, 'A');
      assert.ok(user.studentProfile.admissionNo, 'admission number generated automatically');
      assert.ok(temporaryPassword && temporaryPassword.length >= 8, 'temporary password issued');
      assert.equal(loginId, '9000000001');
      assert.ok(!JSON.stringify(res.body).includes('passwordHash'), 'password hash never exposed');
      ctx.registered = { mobile: '9000000001', temporaryPassword };
    }),

    step('registered student signs in with the mobile number and issued password', async () => {
      const res = await request('POST', '/api/auth/login', {
        body: { identifier: ctx.registered.mobile, password: ctx.registered.temporaryPassword },
      });
      assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
      assert.equal(res.body.data.user.role, 'STUDENT');
      ctx.registered.token = res.body.data.token;
    }),

    step('pending registration cannot see classroom homework before approval', async () => {
      const res = await request('GET', '/api/assignments?limit=50', { token: ctx.registered.token });
      if (res.status === 200) {
        assert.equal(res.body.data.items.length, 0, 'no homework before approval');
      } else {
        assert.equal(res.status, 403, `unexpected status ${res.status}`);
      }
    }),

    step('registration rejects a duplicate mobile number', async () => {
      const res = await request('POST', '/api/auth/register', {
        body: { fullName: 'Duplicate Student', mobile: '9000000001', classLevel: 'Grade 10', section: 'A', contact: '9000000002' },
      });
      assert.equal(res.status, 409, JSON.stringify(res.body).slice(0, 200));
    }),

    step('registration rejects a missing class and an invalid mobile number', async () => {
      const missingClass = await request('POST', '/api/auth/register', {
        body: { fullName: 'No Class Student', mobile: '9000000009', section: 'A', contact: '9000000002' },
      });
      assert.ok([400, 422].includes(missingClass.status), `missing class -> ${missingClass.status}`);

      const badMobile = await request('POST', '/api/auth/register', {
        body: { fullName: 'Bad Mobile Student', mobile: 'abc', classLevel: 'Grade 10', section: 'A', contact: '9000000002' },
      });
      assert.ok([400, 422].includes(badMobile.status), `invalid mobile -> ${badMobile.status}`);
    }),

    step('reports expose class performance to the admin', async () => {
      const res = await request('GET', '/api/reports/overview', { token: ctx.admin.token });
      assert.equal(res.status, 200);
      assert.ok(res.body.data, 'report payload present');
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

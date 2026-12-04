'use strict';
/* Seeds a throw-away local database with a teacher, homework + PDF attachment,
 * a registered student and a photo submission, so the browser check can click
 * the real View / Download buttons. Not part of the repository. */
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { once } = require('node:events');

const repo = '/workspace/Homework_Portal';
const backendDir = path.join(repo, 'backend');
process.env.NODE_ENV = 'production';
process.env.DATABASE_URL = 'file:./verify.db';
process.env.JWT_SECRET = 'verify-secret-local';
const dbFile = path.join(backendDir, 'prisma', 'verify.db');
if (fs.existsSync(dbFile)) fs.unlinkSync(dbFile);

const runNode = (file) =>
  execFileSync(process.execPath, [file], { cwd: backendDir, env: process.env, stdio: 'pipe' });
runNode(path.join(backendDir, 'scripts', 'prisma-prepare.mjs'));
runNode(path.join(backendDir, 'scripts', 'db-push.mjs'));
runNode(path.join(backendDir, 'prisma', 'seed.js'));

const app = require(path.join(backendDir, 'src', 'app'));

(async () => {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, { token, json, form } = {}) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let body;
    if (form) body = form;
    else if (json) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(json);
    }
    const res = await fetch(base + url, { method, headers, body });
    const type = res.headers.get('content-type') || '';
    return { status: res.status, data: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
  };

  const admin = await call('POST', '/api/auth/login', { json: { identifier: 'ahmad@school.edu', password: 'Ahmad@123' } });
  const at = admin.data.data.token;
  const made = await call('POST', '/api/admin/teachers', {
    token: at,
    json: { fullName: 'Verity Teacher', email: 'verity.teacher@school.edu', password: 'Teacher@123' },
  });
  console.log('teacher:', made.status, made.data.message);

  const t = await call('POST', '/api/auth/login', { json: { identifier: 'verity.teacher@school.edu', password: 'Teacher@123' } });
  const tt = t.data.data.token;

  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
  const hwForm = new FormData();
  hwForm.append('classLevel', '7');
  hwForm.append('section', 'B');
  hwForm.append('subject', 'Science');
  hwForm.append('title', 'Plants around us');
  hwForm.append('instructions', 'Read the attached question paper and answer all five questions.');
  hwForm.append('maxMarks', '20');
  hwForm.append('dueDate', new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10));
  hwForm.append('attachments', new Blob([pdf], { type: 'application/pdf' }), 'questions.pdf');
  const hw = await call('POST', '/api/teachers/homework', { token: tt, form: hwForm });
  const hwId = hw.data.data.homework.id;
  console.log('homework:', hw.status, hwId, hw.data.data.homework.attachments.map((f) => f.url).join(','));

  const reg = await call('POST', '/api/auth/register', {
    json: { fullName: 'Verity Student', mobile: '9555500001', classLevel: '7', section: 'B', contact: '9555500002' },
  });
  const st = reg.data.data.token;
  console.log('student:', reg.status, 'temp password:', reg.data.data.temporaryPassword);

  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
    'base64'
  );
  const subForm = new FormData();
  subForm.append('answer', 'Plants need water and sunlight.');
  subForm.append('files', new Blob([png], { type: 'image/png' }), 'notebook.png');
  const sub = await call('POST', `/api/students/homework/${hwId}/submit`, { token: st, form: subForm });
  console.log('submission:', sub.status);

  server.close();
  console.log('SEEDED', JSON.stringify({ hwId }));
})().catch((e) => {
  console.error('seed failed', e);
  process.exit(1);
});

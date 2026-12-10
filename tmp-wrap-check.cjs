const { spawn } = require('child_process');
const { chromium } = require('/opt/appjet/browser/node_modules/playwright');

const PORT = 4322;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = '/tmp/hpdata-wrap';
const LONG_TITLE = 'Very long multiplication and division practice worksheet with word problems from chapter four for revision before the unit test';

const server = spawn(process.execPath, ['backend/src/server.js'], {
  cwd: '/workspace/Homework_Portal',
  env: { ...process.env, DATA_DIR, PORT: String(PORT), SERVE_CLIENT: 'true', AUTO_BOOTSTRAP_DEMO_DB: 'true', SEED_DEMO_DATA: 'true' },
  stdio: 'ignore',
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, { token, method = 'GET', body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const url = `${BASE}/api${path.replace(/^\/api/, '')}`;
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(json)}`);
  return json.data;
}

async function ready() {
  for (let i = 0; i < 90; i += 1) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch { /* not up yet */ }
    await wait(700);
  }
  throw new Error('server did not start');
}

const failures = [];
const record = (name, passed, detail) => {
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name} :: ${JSON.stringify(detail)}`);
  if (!passed) failures.push(name);
};

async function measure(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const style = getComputedStyle(el);
    const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.35;
    const rect = el.getBoundingClientRect();
    return {
      text: el.textContent.trim().slice(0, 60),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      lines: Math.round(rect.height / lineHeight),
      clipped: el.scrollWidth - el.clientWidth > 1,
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth > 1,
    };
  }, selector);
}

(async () => {
  let browser;
  try {
    await ready();

    const teacher = await api('/api/auth/login', { method: 'POST', body: { identifier: 'priya.sharma@school.edu', password: 'Demo@12345', role: 'TEACHER' } });
    const teacherToken = teacher.token;
    const listing = await api('/teachers/homework', { token: teacherToken });
    const classroom = listing.classes[0];

    const created = await api('/teachers/homework', {
      method: 'POST',
      token: teacherToken,
      body: {
        title: LONG_TITLE,
        instructions: 'Solve all questions on page 12.',
        classLevel: classroom.className,
        section: classroom.section,
        subject: listing.subjects?.[0] || 'Mathematics',
        maxMarks: 10,
        dueDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
      },
    });
    const homeworkId = created.homework?.id || created.id;

    const student = await api('/api/auth/login', { method: 'POST', body: { identifier: '9000000001', password: 'Demo@12345', role: 'STUDENT' } });
    const studentToken = student.token;
    await api(`/students/homework/${homeworkId}/submit`, { method: 'POST', token: studentToken, body: { answer: '1) 12  2) 15  3) 18' } });

    const detail = await api(`/teachers/homework/${homeworkId}`, { token: teacherToken });
    const sentRow = (detail.students || []).find((row) => row.submissionId);
    if (sentRow) {
      await api(`/teachers/submissions/${sentRow.submissionId}/grade`, { method: 'POST', token: teacherToken, body: { marks: 8, comment: 'Good work, write the steps next time.' } });
    } else {
      throw new Error('student submission was not found on the homework page');
    }

    browser = await chromium.launch();
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Student', exact: true }).click();
    await page.locator('input[type="text"]').fill('9000000001');
    await page.locator('input[type="password"]').fill('Demo@12345');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL('**/student', { timeout: 20000 });

    for (const viewport of [{ name: 'desktop', width: 1280, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      await page.goto(`${BASE}/student`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.list-row .wrap-title', { timeout: 15000 });
      const sent = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('.list-row')];
        const row = rows.find((r) => r.querySelector('.wrap-title')?.textContent.includes('multiplication and division practice'));
        const title = row?.querySelector('.wrap-title');
        if (!title) return null;
        const style = getComputedStyle(title);
        const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.35;
        const rect = title.getBoundingClientRect();
        return {
          text: title.textContent.trim().slice(0, 50),
          lines: Math.round(rect.height / lineHeight),
          clipped: title.scrollWidth - title.clientWidth > 1,
          rowOverflow: row.scrollWidth - row.clientWidth > 1,
          pageOverflow: document.documentElement.scrollWidth - window.innerWidth > 1,
        };
      });
      record(`dashboard sent-homework title wraps (${viewport.name})`, Boolean(sent) && sent.lines >= 2 && !sent.clipped && !sent.pageOverflow, sent);

      await page.goto(`${BASE}/student/marks`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.data-table', { timeout: 15000 });
      const marks = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('.data-table tbody tr')];
        const row = rows.find((r) => r.textContent.includes('multiplication and division practice'));
        const title = row?.querySelector('.wrap-title');
        if (!title) return null;
        const style = getComputedStyle(title);
        const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.35;
        const rect = title.getBoundingClientRect();
        return {
          text: title.textContent.trim().slice(0, 50),
          lines: Math.round(rect.height / lineHeight),
          clipped: title.scrollWidth - title.clientWidth > 1,
          rowOverflow: row.scrollWidth - row.clientWidth > 1,
          pageOverflow: document.documentElement.scrollWidth - window.innerWidth > 1,
        };
      });
      record(`marks table title wraps (${viewport.name})`, Boolean(marks) && marks.lines >= 2 && !marks.clipped && !marks.rowOverflow && !marks.pageOverflow, marks);

      await page.goto(`${BASE}/student/homework/${homeworkId}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.page-title', { timeout: 15000 });
      const header = await measure(page, '.page-title');
      record(`homework page heading wraps (${viewport.name})`, Boolean(header) && header.lines >= 2 && !header.pageOverflow, header);
    }

    await context.close();
  } catch (err) {
    console.log(`FAIL script :: ${err.message}`);
    failures.push('script');
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.kill('SIGKILL');
  }

  console.log(failures.length ? `RESULT failed: ${failures.join(', ')}` : 'RESULT all wrap checks passed');
  process.exit(failures.length ? 1 : 0);
})();

/* Bounded check: long homework titles wrap and nothing spills outside the page
   in the teacher and admin panels. Temporary verification script. */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('/opt/appjet/browser/node_modules/playwright');

const ROOT = __dirname;
const PORT = Number(process.env.PANEL_PORT || 4407);
const EXTERNAL_BASE = process.env.PANEL_BASE || '';
const BASE = EXTERNAL_BASE || `http://127.0.0.1:${PORT}`;
const DB_DIR = path.join(os.tmpdir(), `hp-panel-${Date.now()}`);
const DB_URL = `file:${path.join(DB_DIR, 'dev.db')}`;
const LONG_TITLE =
  'Very long multiplication and division practice worksheet with fractions decimals and word problems for revision before the term exam';

const results = [];
let serverLog = '';
const record = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} :: ${JSON.stringify(detail)}`);
};

const env = {
  ...process.env,
  DATABASE_URL: DB_URL,
  SEED_DEMO_DATA: 'true',
  PORT: String(PORT),
  NODE_ENV: 'test',
};

function run(cmd, args, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: ROOT, env: { ...env, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('exit', (code) => (code === 0 ? resolve(out) : reject(new Error(`${cmd} ${args.join(' ')} failed: ${out.slice(-600)}`))));
  });
}

async function api(pathname, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE}/api${pathname}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(`${method} ${pathname} -> ${res.status} ${JSON.stringify(json).slice(0, 240)}`);
  }
  return json.data ?? json;
}

const overflow = (page) =>
  page.evaluate(() => {
    const doc = document.documentElement;
    return {
      scrollWidth: doc.scrollWidth,
      innerWidth: window.innerWidth,
      bodyScroll: document.body.scrollWidth,
      overflow: doc.scrollWidth > window.innerWidth + 1 || document.body.scrollWidth > window.innerWidth + 1,
    };
  });

const titleMetrics = (page) =>
  page.evaluate((needle) => {
    const el = [...document.querySelectorAll('.wrap-title, .page-title, h1, h2, h3, h4, h5, h6, td, .card-body div')]
      .filter((node) => node.textContent && node.textContent.includes(needle))
      .sort((a, b) => a.textContent.length - b.textContent.length)[0];
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const lineHeight = parseFloat(style.lineHeight) || 19;
    const parent = el.parentElement?.getBoundingClientRect();
    return {
      text: el.textContent.trim().slice(0, 42),
      height: Math.round(rect.height),
      lines: Math.round(rect.height / lineHeight),
      clipped: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1,
      spillsParent: parent ? Math.round(rect.right - parent.right) > 1 : false,
      whiteSpace: style.whiteSpace,
    };
  }, 'Very long multiplication');

async function newContext(browser, token, user, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await context.addInitScript(
    ([t, u]) => {
      localStorage.setItem('shp_token', t);
      localStorage.setItem('shp_user', JSON.stringify(u));
    },
    [token, user],
  );
  return context;
}

(async () => {
  fs.mkdirSync(DB_DIR, { recursive: true });
  let server = null;
  if (!EXTERNAL_BASE) {
    await run('node', ['backend/scripts/prisma-prepare.mjs']);
    await run('node', ['backend/scripts/db-push.mjs']);
    await run('node', ['backend/prisma/seed.js']);
    server = spawn('node', ['backend/src/server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    server.stdout.on('data', (d) => (serverLog += d));
    server.stderr.on('data', (d) => (serverLog += d));
  }

  const cleanup = () => {
    if (server) {
      try { server.kill('SIGKILL'); } catch {}
    }
    try { fs.rmSync(DB_DIR, { recursive: true, force: true }); } catch {}
  };

  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
    if (i === 59) {
      cleanup();
      throw new Error(`server did not start: ${serverLog.slice(-500)}`);
    }
  }

  const teacher = await api('/auth/login', { method: 'POST', body: { email: 'priya.sharma@school.edu', password: 'Demo@12345' } });
  const admin = await api('/auth/login', { method: 'POST', body: { email: 'ahmad@school.edu', password: 'Ahmad@123' } });

  const listings = await api('/teachers/homework', { token: teacher.token });
  const firstClass = (listings.classes || [])[0] || {};
  const created = await api('/teachers/homework', {
    method: 'POST',
    token: teacher.token,
    body: {
      title: LONG_TITLE,
      instructions: 'Solve every question and show your working. Write the full method for each division sum so the steps are easy to follow when marked.',
      classLevel: firstClass.className || 'Class 10',
      section: firstClass.section || 'A',
      subject: firstClass.subjects?.[0] || 'Mathematics',
      dueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
      maxMarks: 20,
    },
  });
  const homeworkId = created.homework?.id || created.id;

  const browser = await chromium.launch({
    executablePath: '/opt/appjet/browser-binaries/chromium-1234/chrome-linux64/chrome',
    args: ['--no-sandbox'],
  });

  const viewports = [
    { name: 'desktop', width: 1280, height: 900 },
    { name: 'mobile', width: 390, height: 844 },
  ];

  try {
    for (const vp of viewports) {
      const context = await newContext(browser, teacher.token, teacher.user, { width: vp.width, height: vp.height });
      const page = await context.newPage();

      await page.goto(`${BASE}/teacher`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      const dashOverflow = await overflow(page);
      const dashTitle = await titleMetrics(page);
      record(
        `teacher dashboard long title wraps (${vp.name})`,
        Boolean(dashTitle) && dashTitle.lines >= 2 && !dashTitle.clipped && !dashTitle.spillsParent && !dashOverflow.overflow,
        { ...dashTitle, ...dashOverflow },
      );

      await page.goto(`${BASE}/teacher/sent`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      const sentOverflow = await overflow(page);
      const sentTitle = await titleMetrics(page);
      record(
        `teacher sent list long title wraps (${vp.name})`,
        Boolean(sentTitle) && sentTitle.lines >= 2 && !sentTitle.clipped && !sentTitle.spillsParent && !sentOverflow.overflow,
        { ...sentTitle, ...sentOverflow },
      );

      await page.getByRole('link', { name: /Very long multiplication/i }).first().click();
      await page.waitForTimeout(700);
      const detailOverflow = await overflow(page);
      const detailTitle = await titleMetrics(page);
      record(
        `teacher homework detail heading wraps (${vp.name})`,
        Boolean(detailTitle) && detailTitle.lines >= 2 && !detailTitle.clipped && !detailOverflow.overflow,
        { url: page.url(), ...detailTitle, ...detailOverflow },
      );
      await context.close();

      const adminContext = await newContext(browser, admin.token, admin.user, { width: vp.width, height: vp.height });
      const adminPage = await adminContext.newPage();

      await adminPage.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
      await adminPage.waitForTimeout(400);
      const adminDashOverflow = await overflow(adminPage);
      record(`admin dashboard fits page (${vp.name})`, !adminDashOverflow.overflow, adminDashOverflow);

      await adminPage.goto(`${BASE}/admin/students`, { waitUntil: 'networkidle' });
      await adminPage.waitForTimeout(400);
      const studentsOverflow = await overflow(adminPage);
      record(`admin students list fits page (${vp.name})`, !studentsOverflow.overflow, studentsOverflow);

      const viewButton = adminPage.getByRole('button', { name: /view|report|profile/i }).first();
      if (await viewButton.count()) {
        await viewButton.click();
        await adminPage.waitForTimeout(900);
        const reportOverflow = await adminPage.evaluate(() => {
          const modal = document.querySelector('.modal.show .modal-content');
          return {
            pageOverflow:
              document.documentElement.scrollWidth > window.innerWidth + 1 ||
              document.body.scrollWidth > window.innerWidth + 1,
            modalPresent: Boolean(modal),
            modalOverflow: modal ? modal.scrollWidth > modal.clientWidth + 1 : false,
          };
        });
        record(
          `admin student report fits page (${vp.name})`,
          reportOverflow.modalPresent && !reportOverflow.pageOverflow && !reportOverflow.modalOverflow,
          reportOverflow,
        );
      } else {
        record(`admin student report fits page (${vp.name})`, false, { note: 'no view button found' });
      }

      await adminPage.goto(`${BASE}/admin/teachers`, { waitUntil: 'networkidle' });
      await adminPage.waitForTimeout(400);
      const teachersOverflow = await overflow(adminPage);
      record(`admin teachers list fits page (${vp.name})`, !teachersOverflow.overflow, teachersOverflow);

      await adminContext.close();
    }
  } finally {
    await browser.close();
    cleanup();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`RESULT ${failed.length ? `failed: ${failed.map((f) => f.name).join(', ')}` : 'all panel checks passed'}`);
  process.exit(failed.length ? 1 : 0);
})().catch((error) => {
  console.error('ERROR', error.message);
  process.exit(1);
});

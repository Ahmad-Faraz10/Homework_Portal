const { chromium } = require('/opt/appjet/browser/node_modules/playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:3123';

(async () => {
  const browser = await chromium.launch();
  const out = [];
  const viewports = [
    ['desktop', { width: 1280, height: 900 }],
    ['laptop', { width: 1024, height: 800 }],
    ['mobile', { width: 390, height: 844 }],
  ];

  for (const [name, viewport] of viewports) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
    await page.fill('input[type="email"]', 'priya.sharma@school.edu');
    await page.fill('input[type="password"]', 'Demo@12345');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/teacher**', { timeout: 20000 });
    await page.waitForSelector('.data-table tbody tr', { timeout: 20000 });
    await page.waitForTimeout(600);

    const measure = async (label) => page.evaluate((l) => {
      const wraps = [...document.querySelectorAll('.table-responsive')];
      return {
        label: l,
        innerWidth: window.innerWidth,
        docScrollWidth: document.documentElement.scrollWidth,
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
        tableOverflow: wraps.map((el) => el.scrollWidth - el.clientWidth),
        rows: document.querySelectorAll('.data-table tbody tr').length,
        firstRow: document.querySelector('.data-table tbody tr')?.innerText.replace(/\n+/g, ' | ') ?? null,
      };
    }, label);

    out.push(await measure(`dashboard-${name}`));

    const open = page.locator('a.btn', { hasText: 'Open' }).first();
    if (await open.count()) {
      await open.click();
      await page.waitForSelector('.data-table tbody tr', { timeout: 20000 });
      await page.waitForTimeout(600);
      out.push(await measure(`detail-${name}`));
    }
    out.push({ label: `errors-${name}`, errors });
    await page.close();
  }

  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch((error) => {
  console.error('CHECK FAILED', error);
  process.exit(1);
});

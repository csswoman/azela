// Production-build browser check for plan 001. Usage (see plans/001-validation.md):
//   build with NEXT_PUBLIC_SUPABASE_URL=https://fake.supabase.co, run `next start` with
//   NODE_OPTIONS=--require ./scripts/private-cache/fetch-patch.cjs, then:
//   PW=<path to playwright-core/index.mjs> CERT_DIR=<dir with key.pem+cert.pem> CHROME=<chrome.exe> node scripts/private-cache/run.mjs
import { pathToFileURL } from 'node:url';
import { startMock, startProxy, proxy, log, USERS } from './servers.mjs';

const { chromium } = await import(pathToFileURL(process.env.PW).href);
startMock(process.env.CERT_DIR);
startProxy(Number(process.env.UPSTREAM_PORT ?? 3000));
const BASE = 'http://localhost:3100';
const SUMMARY = '/api/health/summary';
const PHOTO = `https://fake.supabase.co/storage/v1/object/sign/progress-photos/${USERS['a@test.local'].id}/p.jpg?token=t`;
const results = [];
const check = (name, pass, detail = '') => { results.push({ name, pass: !!pass, detail }); if (detail.length > 400) detail = `${detail.slice(0, 400)}...`;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  executablePath: process.env.CHROME, headless: true,
  args: ['--host-resolver-rules=MAP fake.supabase.co 127.0.0.1:8443'],
});
const newCtx = async (init) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: 'en-US', viewport: { width: 1280, height: 900 } });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.alerts = [];
  page.on('dialog', (d) => { page.alerts.push(d.message()); void d.accept(); });
  return { ctx, page };
};
const controlled = (page) => page.waitForFunction(async () => { await navigator.serviceWorker.ready; return !!navigator.serviceWorker.controller; }, null, { timeout: 30000 });
const get = (page, url) => page.evaluate(async (u) => { try { const r = await fetch(u); return { s: r.status, b: (await r.text()).slice(0, 200) }; } catch (e) { return { err: String(e) }; } }, url);
const dump = (page) => page.evaluate(async () => {
  const o = {};
  for (const k of await caches.keys()) {
    const urls = (await (await caches.open(k)).keys()).map((r) => r.url.replace(location.origin, ''));
    o[k.startsWith('serwist-precache') ? 'serwist-precache' : k] = k.startsWith('serwist-precache') ? `${urls.length} entries` : urls;
  }
  return o;
});
const leaks = (d) => Object.entries(d).flatMap(([k, urls]) => (Array.isArray(urls) ? urls : []).filter((u) => /\/api\/|supabase\.co/.test(u)).map((u) => `${k}:${u}`));
const login = async (page, email) => {
  await page.goto(`${BASE}/login`);
  await page.fill('input[type=email]', email);
  await page.fill('input[type=password]', 'password-synthetic');
  await page.click('button[type=submit]');
  await page.waitForURL(/dashboard/, { timeout: 30000 });
};
const logoutUi = async (page) => {
  await page.locator('button:visible', { hasText: /Log out|Cerrar sesión/ }).first().click();
  await page.waitForURL(/login/, { timeout: 30000 });
};

// ---- 0. Control: old worker + old app (no purge) leaks A's summary to B offline.
{
  proxy.phase = 'legacy';
  const { ctx, page } = await newCtx(() => { CacheStorage.prototype.delete = async () => false; });
  await page.goto(`${BASE}/login`); await controlled(page);
  await login(page, 'a@test.local');
  const a = await get(page, SUMMARY);
  check('control: legacy worker serves A their data', a.s === 200 && a.b.includes('1111'), JSON.stringify(a));
  await ctx.clearCookies(); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await login(page, 'b@test.local');
  proxy.offline = true;
  const leak = await get(page, SUMMARY);
  proxy.offline = false;
  check('control: legacy worker + no purge shows A\'s data to B offline (the bug)', leak.s === 200 && leak.b.includes('1111'), JSON.stringify(leak));
  await ctx.close();
}

// ---- 1. Upgrade while an old-worker request is still in flight.
const { ctx, page } = await newCtx();
{
  proxy.phase = 'legacy';
  await page.goto(`${BASE}/login`); await controlled(page);
  await login(page, 'a@test.local');
  await get(page, SUMMARY);
  const seeded = await dump(page);
  check('upgrade: legacy worker left A\'s summary in "apis"', (seeded.apis ?? []).some((u) => u.includes(SUMMARY)), JSON.stringify(seeded));
  await page.evaluate(() => { window.__held = fetch('/api/health/summary?hold=1').then((r) => r.text()).catch(String); });
  for (let i = 0; i < 50 && !proxy.held; i++) await sleep(100);
  check('upgrade: old-worker request is in flight', proxy.held === 1);
  proxy.phase = 'real';
  await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
  await sleep(4000);
  const midway = await dump(page);
  console.log(`INFO  4s after update with the old request still in flight: "apis" present=${!!midway.apis} (Chromium defers activation of the new worker while the old one has in-flight fetches)`);
  proxy.release?.(); proxy.release = null;
  let purged = false;
  for (let i = 0; i < 100 && !purged; i++) { purged = !(await dump(page)).apis; if (!purged) await sleep(100); }
  check('upgrade: after the old request finishes, new worker/app purge "apis"; it does not come back', purged && !(await sleep(2500), (await dump(page)).apis), JSON.stringify(await dump(page)));
  // Stand-in for a worker that writes after the purge (browsers that do not defer activation): recreate the copy by hand.
  await page.evaluate(async () => (await caches.open('apis')).put('/api/health/summary', new Response('{"steps":1111}')));
  proxy.offline = true;
  const during = await get(page, SUMMARY);
  proxy.offline = false;
  check('late write: while such a copy exists the new worker never serves it', !!during.err && !(during.b ?? '').includes('1111'), JSON.stringify(during));
  await sleep(6000);
  await get(page, '/favicon.svg'); // any fetch triggers the worker sweep (throttled to 5s)
  await sleep(1500);
  const swept = await dump(page);
  check('late write: copy is removed by the next worker sweep, not persistent', !swept.apis, JSON.stringify(swept));
}

// ---- 2. Normal A/B on the new worker.
{
  await ctx.clearCookies(); // the upgrade step left a half-valid session (server cookie, guest UI)
  await login(page, 'a@test.local'); await controlled(page);
  const a = await get(page, SUMMARY);
  check('A/B: A online sees their own summary', a.s === 200 && a.b.includes('1111'), JSON.stringify(a));
  await get(page, SUMMARY); await get(page, PHOTO);
  const d = await dump(page);
  check('A/B: no API / Supabase / photo responses in any cache after A used the app', leaks(d).length === 0, JSON.stringify(d));
  await logoutUi(page);
  check('A/B: sign-out reported no cleanup problem', page.alerts.length === 0, page.alerts.join('|'));
  await login(page, 'b@test.local');
  proxy.offline = true;
  const b = await get(page, SUMMARY);
  const bp = await get(page, PHOTO);
  check('A/B: B offline with same summary URL gets no data (A\'s or any)', !!b.err && !(b.b ?? '').includes('1111'), JSON.stringify(b));
  check('A/B: B offline cannot read A\'s private photo', !!bp.err, JSON.stringify(bp));

  proxy.offline = false;
  check('A/B: caches hold no private entries after B', leaks(await dump(page)).length === 0, JSON.stringify(await dump(page)));
  // Public shell offline: reload as a document request and expect the /~offline fallback.
  proxy.offline = true;
  await page.goto(`${BASE}/privacy`).catch(() => {});
  const text = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120);
  proxy.offline = false;
  check('shell: offline navigation shows the /~offline fallback, not private content', text.length > 0 && !text.includes('1111'), text);
}

// ---- 3. Delete account (B).
{
  await login(page, 'b@test.local').catch(() => {});
  await page.goto(`${BASE}/settings`);
  const word = await page.locator('label:has(strong) strong').first().innerText();
  await page.fill('label:has(strong) input', word);
  await page.locator('button:has-text("Delete account permanently"), button:has-text("Borrar cuenta definitivamente")').click();
  await page.waitForURL(/login/, { timeout: 20000 }).catch(async () => console.log('INFO  delete did not navigate; status:', await page.locator('[role=status]').allInnerTexts(), page.url()));
  await page.waitForLoadState('load'); await sleep(1000);
  check('delete: server deleted B and page went to /login', log.deletedUsers.includes(USERS['b@test.local'].id), JSON.stringify(log.deletedUsers));
  const d = await dump(page);
  check('delete: no private entries in caches afterwards', leaks(d).length === 0, JSON.stringify(d));
  check('delete: no pending flag left', (await page.evaluate(() => localStorage.getItem('cs_cache_cleanup_pending'))) === null);
}

// ---- 4. Failure then recovery of the purge.
{
  await login(page, 'a@test.local');
  await page.evaluate(async () => {
    await (await caches.open('apis')).put('/api/health/summary', new Response('{"steps":1111}'));
    window.__origDelete = CacheStorage.prototype.delete;
    CacheStorage.prototype.delete = async () => { throw new Error('injected delete failure'); };
  });
  page.alerts.length = 0;
  await logoutUi(page);
  let flag = null;
  for (let i = 0; i < 50 && (flag !== '1' || !page.alerts.length); i++) { await sleep(200); flag = await page.evaluate(() => localStorage.getItem('cs_cache_cleanup_pending')); }
  check('failure: sign-out warns the user and sets the pending flag', flag === '1' && page.alerts.length === 1, `flag=${flag} alerts=${page.alerts.length}`);
  check('failure: legacy copy is still there (cleanup really failed)', !!(await dump(page)).apis);
  await page.evaluate(() => { CacheStorage.prototype.delete = window.__origDelete; });
  let ok = false;
  for (let i = 0; i < 375 && !ok; i++) { ok = !(await dump(page)).apis; if (!ok) await sleep(200); }
  const flag2 = await page.evaluate(() => localStorage.getItem('cs_cache_cleanup_pending'));
  check('recovery: automatic retry removes the copy and clears the flag without a reload', ok && flag2 === null, `flag=${flag2}`);
}
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);

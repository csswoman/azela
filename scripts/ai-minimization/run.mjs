// Browser check for plan 003 against a production build with a fake Supabase and a fake Gemini. All data is synthetic.
// Same setup as scripts/account-storage/run.mjs (build with NEXT_PUBLIC_SUPABASE_URL=https://fake.supabase.co, GEMINI_API_KEY=fake,
// `next start -p 3005` with NODE_OPTIONS=--require ./scripts/account-storage/fetch-patch.cjs), then:
//   PW=<playwright-core/index.mjs> CERT_DIR=<dir with key.pem+cert.pem> CHROME=<chrome.exe> node scripts/ai-minimization/run.mjs
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { startMock, startProxy, db } from '../account-storage/servers.mjs';
const { chromium } = await import(pathToFileURL(process.env.PW).href);
startMock(process.env.CERT_DIR);
startProxy(3005);
/** Fake Gemini: records every request body and answers with fixed text. */
const google = [];
http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    google.push(JSON.parse(raw || '{}'));
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'respuesta ficticia' }] }, finishReason: 'STOP' }] }));
  });
}).listen(8445, '127.0.0.1');

const results = [];
const check = (name, pass, detail = '') => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${String(detail).slice(0, 300)}]` : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = 'http://localhost:3100';
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--host-resolver-rules=MAP *.supabase.co 127.0.0.1:8443'] });
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: 'es-ES', viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
const page = await ctx.newPage();
const dialogs = [];
page.on('dialog', (d) => { dialogs.push(d.message()); void d.accept(); });
const posts = [];
page.on('request', (r) => { if (r.url().endsWith('/api/ai/chat') && r.method() === 'POST') posts.push(JSON.parse(r.postData())); });

await page.goto(`${BASE}/login`);
for (let i = 0; i < 4; i++) {
  await page.fill('input[type=email]', 'a@test.local');
  await page.fill('input[type=password]', 'password-synthetic');
  await page.click('button[type=submit]');
  try { await page.waitForURL(/dashboard/, { timeout: 10000 }); break; } catch { await page.goto(`${BASE}/login`); await sleep(1500); }
}
await sleep(2000);
await page.getByLabel('Abrir asistente').click();
const input = page.getByPlaceholder('Escribe tu mensaje...');
await input.waitFor();
const bubbles = () => page.locator('.animate-in.fade-in.duration-200').count();
const send = async (text, consent = false) => {
  const before = google.length;
  await input.fill(text);
  await input.press('Enter');
  if (consent) { await page.getByRole('button', { name: 'Acepto' }).click(); }
  for (let i = 0; i < 40 && google.length === before; i++) await sleep(250);
  await sleep(500);
};
const restTables = (from) => db.log.slice(from).filter((l) => l.method === 'GET').map((l) => l.table);
const sysText = (g) => JSON.stringify(g.systemInstruction ?? '');

console.log('\n# B1 default: nothing attached');
check('summary says no records attached', await page.getByText('Sin registros de salud adjuntos').first().isVisible());
let m = db.log.length;
await send('hola, ¿qué tal?', true);
check('POST body has contextCategories []', JSON.stringify(posts.at(-1)?.contextCategories) === '[]', JSON.stringify(posts.at(-1)));
const t1 = restTables(m).filter((t) => t !== 'rpc');
check('server read only cycle_config (display_prefs), no health tables', t1.every((t) => t === 'cycle_config'), t1.join(','));
check('Gemini system instruction says no records attached', sysText(google.at(-1)).includes('No health records attached') || sysText(google.at(-1)).includes('Sin registros de salud adjuntos'));

console.log('\n# B2 attach lab results');
await page.locator('details > summary').first().click();
await page.getByLabel('Análisis de laboratorio').check();
check('summary lists the category', await page.getByText(/Se enviarán a Google: Análisis de laboratorio/).isVisible());
m = db.log.length;
await send('explícame mis análisis');
check('POST body has ["labs"]', JSON.stringify(posts.at(-1)?.contextCategories) === '["labs"]', JSON.stringify(posts.at(-1)?.contextCategories));
const t2 = restTables(m);
check('server read lab_results and nothing else clinical', t2.includes('lab_results') && !t2.some((t) => ['pregnancies', 'medications', 'periods', 'cycle_signs', 'wellbeing_checks', 'daily_logs'].includes(t)), t2.join(','));
check('previous messages were sent as history (same conversation)', (google.at(-1).contents?.length ?? 0) >= 3, google.at(-1).contents?.length);

console.log('\n# B3 reduce categories restarts the conversation');
const dlg = dialogs.length;
await page.getByLabel('Análisis de laboratorio').uncheck();
await sleep(500);
check('confirmation shown before restart', dialogs.length === dlg + 1, dialogs.at(-1));
check('only the greeting is left', await page.getByText('respuesta ficticia').count() === 0);
await send('otra pregunta');
const last = google.at(-1);
check('POST body back to []', JSON.stringify(posts.at(-1)?.contextCategories) === '[]');
check('no earlier message was re-sent', (last.contents ?? []).length === 1, JSON.stringify(last.contents).slice(0, 200));

console.log('\n# B4 withdraw consent clears selection and history');
await page.getByLabel('Análisis de laboratorio').check();
await send('con análisis otra vez');
check('conversation has history again', (google.at(-1).contents?.length ?? 0) >= 3);
await page.evaluate(() => window.dispatchEvent(new Event('cyclesync:ai-consent-revoked')));
await sleep(500);
check('reply history cleared', await page.getByText('respuesta ficticia').count() === 0);
check('selection cleared', !(await page.getByLabel('Análisis de laboratorio').isChecked()));
check('summary back to no records', await page.getByText('Sin registros de salud adjuntos').first().isVisible());

console.log('\n# B5 invalid selection is rejected by the server');
const bad = await page.evaluate(async () => (await fetch('/api/ai/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'x', contextCategories: ['users'] }) })).status);
check('unknown category gives 400', bad === 400, bad);

console.log(`\n${results.filter(Boolean).length}/${results.length} PASS`);
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);

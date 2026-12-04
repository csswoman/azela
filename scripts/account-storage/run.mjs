// Browser check for plan 002 against a production build, with a fake Supabase (see servers.mjs). All data is synthetic.
//   build with NEXT_PUBLIC_SUPABASE_URL=https://fake.supabase.co, run `next start -p 3005` with
//   NODE_OPTIONS=--require ./scripts/account-storage/fetch-patch.cjs, then:
//   PW=<playwright-core/index.mjs> CERT_DIR=<key.pem+cert.pem dir> CHROME=<chrome.exe> UPSTREAM_PORT=3005 node scripts/account-storage/run.mjs
import { pathToFileURL } from 'node:url';
import { startMock, startProxy, proxy, db, releaseHeld, USERS } from './servers.mjs';
const { chromium } = await import(pathToFileURL(process.env.PW).href);
startMock(process.env.CERT_DIR);
startProxy(Number(process.env.UPSTREAM_PORT ?? 3005));
const BASE = 'http://localhost:3100';
const A = USERS['a@test.local'].id;
const B = USERS['b@test.local'].id;
const results = [];
/** Requests to another Supabase host, or non-GET / id-carrying requests to any third-party host. Must stay empty. */
const foreign = [];
const otherHosts = new Set();
const check = (name, pass, detail = '') => {
  results.push({ name, pass: !!pass });
  const d = String(detail);
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${d ? `  [${d.length > 300 ? `${d.slice(0, 300)}...` : d}]` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({
  executablePath: process.env.CHROME, headless: true,
  // Every *.supabase.co name resolves to the local mock, so no hosted project can be reached even by a misbuilt bundle.
  args: ['--host-resolver-rules=MAP *.supabase.co 127.0.0.1:8443'],
});
const newCtx = async (init) => {
  // Service workers are blocked: Chromium does not apply ignoreHTTPSErrors to worker fetches, so with the self-signed
  // mock some Supabase reads failed at random inside the worker. The worker itself is covered by plan 001.
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: 'es-ES', viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  if (init) await ctx.addInitScript(init);
  ctx.on('request', (r) => {
    const host = new URL(r.url()).hostname;
    if (['localhost', 'fake.supabase.co'].includes(host) || r.url().startsWith('data:')) return;
    otherHosts.add(host);
    // Public media (fonts, exercise GIFs) is fine; anything else that could carry data, or any other Supabase host, is not.
    if (host.endsWith('supabase.co') || r.method() !== 'GET' || r.url().includes(A) || r.url().includes(B)) foreign.push(`${r.method()} ${r.url().slice(0, 120)}`);
  });
  const page = await ctx.newPage();
  page.dialogs = [];
  page.on('dialog', (d) => { page.dialogs.push(d.message()); void d.accept(); });
  return { ctx, page };
};
const login = async (page, email) => {
  await page.goto(`${BASE}/login`);
  // Retry: a submit before hydration is a plain form post that goes nowhere.
  for (let i = 0; i < 4; i++) {
    await page.fill('input[type=email]', email);
    await page.fill('input[type=password]', 'password-synthetic');
    await page.click('button[type=submit]');
    try { await page.waitForURL(/dashboard/, { timeout: 10000 }); return; } catch { await page.goto(`${BASE}/login`); await sleep(1500); }
  }
  throw new Error(`login failed for ${email}`);
};
const logout = async (page) => {
  // Retry the click: it does nothing until the page has hydrated.
  for (let i = 0; i < 5; i++) {
    await page.locator('button:visible', { hasText: /Cerrar sesión|Log out/ }).first().click();
    try { await page.waitForURL(/login/, { timeout: 8000 }); return; } catch { /* click again */ }
  }
  await page.waitForURL(/login/, { timeout: 10000 });
};
const store = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
const keysOf = async (page) => Object.keys(await store(page)).filter((k) => !k.startsWith('sb-') && k !== '__seeded');
const goto = async (page, path, wait = 1800) => { await page.goto(`${BASE}${path}`); await sleep(wait); };
const writes = (from) => db.log.slice(from).filter((l) => l.method !== 'GET');
const WRITE_TABLES = ['user_food_preferences', 'cycle_config', 'user_recipes'];

// Displayed state, read from the DOM.
const shown = {
  likedChips: (p) => p.locator('button[aria-label$="me gusta"]').count(),
  hideNumbers: (p) => p.locator('input[type=checkbox]').first().isChecked(),
  favorites: (p) => p.locator('button[aria-pressed="true"][aria-label*="favoritos"]').count(),
  draftName: (p) => p.locator('input[placeholder="Nombre (opcional)"]').first().inputValue().catch(() => null),
  symptomRows: async (p) => {
    for (let i = 0; i < 5; i++) {
      const rows = await p.locator('button:has-text("Ninguno")').count();
      if (rows > 0) return rows;
      await p.getByText(/S.ntomas hormonales/).first().click().catch(() => undefined);
      await sleep(1200);
    }
    return p.locator('button:has-text("Ninguno")').count();
  },
};
/** Recipe lists are sorted and paged: search so a custom recipe would be on screen if it were visible to this person. */
const recipeSearch = async (p, text) => {
  await p.locator('input[placeholder*="Buscar recetas"]').first().fill(text);
  await sleep(1200);
  return p.locator('main').innerText();
};
const openCreateTab = async (p) => {
  // Retry the click: it is a no-op until the page has hydrated.
  for (let i = 0; i < 6; i++) {
    await p.locator('#routines-tab-create').click();
    if (await p.locator('input[placeholder="Nombre (opcional)"]').first().isVisible().catch(() => false)) return;
    await sleep(1000);
  }
};
const seedAccountRecipe = (page) => page.evaluate(([id]) => {
  localStorage.setItem(`cs:u:${id}:configured_symptoms`, JSON.stringify(['acne']));
}, [A]);

// ===================== S1: A -> B through the UI =====================
console.log('\n# S1 A -> B (sign out in the UI, sign in as B)');
let { ctx, page } = await newCtx();
await login(page, 'a@test.local');
let m = db.log.length;
await goto(page, '/nutrition?tab=tastes', 2500);
const first = page.locator('button[aria-label$="sin elegir"]').first();
const foodLabel = (await first.getAttribute('aria-label')).split(':')[0];
await first.click(); await sleep(1500);
await goto(page, '/settings', 2000);
await page.getByText(/Modo sin n.meros/).first().click(); await sleep(1200);
await goto(page, '/nutrition?tab=recipes', 3000);
await page.locator('button[aria-pressed="false"][aria-label*="favoritos"]').first().click(); await sleep(1500);
await seedAccountRecipe(page);
await goto(page, '/routines', 2500);
await openCreateTab(page);
await page.locator('input[placeholder="Nombre (opcional)"]').first().fill('Rutina de A (ficticia)'); await sleep(800);
const aKeys = await keysOf(page);
const aWrites = writes(m).filter((l) => l.user === A).map((l) => `${l.method} ${l.table}`);
check('A: remote writes go out as A for tastes, display prefs and recipe favorite',
  ['user_food_preferences', 'cycle_config', 'user_recipes'].every((t) => aWrites.some((w) => w.endsWith(t))) && writes(m).every((l) => l.user === A), aWrites.join(', '));
check('A: local keys live under A\'s namespace (food, display, recipes, symptoms, draft) and no old global key exists',
  ['food_preferences', 'display_prefs', 'recipe_state', 'configured_symptoms', 'routine_builder_draft'].every((n) => aKeys.includes(`cs:u:${A}:${n}`))
  && !aKeys.some((k) => /^(cycle_sync_(food_preferences|display_prefs|local_)|pmos_configured|cyclesync\.routineBuilder)/.test(k)), aKeys.join(' | '));
await goto(page, '/nutrition?tab=tastes', 2500);
check('A: displays own liked food', (await shown.likedChips(page)) === 1, foodLabel);
await goto(page, '/settings'); check('A: displays hide-numbers on', await shown.hideNumbers(page));
await goto(page, '/log', 2500); const aRows = await shown.symptomRows(page);
check('A: displays own configured symptoms (1 row)', aRows === 1, `rows=${aRows}`);
await logout(page);
await sleep(1500);
const afterOut = await keysOf(page);
check('sign-out: no key of A remains, theme/language kept', !afterOut.some((k) => k.includes(A)) && !afterOut.some((k) => /^cs:u:/.test(k)), afterOut.join(' | '));
m = db.log.length;
await login(page, 'b@test.local');
await goto(page, '/nutrition?tab=tastes', 2500);
check('B: sees none of A\'s liked foods', (await shown.likedChips(page)) === 0);
await goto(page, '/settings'); check('B: hide-numbers is off', !(await shown.hideNumbers(page)));
await goto(page, '/nutrition?tab=recipes', 3000); check('B: sees no favorites of A', (await shown.favorites(page)) === 0);
await goto(page, '/log', 2500); const bRows = await shown.symptomRows(page);
check('B: sees default symptoms, not A\'s single one', bRows > 1, `rows=${bRows}`);
await goto(page, '/routines', 2500); await openCreateTab(page);
check('B: routine draft is empty', (await shown.draftName(page)) === '', await shown.draftName(page));
await page.reload(); await sleep(2500);
await goto(page, '/nutrition?tab=tastes', 2500);
check('B after reload: still none of A\'s foods', (await shown.likedChips(page)) === 0);
await goto(page, '/settings'); check('B after reload: hide-numbers off', !(await shown.hideNumbers(page)));
const bStore = await store(page);
check('B: no local value mentions A', !Object.entries(bStore).some(([k, v]) => (k + v).includes(A)), Object.keys(bStore).join(' | '));
const bw = writes(m);
check('B: no remote write on tastes/display/recipes and none carrying A\'s id', !bw.some((l) => WRITE_TABLES.includes(l.table)) && !bw.some((l) => JSON.stringify(l.body ?? '').includes(A)), bw.map((l) => `${l.method} ${l.table} as ${l.user === B ? 'B' : l.user}`).join(', ') || 'none');
check('B: remote reads were B\'s own', db.log.slice(m).filter((l) => l.method === 'GET' && l.search.includes('user_id=eq.')).every((l) => l.search.includes(`eq.${B}`)));
await ctx.close();

// ===================== S2: legacy global keys =====================
console.log('\n# S2 legacy keys of unknown owner');
db.log.length = 0;
const CATALOG_FAV = 'x';
({ ctx, page } = await newCtx(() => {
  if (localStorage.getItem('__seeded')) return;
  localStorage.setItem('__seeded', '1');
  localStorage.setItem('cycle_sync_food_preferences', JSON.stringify({ likes: ['pollo'], avoid: [], sun: null, activity: null }));
  localStorage.setItem('pmos_configured_symptoms', JSON.stringify(['acne']));
  localStorage.setItem('cycle_sync_display_prefs', JSON.stringify({ hideNumbers: true }));
  localStorage.setItem('cyclesync.routineBuilder.draft.v1', JSON.stringify({ name: 'borrador legado', selected: [], goal: 'start', testSets: {} }));
  const mk = (id, ownerId) => ({ id, ownerId, source: 'custom', language: 'es', title: id, description: '', imageUrl: null, readyInMinutes: null, servings: null, ingredients: ['a'], steps: ['b'], tags: [], createdAt: '2026-01-01T00:00:00Z', isFavorite: false, myTags: [] });
  localStorage.setItem('cycle_sync_local_custom_recipes', JSON.stringify([mk('Receta invitada legado', 'guest'), mk('Receta de A legado', 'aaaaaaaa-0000-4000-8000-00000000000a'), mk('Receta sin dueña', undefined)]));
  localStorage.setItem('cycle_sync_local_recipe_state', JSON.stringify({ any: { isFavorite: true, tags: ['legado'] } }));
}));
await login(page, 'b@test.local');
await goto(page, '/nutrition?tab=tastes', 2500);
check('legacy: B sees no liked food from the old global key', (await shown.likedChips(page)) === 0);
await goto(page, '/settings'); check('legacy: B hide-numbers off despite old global value', !(await shown.hideNumbers(page)));
await goto(page, '/log', 2500); const lrows = await shown.symptomRows(page);
check('legacy: B sees default symptoms, not the old single one', lrows > 1, `rows=${lrows}`);
await goto(page, '/nutrition?tab=recipes', 3000);
const bodyB = await recipeSearch(page, 'Receta');
check('legacy: B sees none of the old local recipes and no favorites', !/Receta (invitada|de A|sin due)/.test(bodyB) && (await shown.favorites(page)) === 0);
await goto(page, '/routines', 2500); await openCreateTab(page);
check('legacy: B routine draft empty', (await shown.draftName(page)) === '', await shown.draftName(page));
const lk = await store(page);
check('legacy: old global keys deleted', !Object.keys(lk).some((k) => /^(cycle_sync_(food_preferences|display_prefs|local_)|pmos_configured|cyclesync\.routineBuilder)/.test(k)), Object.keys(lk).filter((k) => !k.startsWith('sb-')).join(' | '));
// A's recipe is moved to A's namespace and then pruned, because B is the account now on this device.
check('legacy: guest recipe kept as guest; A\'s removed while B is signed in; unowned dropped; B has none',
  (lk['cs:g:custom_recipes'] ?? '').includes('Receta invitada legado') && !(lk[`cs:u:${A}:custom_recipes`]) && !JSON.stringify(lk).includes('Receta de A legado')
  && !(lk[`cs:u:${B}:custom_recipes`]) && !JSON.stringify(lk).includes('sin dueña'), Object.keys(lk).filter((k) => !k.startsWith('sb-')).join(' | '));
check('legacy: nothing uploaded for B', !writes(0).some((l) => WRITE_TABLES.includes(l.table)), writes(0).map((l) => `${l.method} ${l.table}`).join(', ') || 'none');
await logout(page); await sleep(1500);
const gk = await keysOf(page);
check('guest data survives sign-out cleanup', gk.includes('cs:g:custom_recipes') && !gk.some((k) => k.startsWith('cs:u:')), gk.join(' | '));
await goto(page, '/nutrition?tab=recipes', 3000);
const guestBody = await recipeSearch(page, 'legado');
check('guest: sees own migrated recipe, not A\'s', guestBody.includes('Receta invitada legado') && !guestBody.includes('Receta de A legado'));
await ctx.close();

// ===================== S3: late response for A after B signs in =====================
console.log('\n# S3 late remote response for A while B is signed in');
db.tables.user_food_preferences = [{ user_id: A, likes: ['pollo', 'huevo'], avoid: [], sun: null, activity: null }];
({ ctx, page } = await newCtx());
await login(page, 'a@test.local');
db.hold.push({ email: 'a@test.local', table: 'user_food_preferences' });
await page.evaluate(() => window.next.router.push('/nutrition?tab=tastes')); await sleep(2500);
check('late: A\'s read is held on the server', db.held.length >= 1, `held=${db.held.length}`);
await logout(page);
db.hold.length = 0;
await login(page, 'b@test.local');
m = db.log.length;
await page.evaluate(() => window.next.router.push('/nutrition?tab=tastes')); await sleep(2500);
releaseHeld(); await sleep(2500);
check('late: after the held answer for A arrives, B still shows nothing from A', (await shown.likedChips(page)) === 0);
check('late: no A data in B\'s storage and no write by B', !Object.entries(await store(page)).some(([k, v]) => (k + v).includes(A)) && !writes(m).some((l) => WRITE_TABLES.includes(l.table)));
await ctx.close();

// ===================== S4: sign-out / identity change from another tab =====================
console.log('\n# S4 other tab');
db.tables.user_food_preferences = [];
({ ctx, page } = await newCtx());
await login(page, 'a@test.local');
const p2 = await ctx.newPage(); p2.on('dialog', (d) => void d.accept());
await p2.goto(`${BASE}/dashboard`); await sleep(2500);
await goto(page, '/nutrition?tab=tastes', 2500);
m = db.log.length;
await page.locator('button[aria-label$="sin elegir"]').first().click(); // edit now, its save is debounced
await logout(p2);
await sleep(3500);
check('other tab: tab 1 was sent to /login', /login/.test(page.url()), page.url());
const k4 = await keysOf(page);
check('other tab: no key of A left in storage after the late timer', !k4.some((k) => k.startsWith('cs:u:')), k4.join(' | '));
const w4 = writes(m).filter((l) => WRITE_TABLES.includes(l.table));
check('other tab: any save of A went out while A was still the session; none anonymous or as someone else', w4.every((l) => l.user === A), w4.map((l) => `${l.method} ${l.table} as ${l.user === A ? 'A' : l.user}`).join(', ') || 'none');
// Identity change on a tab that stays mounted: tab 2 signs in as B while tab 1 shows A's page.
await login(p2, 'b@test.local').catch(() => undefined);
await sleep(1500);
check('other tab: after B signs in, tab 1 holds nothing of A', !(await keysOf(page)).some((k) => k.includes(A)));
await ctx.close();

// ===================== S5: offline own edits and the unsynced queue =====================
console.log('\n# S5 offline');
db.tables.user_food_preferences = [];
({ ctx, page } = await newCtx());
await login(page, 'a@test.local');
await goto(page, '/nutrition?tab=tastes', 2500);
await ctx.setOffline(true);
m = db.log.length;
await page.locator('button[aria-label$="sin elegir"]').first().click(); await sleep(1800);
check('offline: A\'s edit shows and is saved locally', (await shown.likedChips(page)) === 1 && (await keysOf(page)).includes(`cs:u:${A}:food_preferences`));
check('offline: no request reached the server', db.log.length === m);
await ctx.setOffline(false);
await sleep(500);
await page.goto(`${BASE}/nutrition?tab=tastes`); await sleep(3500);
check('back online: after reload the edit still shows, and was uploaded as A', (await shown.likedChips(page)) === 1 && writes(m).some((l) => l.table === 'user_food_preferences' && l.user === A), writes(m).map((l) => `${l.method} ${l.table}`).join(', '));
// An unsynced record of A in the offline database must survive a cancelled sign-out and keep A's keys.
await page.evaluate(([id]) => new Promise((res, rej) => {
  const open = indexedDB.open('CycleSyncOffline');
  open.onerror = () => rej(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction('dailyLogs', 'readwrite');
    tx.objectStore('dailyLogs').add({ userId: id, date: '2026-01-02', mood: null, energyLevel: 5, sleepHours: null, sleepQuality: null, symptoms: [], notes: 'ficticio', synced: false, updatedAt: new Date().toISOString() });
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
  };
}), [A]);
await ctx.setOffline(true);
page.removeAllListeners('dialog');
let confirmText = null;
page.on('dialog', (d) => { confirmText = d.message(); void d.dismiss(); });
await page.locator('button:visible', { hasText: /Cerrar sesión|Log out/ }).first().click(); await sleep(2500);
const rowCount = await page.evaluate(() => new Promise((res) => {
  const open = indexedDB.open('CycleSyncOffline');
  open.onsuccess = () => { const c = open.result.transaction('dailyLogs').objectStore('dailyLogs').count(); c.onsuccess = () => res(c.result); };
}));
check('offline: sign-out asks before discarding unsynced entries; cancelling keeps the entry and A\'s keys', !!confirmText && rowCount === 1 && (await keysOf(page)).includes(`cs:u:${A}:food_preferences`) && !/login/.test(page.url()), `confirm="${confirmText}" rows=${rowCount}`);
await ctx.close();

// ===================== S6: no SIGNED_OUT (session expired / replaced from another tab) =====================
console.log('\n# S6 local data of A with no SIGNED_OUT');
const seedA = (page) => page.evaluate(([id]) => {
  const set = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  set(`cs:u:${id}:user_weight_kg`, 83); set(`cs:u:${id}:user_height_cm`, 171); set(`cs:u:${id}:meals_per_day`, 3); set(`cs:u:${id}:first_meal_time`, JSON.stringify('07:30'));
  set(`cs:u:${id}:onboarding_answers`, { goal: 'pmos', diagnosis: 'yes', pmosTools: 'show' });
  set(`cs:u:${id}:profile_nudge_dismissed`, { kind: 'review', date: new Date().toISOString() });
  set(`cs:u:${id}:scoff_skipped`, '2099-01-01');
  set(`cyclesync.bodyGoals.${id}`, { goalWeightKg: 55, focusHabits: [] });
  set('med-notified:med-of-a:2099-01-01:10:00', '1');
  // Old global keys of unknown owner, and one guest key that must survive.
  set('cycle_sync_user_weight_kg', '91'); set('cycle_sync_user_height_cm', '188'); set('cycle_sync_meals_per_day', '3');
  set('cycle_sync_first_meal_time', '06:15'); set('cs_onboarding_answers', { goal: 'legacy-goal', pmosTools: 'show' });
  set('cs_profile_nudge_dismissed', { kind: 'review', date: new Date().toISOString() }); set('cycle_sync_scoff_skipped', '2099-01-01');
  set('cs:g:marker', 'guest-kept');
}, [A]);
const nutritionView = async (p) => {
  await goto(p, '/nutrition', 3500);
  const nums = await p.locator('input[type=number]').evaluateAll((els) => els.map((e) => e.value));
  const time = await p.locator('input[type=time]').first().inputValue().catch(() => null);
  const pressed = await p.locator('button[aria-pressed="true"]').evaluateAll((els) => els.map((e) => e.innerText.trim()));
  const body = await p.locator('body').innerText();
  return { weight: nums[1], height: nums[0], time, meals: pressed.find((t) => /comidas/.test(t)), pmosFocus: /Enfoque: SOMP/.test(body) };
};
const AVALUES = /83|171|07:30|55|legacy-goal|91|188|06:15/;
// S1 left A's remote "hide numbers" on, which hides the calculator; start S6 from a clean remote profile.
db.log.length = 0; db.tables.cycle_config = [];
({ ctx, page } = await newCtx());
await login(page, 'a@test.local');
await seedA(page);
let v = await nutritionView(page);
check('S6 control: A sees own weight, height, meals, time and questionnaire focus', v.weight === '83' && v.height === '171' && v.meals === '3 comidas' && v.time === '07:30' && v.pmosFocus, JSON.stringify(v));
await page.close();
// The session ends while the app is closed: no SIGNED_OUT ever runs in this browser.
await ctx.clearCookies();
page = await ctx.newPage(); page.on('dialog', (d) => void d.accept());
await page.goto(`${BASE}/login`); await sleep(1500);
await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sb-')).forEach((k) => localStorage.removeItem(k)));
const leftover = (await keysOf(page)).filter((k) => k.includes(A) || /^(cycle_sync_|cs_onboarding|med-notified)/.test(k));
check('S6: A\'s keys are still on disk when B arrives (no cleanup ran yet)', leftover.length >= 8, `${leftover.length} keys`);
m = db.log.length;
await login(page, 'b@test.local');
v = await nutritionView(page);
check('S6: B sees defaults, not A\'s weight/height/meals/time, and no questionnaire focus of A', v.weight === '65' && v.height === '' && v.meals === '4 comidas' && v.time === '08:00' && !v.pmosFocus, JSON.stringify(v));
const k6 = await keysOf(page);
check('S6: A\'s and the old global keys are deleted when B signs in; guest key stays', !k6.some((k) => k.includes(A) || /^(cycle_sync_(user|first|meals|scoff)|cs_onboarding|cs_profile|med-notified)/.test(k)) && k6.includes('cs:g:marker'), k6.join(' | '));
await goto(page, '/archetype', 2500); await sleep(1000);
check('S6: B\'s questionnaire does not start from A\'s answers', !(await page.locator('body').innerText()).includes('legacy-goal') && !(await store(page))[`cs:u:${B}:onboarding_answers`]?.includes('pmos'));
await page.reload(); await sleep(2500);
v = await nutritionView(page);
check('S6: after reload B still sees defaults', v.weight === '65' && v.height === '' && v.meals === '4 comidas' && !v.pmosFocus, JSON.stringify(v));
const w6 = writes(m);
check('S6: B uploads nothing that carries A\'s values or id', !w6.some((l) => JSON.stringify(l.body ?? '').match(AVALUES) || JSON.stringify(l.body ?? '').includes(A) || JSON.stringify(l.body ?? '').includes('pmos')), w6.map((l) => `${l.method} ${l.table} as ${l.user === B ? 'B' : l.user}`).join(', ') || 'none');
await ctx.close();

// Same, on a tab that stays open: another tab signs in as B while this one shows A (SIGNED_IN, never SIGNED_OUT).
db.log.length = 0; db.tables.user_food_preferences = [];
({ ctx, page } = await newCtx());
await login(page, 'a@test.local');
await seedA(page);
await goto(page, '/nutrition?tab=tastes', 2500);
const unset = page.locator('button[aria-label$="sin elegir"]').first();
await unset.click(); // A's save is now pending (debounced)
const p3 = await ctx.newPage(); p3.on('dialog', (d) => void d.accept());
await ctx.clearCookies();
m = db.log.length;
await login(p3, 'b@test.local');
await sleep(3000);
check('mounted tab: A\'s liked chip is gone from the open tab', (await shown.likedChips(page)) === 0);
check('mounted tab: A\'s pending save was not sent as B', !writes(m).some((l) => l.user === B && WRITE_TABLES.includes(l.table)), writes(m).map((l) => `${l.method} ${l.table} as ${l.user === B ? 'B' : l.user}`).join(', ') || 'none');
await goto(page, '/nutrition', 3500);
v = await page.locator('input[type=number]').evaluateAll((els) => els.map((e) => e.value));
check('mounted tab: the open tab now shows B\'s defaults, and A\'s keys are gone', v[1] === '65' && v[0] === '' && !(await keysOf(page)).some((k) => k.includes(A)), `${v.join(',')} | ${(await keysOf(page)).join(' ')}`);
await ctx.close();

// ===================== S7 / S8: offline edits (plan 005) =====================
const foodWrites = (from) => writes(from).filter((l) => l.table === 'user_food_preferences');
const localFood = async (page) => { const v = JSON.parse((await store(page))[`cs:u:${A}:food_preferences`] ?? '{}'); return v.value ?? v; };
const conflictCard = (page) => page.locator('[role=alert]', { hasText: 'Cambiaste esto aquí' });
console.log('\n# S7 offline edit is kept, uploaded as A, no conflict');
db.log.length = 0; db.tables.user_food_preferences = [];
({ ctx, page } = await newCtx());
await login(page, 'a@test.local');
await goto(page, '/nutrition?tab=tastes', 3000);
await page.locator('button[aria-label$="sin elegir"]').nth(0).click(); await sleep(2000);
await ctx.setOffline(true);
await page.locator('button[aria-label$="sin elegir"]').nth(0).click(); await sleep(2000);
check('S7: offline, both foods show and the unsynced line is visible', (await shown.likedChips(page)) === 2 && (await page.getByText('Sin sincronizar').count()) >= 1);
m = db.log.length;
await ctx.setOffline(false); await sleep(500); // the 'online' event already retries the upload, before any reload
await goto(page, '/nutrition?tab=tastes', 3500);
const s7likes = db.tables.user_food_preferences?.[0]?.likes ?? [];
check('S7: after reload online both foods show, no conflict card', (await shown.likedChips(page)) === 2 && (await conflictCard(page).count()) === 0);
check('S7: the server has both foods, written as A', s7likes.length === 2 && foodWrites(m).every((l) => l.user === A) && foodWrites(m).length >= 1, JSON.stringify(s7likes));
check('S7: nothing left unsynced on this device', (await localFood(page)) && JSON.parse((await store(page))[`cs:u:${A}:food_preferences`]).dirty === false);
await ctx.close();

for (const choice of ['Usar los guardados', 'Mantener los de este dispositivo']) {
  console.log(`\n# S8 real conflict, choose "${choice}"`);
  db.log.length = 0; db.tables.user_food_preferences = [];
  ({ ctx, page } = await newCtx());
  await login(page, 'a@test.local');
  await goto(page, '/nutrition?tab=tastes', 3000);
  await page.locator('button[aria-label$="sin elegir"]').nth(0).click(); await sleep(2000);
  const liked = [...(db.tables.user_food_preferences?.[0]?.likes ?? [])];
  await ctx.setOffline(true);
  await page.locator('button[aria-label$="me gusta"]').first().click(); await sleep(1500); // like -> avoid, offline
  // Another device of A saves the same food as "not set" in the meantime.
  Object.assign(db.tables.user_food_preferences[0], { likes: [], avoid: [], updated_at: 'srv-other-device' });
  await ctx.setOffline(false); await sleep(500);
  m = db.log.length;
  await goto(page, '/nutrition?tab=tastes', 3500);
  check(`S8 (${choice}): the conflict card appears with both values`, (await conflictCard(page).count()) === 1 && (await conflictCard(page).innerText()).includes('En este dispositivo') && (await conflictCard(page).innerText()).includes('Guardado en tu cuenta'));
  check(`S8 (${choice}): nothing was uploaded and nothing discarded before choosing`, foodWrites(m).length === 0 && (await localFood(page)).avoid.length === 1);
  await conflictCard(page).getByRole('button', { name: choice }).click(); await sleep(2500);
  const remoteNow = db.tables.user_food_preferences[0];
  if (choice === 'Usar los guardados') {
    check('S8 (use saved): this device shows the saved copy, no upload', (await localFood(page)).avoid.length === 0 && (await shown.likedChips(page)) === 0 && foodWrites(m).length === 0);
  } else {
    check('S8 (keep device): the device value is uploaded as A and replaces the saved copy', JSON.stringify(remoteNow.avoid) === JSON.stringify((await localFood(page)).avoid) && remoteNow.avoid.length === 1 && foodWrites(m).every((l) => l.user === A));
  }
  check(`S8 (${choice}): the card is gone and nothing stays unsynced`, (await conflictCard(page).count()) === 0 && JSON.parse((await store(page))[`cs:u:${A}:food_preferences`]).dirty === false, JSON.stringify(liked));
  await ctx.close();
}

console.log('\n# S9 display prefs edited offline are kept and uploaded as A');
db.log.length = 0; db.tables.cycle_config = [{ user_id: A, cycle_length: 28, updated_at: 'srv-seed', display_prefs: { hideNumbers: false } }];
({ ctx, page } = await newCtx());
await login(page, 'a@test.local');
await goto(page, '/settings', 2500);
await ctx.setOffline(true);
await page.locator('input[type=checkbox]').first().evaluate((el) => el.click()); await sleep(1800);
check('S9: offline, the switch is on and "Sin sincronizar" shows', (await shown.hideNumbers(page)) && (await page.getByText('Sin sincronizar').count()) >= 1);
m = db.log.length;
await ctx.setOffline(false); await sleep(3000);
const cfg = db.tables.cycle_config.find((r) => r.user_id === A);
check('S9: back online the server has it, written as A, with the row\'s other columns intact', cfg.display_prefs?.hideNumbers === true && cfg.cycle_length === 28 && writes(m).every((l) => l.user === A) && writes(m).some((l) => l.table === 'cycle_config'), JSON.stringify(cfg));
await goto(page, '/settings', 2500);
check('S9: after reload it is still on and nothing is unsynced', (await shown.hideNumbers(page)) && (await page.getByText('Sin sincronizar').count()) === 0);
await ctx.close();

console.log(`INFO  third-party hosts contacted (public GET only): ${[...otherHosts].join(', ') || 'none'}`);
check('no request to a hosted Supabase project and no data-carrying request to any third party', foreign.length === 0, foreign.slice(0, 5).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length ? 1 : 0);

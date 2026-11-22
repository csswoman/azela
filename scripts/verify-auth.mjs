// Run against a local dev server. All browser Supabase requests are intercepted;
// no accounts are created and no emails are sent. This does not verify email delivery.
// Optional: PLAYWRIGHT_MODULE_PATH points to an existing playwright index.mjs.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE_PATH
  ? pathToFileURL(process.env.PLAYWRIGHT_MODULE_PATH).href : 'playwright');
const base = process.env.AUTH_TEST_URL ?? 'http://localhost:3000';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname), 'Use a local server');
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
const context = await browser.newContext({ locale: 'es-PE' });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
const calls = [];
let reply = { status: 400, body: { code: 'invalid_credentials', message: 'Invalid login credentials' } };
let delay = 0;
await context.route('https://*.supabase.co/**', async (route) => {
  const request = route.request();
  calls.push({ url: request.url(), body: request.postDataJSON() });
  if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
  await route.fulfill({ status: reply.status, contentType: 'application/json', body: JSON.stringify(reply.body) });
});
let passed = 0;
const check = async (name, test) => {
  calls.length = 0;
  delay = 0;
  await test();
  passed++;
  console.log(`PASS ${name}`);
};
const open = async (path) => {
  await page.goto(base + path);
  await page.locator('form').waitFor();
  // Wait for hydration and the saved language to be applied before typing.
  await page.getByLabel('Correo electrónico', { exact: true }).waitFor();
};
const loginFields = async () => {
  await page.locator('#email').fill('auth-test@example.com');
  await page.locator('#password').fill('Test-password-123');
};
const registerFields = async () => {
  await page.locator('#fullName').fill('Auth Test');
  await loginFields();
  await page.locator('#confirmPassword').fill('Test-password-123');
};
const submitTwice = () => page.locator('form').evaluate((form) => {
  form.requestSubmit();
  form.requestSubmit();
});

try {
  await check('private routes require authentication', async () => {
    for (const path of ['/settings', '/log', '/habits', '/period-history']) {
      const response = await context.request.get(base + path, { maxRedirects: 0 });
      assert.equal(response.status(), 307);
      assert.equal(new URL(response.headers().location, base).pathname, '/login');
    }
  });
  await check('invalid confirmation link shows an error', async () => {
    await open('/auth/callback?error=access_denied&error_code=otp_expired');
    await page.getByRole('alert').filter({ hasText: 'No pudimos iniciar sesión' }).waitFor();
    assert.equal(await page.getByText('Tu correo está confirmado.', { exact: false }).count(), 0);
  });
  await check('legacy query parameters cannot claim confirmation', async () => {
    await open('/login?confirmed=1');
    assert.equal(await page.getByText('Tu correo está confirmado.', { exact: false }).count(), 0);
  });
  await check('recovery without a session explains how to retry', async () => {
    await open('/reset-password');
    await page.getByRole('alert').filter({ hasText: 'No pudimos validar' }).waitFor();
  });
  await check('registration validates matching passwords', async () => {
    await open('/register');
    await registerFields();
    await page.locator('#confirmPassword').fill('Different-password-123');
    await page.locator('button[type=submit]').click();
    await page.getByRole('alert').filter({ hasText: 'Las contraseñas no coinciden' }).waitFor();
    assert.equal(calls.length, 0);
  });
  await check('registration rejects short passwords before sending', async () => {
    await page.locator('#password').fill('123');
    await page.locator('#confirmPassword').fill('123');
    await page.locator('button[type=submit]').click();
    assert.equal(await page.locator('#password').evaluate((el) => el.validity.tooShort), true);
    assert.equal(calls.length, 0);
  });
  await check('registration sends only one request and shows check-email', async () => {
    await registerFields();
    delay = 500;
    reply = { status: 200, body: { user: { id: 'test-user', email: 'auth-test@example.com' }, session: null } };
    await submitTwice();
    assert.equal(await page.locator('button[type=submit]').isDisabled(), true);
    await page.waitForURL('**/check-email');
    assert.equal(calls.filter((call) => call.url.includes('/signup')).length, 1);
  });
  await check('registration recovers from rate limiting', async () => {
    await open('/register');
    await registerFields();
    reply = { status: 429, body: { code: 'over_email_send_rate_limit', message: 'Too many attempts' } };
    await page.locator('button[type=submit]').click();
    await page.getByRole('alert').filter({ hasText: 'Demasiados intentos' }).waitFor();
    assert.equal(await page.locator('button[type=submit]').isEnabled(), true);
  });
  await check('password login blocks duplicates and concurrent magic links', async () => {
    await open('/login');
    await loginFields();
    delay = 500;
    reply = { status: 400, body: { code: 'invalid_credentials', message: 'Invalid login credentials' } };
    await submitTwice();
    assert.equal(await page.locator('button[type=submit]').isDisabled(), true);
    const magic = page.getByRole('button', { name: /enlace/i });
    assert.equal(await magic.isDisabled(), true);
    await magic.dispatchEvent('click');
    await page.getByRole('alert').filter({ hasText: 'Correo o contraseña incorrectos' }).waitFor();
    assert.equal(calls.filter((call) => call.url.includes('/token')).length, 1);
    assert.equal(calls.filter((call) => call.url.includes('/otp')).length, 0);
    assert.equal(await page.locator('button[type=submit]').isEnabled(), true);
  });
  await check('unconfirmed login routes to check-email', async () => {
    reply = { status: 400, body: { code: 'email_not_confirmed', message: 'Email not confirmed' } };
    await page.locator('button[type=submit]').click();
    await page.waitForURL('**/check-email');
  });
  await check('magic links validate email and block concurrent login', async () => {
    await open('/login');
    await page.locator('#email').fill('invalid-email');
    const magic = page.getByRole('button', { name: /enlace/i });
    await magic.click();
    assert.equal(calls.length, 0);
    await loginFields();
    delay = 500;
    reply = { status: 200, body: {} };
    await magic.click();
    assert.equal(await page.locator('button[type=submit]').isDisabled(), true);
    await page.locator('form').evaluate((form) => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await page.getByRole('heading', { name: /enlace.*enviado/i }).waitFor();
    assert.equal(calls.filter((call) => call.url.includes('/otp')).length, 1);
    assert.equal(calls.filter((call) => call.url.includes('/token')).length, 0);
  });
  assert.deepEqual(pageErrors, [], 'Uncaught browser errors');
  console.log(`${passed} browser auth scenarios passed (mocked Supabase).`);
} finally {
  await browser.close();
}

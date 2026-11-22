// Fake Supabase (http for the Next server, https for the browser) and a reverse proxy in front of `next start`.
// No hosted Supabase project is contacted. Accounts A and B exist only in this file.
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';

export const USERS = {
  'a@test.local': { id: 'aaaaaaaa-0000-4000-8000-00000000000a', steps: 1111 },
  'b@test.local': { id: 'bbbbbbbb-0000-4000-8000-00000000000b', steps: 2222 },
};
const byId = (id) => Object.entries(USERS).find(([, u]) => u.id === id);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (email) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USERS[email].id, email, role: 'authenticated', aud: 'authenticated', exp: 4102444800 })}.sig`;
/** user_metadata per account; `PUT /auth/v1/user` merges into it (plan 003 flips ai_consent_at this way). */
export const userMeta = {};
const userOf = (email) => ({ id: USERS[email].id, aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: userMeta[email] ?? {}, created_at: '2024-01-01T00:00:00Z' });
const session = (email) => ({ access_token: jwt(email), refresh_token: `r-${USERS[email].id}`, token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: userOf(email) });
const emailFromBearer = (req) => {
  const t = (req.headers.authorization ?? '').replace('Bearer ', '').split('.')[1];
  try { return JSON.parse(Buffer.from(t, 'base64url').toString()).email; } catch { return null; }
};
export const log = { deletedUsers: [] };
/** In-memory REST tables, a log of every REST call, and reads held until `releaseHeld()`. */
export const db = { tables: {}, log: [], hold: [], held: [], clock: 0 };
export const releaseHeld = () => db.held.splice(0).forEach((f) => f());

function mock(req, res) {
  if (proxy.offline) return req.destroy(); // offline means Supabase is unreachable too
  const cors = { 'access-control-allow-origin': req.headers.origin ?? '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const send = (status, body, type = 'application/json') => { res.writeHead(status, { ...cors, 'content-type': type }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  if (req.method === 'OPTIONS') return send(204, '');
  const url = new URL(req.url, 'http://x');
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    const p = url.pathname;
    const email = emailFromBearer(req);
    if (process.env.MOCK_DEBUG) console.log('MOCK', req.method, req.url, req.headers.accept, email);
    if (p === '/auth/v1/token') {
      const body = JSON.parse(raw || '{}');
      const e = url.searchParams.get('grant_type') === 'password' ? body.email : byId(String(body.refresh_token).slice(2))?.[0];
      return e && USERS[e] ? send(200, session(e)) : send(400, { code: 'invalid_credentials', message: 'Invalid login credentials' });
    }
    if (p === '/auth/v1/user' && req.method === 'PUT' && email && USERS[email]) userMeta[email] = { ...(userMeta[email] ?? {}), ...(JSON.parse(raw || '{}').data ?? {}) };
    if (p === '/auth/v1/user') return email && USERS[email] ? send(200, userOf(email)) : send(401, { code: 'bad_jwt', message: 'invalid' });
    if (p === '/auth/v1/logout') return send(204, '');
    if (p.startsWith('/auth/v1/admin/users/') && req.method === 'GET') { const u = byId(p.split('/').pop()); return u ? send(200, userOf(u[0])) : send(404, {}); }
    if (p.startsWith('/auth/v1/admin/users/') && req.method === 'DELETE') { log.deletedUsers.push(p.split('/').pop()); return send(200, {}); }
    if (p.startsWith('/storage/v1/object/sign/')) return send(200, `private-photo-of:${p}`, 'image/jpeg');
    if (p.startsWith('/storage/v1/')) return send(200, []);
    if (p.startsWith('/rest/v1/rpc/consume_ai_quota')) return send(200, true);
    if (p.startsWith('/rest/v1/')) {
      const table = p.split('/')[3];
      const me = email ? USERS[email].id : null;
      const entry = { method: req.method, table, email, user: me, search: url.search, body: raw ? JSON.parse(raw) : null, t: Date.now() };
      db.log.push(entry);
      if (req.method === 'GET') {
        const finish = () => {
          const rows = (db.tables[table] ?? []).filter((r) => [...url.searchParams].every(([k, v]) => !v.startsWith('eq.') || String(r[k]) === v.slice(3)));
          const wantsObject = (req.headers.accept ?? '').includes('vnd.pgrst.object');
          if (!wantsObject) return send(200, rows);
          return rows[0] ? send(200, rows[0]) : send(406, { code: 'PGRST116', details: 'The result contains 0 rows', message: 'JSON object requested, multiple (or no) rows returned' });
        };
        // A held read answers late, like a slow server.
        if (db.hold.some((h) => h.email === email && h.table === table)) return void db.held.push(finish);
        return finish();
      }
      if (req.method === 'POST' || req.method === 'PATCH') {
        const prefer = req.headers.prefer ?? '';
        const wantsObject = (req.headers.accept ?? '').includes('vnd.pgrst.object');
        // Stands in for the `set_updated_at_now` trigger (plan 005): the server stamps every write.
        const stamp = () => `srv-${++db.clock}`;
        const list = (db.tables[table] ??= []);
        const out = [];
        if (req.method === 'PATCH') {
          // Conditional update: only rows matching every eq. filter (user_id, updated_at ...) change.
          const hit = list.filter((r) => [...url.searchParams].every(([k, v]) => !v.startsWith('eq.') || String(r[k]) === v.slice(3)));
          for (const r of hit) { Object.assign(r, entry.body, { updated_at: stamp() }); out.push(r); }
        } else {
          const rows = Array.isArray(entry.body) ? entry.body : [entry.body];
          const merge = prefer.includes('resolution=merge-duplicates') || !['cycle_config', 'user_food_preferences'].includes(table);
          for (const row of rows) {
            const i = list.findIndex((r) => r.user_id === row.user_id && (row.recipe_id === undefined || r.recipe_id === row.recipe_id));
            if (i >= 0 && !merge) return send(409, { code: '23505', message: 'duplicate key value violates unique constraint', details: null, hint: null });
            if (i >= 0) { list[i] = { ...list[i], ...row, updated_at: stamp() }; out.push(list[i]); }
            else { const n = { id: `${table}-${list.length + 1}`, created_at: '2026-01-01T00:00:00Z', ...row, updated_at: stamp() }; list.push(n); out.push(n); }
          }
        }
        if (!prefer.includes('return=representation')) return send(req.method === 'PATCH' ? 204 : 201, '');
        return send(req.method === 'PATCH' ? 200 : 201, wantsObject ? out[0] : out);
      }
      return send(204, '');
    }
    send(404, {});
  });
}

export function startMock(certDir) {
  http.createServer(mock).listen(8444, '127.0.0.1');
  https.createServer({ key: fs.readFileSync(`${certDir}/key.pem`), cert: fs.readFileSync(`${certDir}/cert.pem`) }, mock).listen(8443, '127.0.0.1');
}

/** Proxy state the test flips: `phase` picks which worker script is served, `offline` kills connections, `hold` delays ?hold=1 responses. */
export const proxy = { phase: 'real', offline: false, release: null, held: 0 };
const LEGACY_SW = `
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
// Same behaviour as the old defaultCache rule for same-origin GET /api/*: NetworkFirst into the "apis" cache.
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    try { const r = await fetch(e.request); const c = await caches.open('apis'); await c.put(e.request, r.clone()); return r; }
    catch (err) { const hit = await caches.match(e.request); if (hit) return hit; throw err; }
  })());
});`;

export function startProxy(upstreamPort = 3000, port = 3100) {
  http.createServer((req, res) => {
    if (proxy.offline) return req.destroy();
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/serwist/sw.js' && proxy.phase === 'legacy') {
      res.writeHead(200, { 'content-type': 'application/javascript', 'service-worker-allowed': '/', 'cache-control': 'no-store' });
      return res.end(LEGACY_SW);
    }
    const up = http.request({ host: '127.0.0.1', port: upstreamPort, path: req.url, method: req.method, headers: req.headers }, async (r) => {
      if (url.searchParams.get('hold') === '1') {
        const chunks = [];
        for await (const c of r) chunks.push(c);
        proxy.held++;
        await new Promise((resolve) => (proxy.release = resolve));
        res.writeHead(r.statusCode, r.headers);
        return res.end(Buffer.concat(chunks));
      }
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    up.on('error', () => req.destroy());
    req.pipe(up);
  }).listen(port, '127.0.0.1');
}

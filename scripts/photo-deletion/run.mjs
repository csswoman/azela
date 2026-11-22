// Integration check for plan 004 against a LOCAL Supabase (`supabase start`). Never point it at a hosted project.
// Run: node --experimental-strip-types scripts/photo-deletion/run.mjs   (env: API_URL ANON_KEY SERVICE_ROLE_KEY)
import { createClient } from '@supabase/supabase-js';
import { deleteProgressPhoto } from '../../src/services/progressPhotosService.ts';
import { removeAvatars, removeFolder } from '../../src/lib/privacy/deleteAccountFiles.ts';

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = process.env;
if (!/127\.0\.0\.1|localhost/.test(API_URL ?? '')) throw new Error('refusing to run against a non-local URL');
const admin = createClient(API_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const B = 'progress-photos';
let fails = 0;
const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) fails++; };
const run = Date.now();

async function mkUser(tag) {
  const email = `${tag}-${run}@test.local`, password = 'Test-pass-123';
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const client = createClient(API_URL, ANON_KEY, { auth: { persistSession: false } });
  const s = await client.auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  return { id: data.user.id, client };
}
const jpg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
async function addPhoto(u, name) {
  const path = `${u.id}/face/${name}.jpg`;
  const up = await u.client.storage.from(B).upload(path, jpg, { contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  const ins = await u.client.from('progress_photos').insert({ user_id: u.id, date: '2026-01-01', area: 'face', path }).select('id').single();
  if (ins.error) throw ins.error;
  return { id: ins.data.id, path };
}
const objectExists = async (path) => !(await admin.storage.from(B).download(path)).error;
const rowExists = async (id) => !!(await admin.from('progress_photos').select('id').eq('id', id).maybeSingle()).data;
const countUserObjects = async (bucket, dir, search) => { let n = 0; for (let o = 0; ; o += 100) { const { data } = await admin.storage.from(bucket).list(dir, { limit: 100, offset: o, ...(search ? { search } : {}) }); n += data?.length ?? 0; if ((data?.length ?? 0) < 100) return n; } };

const A = await mkUser('a'), Bu = await mkUser('b');

// 1. B cannot delete A's photo.
let p = await addPhoto(A, 'one');
await deleteProgressPhoto(Bu.client, B, p.id);
check('B cannot delete A (row kept)', await rowExists(p.id));
check('B cannot delete A (object kept)', await objectExists(p.path));

// 2. A deletes own photo.
check('A deletes own photo', (await deleteProgressPhoto(A.client, B, p.id)).ok === true);
check('object and row gone', !(await objectExists(p.path)) && !(await rowExists(p.id)));

// 3. Storage failure keeps the row; retry completes.
p = await addPhoto(A, 'two');
const failStorage = new Proxy(A.client, { get: (t, k) => k === 'storage' ? { from: (b) => ({ ...t.storage.from(b), remove: async () => ({ data: null, error: { message: 'boom' } }), list: (...a) => t.storage.from(b).list(...a) }) } : t[k] });
const r3 = await deleteProgressPhoto(failStorage, B, p.id);
check('storage failure reported', r3.ok === false && r3.reason === 'storage');
check('row and object kept after storage failure', (await rowExists(p.id)) && (await objectExists(p.path)));
check('retry completes', (await deleteProgressPhoto(A.client, B, p.id)).ok === true && !(await rowExists(p.id)));

// 4. SQL failure after Storage keeps the row; retry (object already gone) completes.
p = await addPhoto(A, 'three');
let failOnce = true;
const failSql = new Proxy(A.client, { get: (t, k) => k === 'from' ? (tbl) => { const q = t.from(tbl); return failOnce ? { ...q, select: q.select.bind(q), delete: () => { failOnce = false; return { eq: () => ({ eq: () => ({ select: async () => ({ data: null, error: { message: 'boom' } }) }) }) }; } } : q; } : t[k] });
const r4 = await deleteProgressPhoto(failSql, B, p.id);
check('sql failure reported', r4.ok === false && r4.reason === 'db');
check('row kept, object gone', (await rowExists(p.id)) && !(await objectExists(p.path)));
check('retry with missing object completes', (await deleteProgressPhoto(A.client, B, p.id)).ok === true && !(await rowExists(p.id)));

// 5. Account files: >100 avatars, subfolder photos, lookalike avatars of others survive.
const C = await mkUser('c');
const png = new Uint8Array([0x89, 0x50]);
for (let i = 0; i < 205; i += 20) await Promise.all(Array.from({ length: Math.min(20, 205 - i) }, (_, j) => admin.storage.from('avatars').upload(`${C.id}-${i + j}.png`, png, { contentType: 'image/png' })));
await admin.storage.from('avatars').upload(`${Bu.id}-keep.png`, png, { contentType: 'image/png' });
await admin.storage.from('avatars').upload(`x${C.id}-keep.png`, png, { contentType: 'image/png' });
for (const a of ['face', 'body']) for (let i = 0; i < 3; i++) await admin.storage.from(B).upload(`${C.id}/${a}/${i}.jpg`, jpg, { contentType: 'image/jpeg' });
const before = { avatars: await countUserObjects('avatars', '', C.id), photos: (await countUserObjects(B, `${C.id}/face`)) + (await countUserObjects(B, `${C.id}/body`)) };
console.log('before', before);
await removeFolder(admin, B, C.id);
await removeAvatars(admin, C.id);
const after = { avatars: await countUserObjects('avatars', '', `${C.id}-`), photos: (await countUserObjects(B, `${C.id}/face`)) + (await countUserObjects(B, `${C.id}/body`)) };
console.log('after', after);
check('205 avatars and 6 photos present before', before.avatars >= 205 && before.photos === 6);
check('zero user objects after', after.avatars === 0 && after.photos === 0);
check('other users avatars preserved', (await countUserObjects('avatars', '', Bu.id)) === 1 && (await countUserObjects('avatars', '', `x${C.id}`)) === 1);

// cleanup
for (const u of [A, Bu, C]) await admin.auth.admin.deleteUser(u.id);
process.exit(fails ? 1 : 0);

// Preloaded into `next start` (NODE_OPTIONS=--require): sends server-side calls for fake.supabase.co to the local mock.
const real = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith('https://fake.supabase.co')) {
    const rewritten = url.replace('https://fake.supabase.co', 'http://127.0.0.1:8444');
    return real(typeof input === 'object' && 'url' in input ? new Request(rewritten, input) : rewritten, init);
  }
  return real(input, init);
};

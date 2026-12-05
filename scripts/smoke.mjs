/**
 * Smoke test for a running deployment (local, deploy preview or production). Needs no secrets.
 *   node scripts/smoke.mjs https://<site>
 * Exits non-zero if any check fails. Used by the CI deploy job and by the owner after a deploy.
 */
const base = (process.argv[2] ?? 'http://localhost:3100').replace(/\/+$/, '');
const results = [];
const check = async (name, fn) => {
  try {
    const note = await fn();
    results.push({ ok: true, name, note: note ?? '' });
  } catch (e) {
    results.push({ ok: false, name, note: e instanceof Error ? e.message : String(e) });
  }
};
const get = (p, o = {}) => fetch(base + p, { redirect: 'manual', ...o });
const must = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

await check('health endpoint', async () => {
  const r = await get('/api/v1/health');
  const j = await r.json().catch(() => ({}));
  must(r.status === 200, `status ${r.status}`);
  return `database ${j.database ?? j.db ?? 'unknown'}`;
});
await check('home page renders published content', async () => {
  const r = await get('/');
  const html = await r.text();
  must(r.status === 200, `status ${r.status}`);
  must(html.includes('id="projects"'), 'no projects section');
  must(html.includes('application/ld+json'), 'no Person JSON-LD');
});
await check('security headers', async () => {
  const h = (await get('/')).headers;
  for (const k of [
    'content-security-policy',
    'x-content-type-options',
    'x-frame-options',
    'referrer-policy',
    'strict-transport-security',
  ])
    must(h.get(k), `missing ${k}`);
  must(h.get('content-security-policy').includes("object-src 'none'"), 'weak CSP');
});
await check('sitemap.xml lists detail pages', async () => {
  const t = await (await get('/sitemap.xml')).text();
  const n = (t.match(/<loc>/g) ?? []).length;
  must(n > 1, `only ${n} URLs`);
  return `${n} URLs`;
});
await check('robots.txt blocks /cms and /api', async () => {
  const t = await (await get('/robots.txt')).text();
  must(t.includes('Disallow: /cms') && t.includes('Disallow: /api/'), 'missing rules');
  must(t.includes('Sitemap: '), 'no sitemap line');
});
await check('llms.txt', async () => must((await get('/llms.txt')).status === 200, 'not served'));
await check('a detail page from the sitemap opens', async () => {
  const t = await (await get('/sitemap.xml')).text();
  const loc = /<loc>[^<]*?(\/(?:projects|events|creative|achievements|blog)\/[^<]+)<\/loc>/.exec(t)?.[1];
  must(loc, 'no detail URL');
  must((await get(loc)).status === 200, `${loc} not 200`);
  return loc;
});
await check('unknown pages are 404', async () =>
  must((await get('/projects/does-not-exist-xyz')).status === 404, 'not 404'),
);
await check('CMS is served and not indexable', async () => {
  const r = await get('/cms');
  must(r.status === 200, `status ${r.status}`);
  must((r.headers.get('x-robots-tag') ?? '').includes('noindex'), 'no noindex header');
});
await check('admin API refuses anonymous calls', async () =>
  must((await get('/api/v1/admin/content/draft')).status === 401, 'not 401'),
);
await check('contact refuses cross-site posts', async () => {
  const r = await get('/api/v1/contact', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
    body: JSON.stringify({
      name: 'x',
      email: 'x@example.com',
      reason: 'Collaboration',
      message: 'cross-site test',
    }),
  });
  must(r.status === 403, `status ${r.status}`);
});
await check('media path traversal is refused', async () =>
  must((await get('/media/..%2f..%2fetc%2fpasswd')).status === 404, 'not 404'),
);

for (const r of results) console.info(`${r.ok ? '✅' : '❌'} ${r.name}${r.note ? ` · ${r.note}` : ''}`);
const failed = results.filter((r) => !r.ok).length;
console.info(
  failed ? `\n${failed} check(s) failed on ${base}` : `\nAll ${results.length} checks passed on ${base}`,
);
process.exit(failed ? 1 : 0);

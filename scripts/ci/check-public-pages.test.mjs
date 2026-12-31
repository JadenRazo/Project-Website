import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { builtPages, checkPublicPages } from './check-public-pages.mjs';

const PAGES = { 'index.html': 'new home', 'about/index.html': 'new about', '404.html': 'new missing', 'blog/post/index.html': 'new post' };

/** A build in a folder and a public site in front of it. `answer(address, nth)` may override one answer. */
async function setUp(t, answer = () => undefined) {
  const dist = await mkdtemp(join(tmpdir(), 'public-pages-'));
  for (const [file, text] of Object.entries(PAGES)) {
    await mkdir(dirname(join(dist, file)), { recursive: true });
    await writeFile(join(dist, file), text);
  }
  await writeFile(join(dist, 'photo.webp'), 'not a page');
  const built = new Map([...await builtPages(dist)].map(([address, file]) => [address, PAGES[file.slice(dist.length + 1)]]));
  const asked = new Map(); const requests = [];
  let open = 0, most = 0;
  const server = createServer(async (request, response) => {
    open += 1; most = Math.max(most, open);
    requests.push({ url: request.url, headers: request.headers });
    asked.set(request.url, (asked.get(request.url) ?? 0) + 1);
    await new Promise((done) => setTimeout(done, 5));
    open -= 1;
    const special = answer(request.url, asked.get(request.url)) ?? {};
    if (special.hang) return;
    response.writeHead(special.status ?? (built.has(request.url) ? 200 : 404), { 'content-encoding': 'gzip', ...special.headers });
    response.end(gzipSync(special.body ?? built.get(request.url) ?? 'missing'));
  });
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  t.after(async () => { server.closeAllConnections(); server.close(); await rm(dist, { recursive: true, force: true }); });
  const site = `http://127.0.0.1:${server.address().port}`;
  const lines = [];
  return { dist, site, asked, requests, lines, most: () => most, check: (options) => checkPublicPages({ dist, site, pauseMs: 20, limitMs: 5_000, log: (line) => lines.push(line), ...options }) };
}

test('every built page is asked once under its public address when all is well', async (t) => {
  const { check, asked, requests } = await setUp(t);
  const result = await check();
  assert.equal(result.open.size, 0);
  assert.deepEqual([...asked].sort(), [['/', 1], ['/404.html', 1], ['/about/', 1], ['/blog/post/', 1]]);
  for (const { url, headers } of requests) {
    assert.doesNotMatch(url, /\?/, 'no address that goes around the cache');
    assert.ok(!headers['cache-control'] && !headers.pragma, 'no header that goes around the cache');
  }
});

test('old content first and new content later passes, and only the late pages are asked again', async (t) => {
  const { check, asked } = await setUp(t, (address, nth) => (address === '/about/' && nth < 4 ? { body: 'old about' } : undefined));
  const result = await check();
  assert.equal(result.open.size, 0);
  assert.equal(result.rounds, 4);
  assert.deepEqual([...asked].sort(), [['/', 1], ['/404.html', 1], ['/about/', 4], ['/blog/post/', 1]]);
});

test('a page that hangs is given up after a while and asked again', async (t) => {
  const { check, asked } = await setUp(t, (address, nth) => (address === '/' && nth === 1 ? { hang: true } : undefined));
  const { open } = await check({ answerMs: 1_000 });
  assert.equal(open.size, 0);
  assert.equal(asked.get('/'), 2);
});

test('a page that never changes fails by name when the time is up', async (t) => {
  const { check } = await setUp(t, (address) => (address === '/blog/post/' ? { body: 'old post' } : undefined));
  const started = performance.now();
  const { open, rounds } = await check({ limitMs: 300 });
  assert.deepEqual([...open], [['/blog/post/', 'still serves other content than this build']]);
  assert.ok(rounds > 3, 'it kept asking');
  assert.ok(performance.now() - started < 2_000, 'it stopped');
});

test('a wrong status fails even with the right content, and so does a page that leads elsewhere', async (t) => {
  const { check } = await setUp(t, (address) => ({ '/': { status: 503 }, '/about/': { status: 301, headers: { location: '/' } } })[address]);
  const { open } = await check({ limitMs: 100 });
  assert.deepEqual([...open], [['/', 'answered with status 503'], ['/about/', 'answered with status 301']]);
});

test('a site that does not answer fails', async (t) => {
  const { dist } = await setUp(t);
  const { open } = await checkPublicPages({ dist, site: 'http://127.0.0.1:1', pages: ['/'], limitMs: 50, pauseMs: 20, log() {} });
  assert.match(open.get('/'), /^did not answer/);
});

test('only a few pages are asked at a time', async (t) => {
  const { check, most } = await setUp(t);
  await check({ atOnce: 2 });
  assert.equal(most(), 2);
});

test('a chosen page that was not built is a mistake, not a pass', async (t) => {
  const { check } = await setUp(t);
  await assert.rejects(check({ pages: ['/abuot/'] }), /no page for \/abuot\//);
});

test('the command ends with 0 only when the public pages match', async (t) => {
  const { dist, site } = await setUp(t, (address) => (address === '/404.html' ? { body: 'old missing' } : undefined));
  const run = (...options) => new Promise((done) => {
    const child = spawn(process.execPath, [fileURLToPath(new URL('check-public-pages.mjs', import.meta.url)), '--dist', dist, ...options]);
    let output = ''; child.stdout.on('data', (part) => { output += part; }); child.stderr.on('data', (part) => { output += part; });
    child.on('close', (code) => done({ code, output }));
  });
  assert.equal((await run('--site', site, '--pages', '/,/about/')).code, 0);
  const late = await run('--site', site, '--seconds', '0.2');
  assert.equal(late.code, 1);
  assert.match(late.output, /1 public pages at .* are not the ones that were built:\n  \/404\.html still serves/);
  assert.equal((await run()).code, 2);
});

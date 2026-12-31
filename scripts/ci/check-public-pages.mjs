#!/usr/bin/env node
// Proves that visitors get the pages that were just built. It asks the public address the way a
// browser does, without cache tricks, and compares the bytes with the build. Pages that still
// answer with something else are asked again until they match or the time is up.
//   node scripts/check-public-pages.mjs --site https://example.com --dist dist [--pages /,/about/] [--seconds 120]
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** Every built HTML file under the address a visitor uses for it. */
export async function builtPages(dist) {
  const files = (await readdir(dist, { recursive: true })).filter((file) => file.endsWith('.html')).sort();
  return new Map(files.map((file) => [`/${file.split(sep).join('/')}`.replace(/\/index\.html$/, '/'), join(dist, file)]));
}

export async function checkPublicPages({ dist, site, pages, limitMs = 120_000, pauseMs = 3_000, answerMs = 20_000, atOnce = 6, log = console.log }) {
  const built = await builtPages(dist);
  const addresses = pages ?? [...built.keys()];
  if (!addresses.length) throw new Error(`no HTML pages in ${dist}`);
  const wanted = new Map();
  for (const address of addresses) {
    if (!built.has(address)) throw new Error(`the build has no page for ${address}`);
    wanted.set(address, sha256(await readFile(built.get(address))));
  }

  const started = performance.now();
  const left = () => limitMs - (performance.now() - started);
  async function problem(address) {
    try {
      const response = await fetch(new URL(encodeURI(address), site), {
        redirect: 'manual', // a page that leads elsewhere is not the page
        signal: AbortSignal.timeout(Math.ceil(Math.max(1_000, Math.min(answerMs, left())))),
      });
      const body = Buffer.from(await response.arrayBuffer());
      if (response.status !== 200) return `answered with status ${response.status}`;
      return sha256(body) === wanted.get(address) ? null : 'still serves other content than this build';
    } catch (error) {
      return `did not answer (${error.cause?.code ?? error.name})`;
    }
  }

  let open = new Map(addresses.map((address) => [address, 'was not asked']));
  for (let round = 1; ; round += 1) {
    const queue = [...open.keys()];
    const next = new Map();
    await Promise.all(Array.from({ length: Math.min(atOnce, queue.length) }, async () => {
      while (queue.length) {
        const address = queue.shift();
        const found = await problem(address);
        if (found) next.set(address, found);
      }
    }));
    open = new Map([...next].sort(([a], [b]) => (a < b ? -1 : 1)));
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    log(`Round ${round}, ${seconds} s: ${addresses.length - open.size} of ${addresses.length} public pages match the build.`);
    if (!open.size || left() <= pauseMs) return { pages: addresses.length, seconds: Number(seconds), rounds: round, open };
    await wait(pauseMs);
  }
}

async function main() {
  const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
  const site = option('--site');
  if (!site) throw new Error('--site needs the public address, such as https://example.com');
  const seconds = Number(option('--seconds') ?? 120);
  if (!(seconds > 0)) throw new Error('--seconds needs a number');
  const { open } = await checkPublicPages({ dist: resolve(option('--dist') ?? 'dist'), site, pages: option('--pages')?.split(','), limitMs: seconds * 1000 });
  if (!open.size) return;
  console.error(`${open.size} public pages at ${site} are not the ones that were built:`);
  for (const [address, reason] of open) console.error(`  ${address} ${reason}`);
  process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((error) => {
  console.error(`The public pages could not be checked: ${error.stack ?? error.message}`);
  process.exitCode = 2;
});

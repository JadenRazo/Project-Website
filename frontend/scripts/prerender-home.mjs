// Writes the finished home page, its styles and the names of its files into build/index.html.
// The page is then complete before any JavaScript runs. Part of `npm run build`.
import { readFileSync, writeFileSync } from 'node:fs';

const file = (path) => new URL(`../${path}`, import.meta.url);
const manifest = JSON.parse(readFileSync(file('build/.vite/manifest.json'), 'utf8'));
const { render } = await import(file('node_modules/.cache/home-prerender/prerender.js'));

// A file that is only shared by others is listed under its short name.
const entry = (name) => {
  const short = name.replace(/^.*\/|\.tsx$/g, '');
  const found = manifest[name] ?? Object.values(manifest).find((one) => one.name === short && one.isDynamicEntry);
  if (!found) throw new Error(`${name} is not in the build`);
  return found;
};
/** A script with everything it needs before it can start. */
const needs = (name, seen = new Set()) => {
  const { file: script, css = [], imports = [] } = entry(name);
  if (seen.has(script)) return seen;
  seen.add(script);
  css.forEach((sheet) => seen.add(sheet));
  imports.forEach((other) => needs(other, seen));
  return seen;
};

const styles = entry('src/home/home.css');
const css = readFileSync(file(`build/${styles.css?.[0] ?? styles.file}`), 'utf8').trim();
const main = needs('index.html');
const home = [...needs('src/home/start.tsx')].filter((one) => !main.has(one));
const inner = [...needs('src/startApp.tsx')].filter((one) => !main.has(one));
const font = css.match(/\/assets\/archivo-[\w-]+\.woff2/)?.[0];
const page = render();

// The two kinds of pages must not reach into each other.
if (!font) throw new Error('The home page has lost its typeface');
if (home.some((one) => one.endsWith('.css'))) throw new Error(`Styles of other pages reach the home page: ${home}`);
if (home.some((one) => /\/(three|animations)-/.test(one))) throw new Error(`The home page loads too much: ${home}`);
if (css.includes('</style') || !page.includes('id="top"')) throw new Error('The home page did not render');

let html = readFileSync(file('build/index.html'), 'utf8');
const put = (mark, value) => {
  if (html.split(mark).length !== 2) throw new Error(`${mark} must stand in index.html once`);
  html = html.replace(mark, () => value);
};
const files = { home: [font, ...home.map((one) => `/${one}`)], inner: inner.map((one) => `/${one}`) };
put('/*home:files*/ { home: [], inner: [] }', JSON.stringify(files));
put(
  '<!--home:style-->',
  `<style id="home-style">${css}</style>\n    <script>\n      if (document.documentElement.className === 'page-inner') document.getElementById('home-style').remove();\n    </script>`,
);
put('<!--home:page-->', page);
writeFileSync(file('build/index.html'), html);
console.log(`home page: ${(html.length / 1024).toFixed(0)} KB of HTML, ${home.length} scripts`);

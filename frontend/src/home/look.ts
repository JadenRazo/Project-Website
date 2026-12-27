import { local } from '../utils/safeStorage';

/** The other pages read the same choice, so day stays day and night stays night on the whole site. */
export function switchLook() {
  const root = document.documentElement;
  const chosen = root.dataset.look;
  const dark = chosen ? chosen === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.look = dark ? 'light' : 'dark';
  local.setItem('theme', root.dataset.look);
  tellBrowser();
}

/** Paints the browser's own bar in the colour of the first screen. */
export function tellBrowser() {
  const colour = getComputedStyle(document.documentElement).getPropertyValue('--sun').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colour);
}

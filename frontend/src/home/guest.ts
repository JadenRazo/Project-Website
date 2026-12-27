/** The home page inside a card on raizhost.com, where visitors can use it.
 * raizhost.com shows a picture until the page says that it is awake. The frame is
 * small, so a link to another page or site opens in a tab of its own. */
export function beGuest() {
  if (window.parent === window) return;
  document.addEventListener(
    'click',
    (event) => {
      const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[href]');
      if (!link || link.getAttribute('href')!.startsWith('#')) return;
      link.target = '_blank';
      link.rel = 'noopener';
    },
    true,
  );
  // Two pictures later the machines have been drawn. The word is not a secret, and the
  // frame-ancestors header decides which sites can show this page at all.
  requestAnimationFrame(() => requestAnimationFrame(() => window.parent.postMessage('home:awake', '*')));
}

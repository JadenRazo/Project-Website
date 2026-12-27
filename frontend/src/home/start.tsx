import { createRoot, hydrateRoot } from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import { editorPreviewPath } from '../lib/preview-path';
import { beGuest } from './guest';
import Home from './Home';

/** The published page already holds the finished home page, so React only takes it over.
 * The development server has no finished page, and builds it here. */
export function startHome(root: HTMLElement) {
  const page = (
    <HelmetProvider>
      <Home />
    </HelmetProvider>
  );
  if (root.firstElementChild) hydrateRoot(root, page);
  else createRoot(root).render(page);

  if (editorPreviewPath() === null) beGuest();
  // A visitor of raizhost.com is not a visitor here.
  if (import.meta.env.DEV || window.parent !== window) return;
  // Counting the visit can wait until the page has settled.
  const count = () => void import('../utils/visitorTracking').then(({ trackPageView }) => trackPageView('/'));
  if ('requestIdleCallback' in window) requestIdleCallback(count, { timeout: 4000 });
  else setTimeout(count, 1500);
}

import { editorPreviewPath } from './lib/preview-path';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Root element not found. Failed to mount React application.');
}

/* The home page is a document of its own, with its own styles. All other pages are one application.
   Going from one to the other loads the page anew, so neither has to carry the other. */
if ((editorPreviewPath() ?? location.pathname) === '/') {
  // The published page holds these styles already. The development server has no finished page.
  if (!document.getElementById('home-style')) await import('./home/home.css');
  const { startHome } = await import('./home/start');
  startHome(root);
} else {
  const { startApp } = await import('./startApp');
  startApp(root);
}

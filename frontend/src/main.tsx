const root = document.getElementById('root');

if (!root) {
  throw new Error('Root element not found. Failed to mount React application.');
}

/* The home page is a document of its own, with its own styles. All other pages are one application.
   Going from one to the other loads the page anew, so neither has to carry the other. The script in index.html has decided
   which of the two this is. */
if (document.documentElement.classList.contains('page-home')) {
  // The published page holds these styles already. The development server has no finished page.
  if (!document.getElementById('home-style')) await import('./home/home.css');
  const { startHome } = await import('./home/start');
  startHome(root);
} else {
  try {
    const { startApp } = await import('./startApp');
    startApp(root);
  } catch (error) {
    window.pageFailed?.();
    throw error;
  }
}

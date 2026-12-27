import { renderToString } from 'react-dom/server';
import { HelmetProvider } from 'react-helmet-async';
import Home from './Home';

/** Runs during the build. scripts/prerender-home.mjs puts the result into index.html. */
export const render = () =>
  renderToString(
    <HelmetProvider context={{}}>
      <Home />
    </HelmetProvider>,
  );

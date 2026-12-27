import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ZIndexProvider } from './hooks/useZIndex';
import { StyleSheetManager } from 'styled-components';
import './index.css';
import '../../raizhost/editor/website.css';

const shouldForwardProp = (prop: string): boolean => {
  const filteredProps = [
    'isActive',
    'isReducedMotion',
    'isPowerfulDevice',
    'inView',
    'isVisible',
    'isMobile',
    'isTablet',
    'isDesktop',
  ];

  return !filteredProps.includes(prop);
};

/** Every page except the home page. */
export function startApp(root: HTMLElement) {
  createRoot(root).render(
    <React.StrictMode>
      <ZIndexProvider>
        <StyleSheetManager shouldForwardProp={shouldForwardProp}>
          <App />
        </StyleSheetManager>
      </ZIndexProvider>
    </React.StrictMode>,
  );
}

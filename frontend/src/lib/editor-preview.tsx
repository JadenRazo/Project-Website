import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { editorPreviewPath } from './preview-path';

export function SiteRouter({ children }: { children: ReactNode }) {
  const path = editorPreviewPath();
  return path === null
    ? <BrowserRouter>{children}</BrowserRouter>
    : <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>;
}

/** `/projects/` is the same page as `/projects`. */
export const withoutSlash = (path: string) => path.replace(/(?!^)\/+$/, '');

/** The app supplies only a relative site path. It never changes browser origin
 * or gives this website access to the authenticated parent document. */
export function editorPreviewPath(): string | null {
  if (typeof window === 'undefined' || window.parent === window) return null;
  const path = document.querySelector('meta[name="raizhost-preview-path"]')?.getAttribute('content');
  return path && path.startsWith('/') && !path.startsWith('//') && !/[\\\r\n]/.test(path) ? path : null;
}

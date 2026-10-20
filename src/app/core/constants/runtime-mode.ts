export function isDesktopRuntime(): boolean {
  if (typeof window === 'undefined') return false;

  return window.location.pathname === '/desktop' || window.location.pathname.startsWith('/desktop/');
}

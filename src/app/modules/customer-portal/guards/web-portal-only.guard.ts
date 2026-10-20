import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { isDesktopRuntime } from '../../../core/constants/runtime-mode';

export const webPortalOnlyGuard: CanMatchFn = () => {
  if (!isDesktopRuntime()) return true;

  return inject(Router).parseUrl('/login');
};

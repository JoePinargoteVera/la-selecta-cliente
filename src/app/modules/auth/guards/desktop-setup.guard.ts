import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { isDesktopRuntime } from '../../../core/constants/runtime-mode';
import { Auth } from '../service/auth';

export const desktopSetupGuard: CanActivateFn = (route) => {
  if (!isDesktopRuntime()) return true;

  const auth = inject(Auth);
  const router = inject(Router);
  const isRegistrationRoute = route.routeConfig?.path === 'register';

  return auth.desktopSetupStatus().pipe(
    map(({ setup_required }) => {
      if (isRegistrationRoute && !setup_required) return router.parseUrl('/login');
      if (!isRegistrationRoute && setup_required) return router.parseUrl('/register');
      return true;
    }),
    catchError(() => of(true)),
  );
};

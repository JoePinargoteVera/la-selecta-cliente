import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { CustomerPortalService } from '../services/customer-portal';
import { Auth } from '../../auth/service/auth';
import { catchError, map, of } from 'rxjs';
import { isDesktopRuntime } from '../../../core/constants/runtime-mode';

export const customerPortalAuthGuard: CanActivateFn = () => {
  const session = inject(CustomerPortalService);
  const router = inject(Router);
  if (session.session.isAuthenticated() && session.session.currentCustomer()) return true;
  return session.me().pipe(map(() => true), catchError(() => of(router.parseUrl('/portal'))));
};

export const customerPortalGuestGuard: CanActivateFn = () => {
  if (isDesktopRuntime()) return inject(Router).parseUrl('/login');

  const portal = inject(CustomerPortalService);
  const auth = inject(Auth);
  const router = inject(Router);

  if (auth.isAuthenticated() && auth.currentUser()) return router.parseUrl('/dashboard');
  if (portal.session.isAuthenticated() && portal.session.currentCustomer()) {
    return router.parseUrl('/portal/dashboard');
  }

  return portal.me().pipe(
    map(() => router.parseUrl('/portal/dashboard')),
    catchError(() => auth.me().pipe(
      map(() => router.parseUrl('/dashboard')),
      catchError(() => of(true)),
    )),
  );
};

import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { Auth } from '../service/auth';
import { CustomerPortalService } from '../../customer-portal/services/customer-portal';
import { isDesktopRuntime } from '../../../core/constants/runtime-mode';

export const guestGuard: CanActivateFn = () => {
  const auth = inject(Auth);
  const router = inject(Router);
  const portal = inject(CustomerPortalService);
  const dashboardUrl = router.createUrlTree(['/dashboard']);
  const portalDashboardUrl = router.createUrlTree(['/portal/dashboard']);

  if (auth.isAuthenticated() && auth.currentUser()) {
    return dashboardUrl;
  }
  if (isDesktopRuntime()) {
    return auth.me().pipe(
      map((): UrlTree => dashboardUrl),
      catchError(() => of(true)),
    );
  }
  if (portal.session.isAuthenticated() && portal.session.currentCustomer()) {
    return portalDashboardUrl;
  }

  return auth.me().pipe(
    map((): UrlTree => dashboardUrl),
    catchError(() => {
      return portal.me().pipe(
        map((): UrlTree => portalDashboardUrl),
        catchError(() => of(true)),
      );
    }),
  );
};

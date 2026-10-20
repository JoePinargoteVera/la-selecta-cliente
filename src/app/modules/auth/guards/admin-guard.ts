import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { Auth } from '../service/auth';

export const adminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);

  if (auth.isAuthenticated() && auth.isAdmin()) {
    return true;
  }

  if (auth.isAuthenticated() && auth.currentUser()) {
    return router.createUrlTree(['/forbidden'], { queryParams: { from: state.url } });
  }

  return auth.me().pipe(
    map(() => (auth.isAdmin() ? true : router.createUrlTree(['/forbidden'], { queryParams: { from: state.url } }))),
    catchError(() => of(router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }))),
  );
};

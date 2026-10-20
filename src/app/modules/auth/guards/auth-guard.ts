import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { Auth } from '../service/auth';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);
  const loginUrl = createLoginUrlTree(router, state.url);

  if (auth.isAuthenticated() && auth.currentUser()) {
    return true;
  }

  return auth.me().pipe(map(() => true), catchError(() => of(loginUrl)));
};

function createLoginUrlTree(router: Router, returnUrl: string): UrlTree {
  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl },
  });
}

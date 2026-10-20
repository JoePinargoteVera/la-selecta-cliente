import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { Auth } from '../service/auth';

type PermissionMode = 'all' | 'any';

interface PermissionRouteData {
  permission?: string;
  permissions?: readonly string[];
  permissionMode?: PermissionMode;
}

export const permissionGuard: CanActivateFn = (route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);
  const data = route.data as PermissionRouteData;

  const requiredPermissions = normalizePermissions(data);
  if (requiredPermissions.length === 0) {
    return true;
  }

  if (auth.isAuthenticated() && auth.currentUser()) {
    return canAccess(auth, requiredPermissions, data.permissionMode) || deniedUrl(router, state.url);
  }

  return auth.me().pipe(
    map(() => canAccess(auth, requiredPermissions, data.permissionMode) || deniedUrl(router, state.url)),
    catchError(() => of(router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }))),
  );
};

function normalizePermissions(data: PermissionRouteData): readonly string[] {
  if (Array.isArray(data.permissions)) {
    return data.permissions;
  }

  return data.permission ? [data.permission] : [];
}

function deniedUrl(router: Router, requestedUrl: string) {
  return router.createUrlTree(['/forbidden'], { queryParams: { from: requestedUrl } });
}

function canAccess(
  auth: Auth,
  permissions: readonly string[],
  mode: PermissionMode = 'any',
): boolean {
  return mode === 'all' ? auth.hasAllPermissions(permissions) : auth.hasAnyPermission(permissions);
}

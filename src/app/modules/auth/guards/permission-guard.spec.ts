import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { Auth } from '../service/auth';
import { permissionGuard } from './permission-guard';

describe('permissionGuard', () => {
  const authMock: Partial<Auth> = {
    isAuthenticated: signal(true),
    currentUser: signal({ id: 'user-1', name: 'Facturador', email: 'billing@example.test' }),
    hasAnyPermission: vi.fn(() => false),
    hasAllPermissions: vi.fn(() => false),
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Auth, useValue: authMock }],
    });
  });

  it('redirects an authenticated user to the explicit denied screen', () => {
    const route = { data: { permission: 'reports.view' } } as unknown as ActivatedRouteSnapshot;
    const state = { url: '/reports' } as RouterStateSnapshot;

    const result = TestBed.runInInjectionContext(() => permissionGuard(route, state)) as UrlTree;
    const router = TestBed.inject(Router);

    expect(router.serializeUrl(result)).toBe('/forbidden?from=%2Freports');
  });

  it('allows a route when the required permission is present', () => {
    vi.mocked(authMock.hasAnyPermission!).mockReturnValueOnce(true);
    const route = { data: { permission: 'products.create' } } as unknown as ActivatedRouteSnapshot;
    const state = { url: '/products/new' } as RouterStateSnapshot;

    const result = TestBed.runInInjectionContext(() => permissionGuard(route, state));

    expect(result).toBe(true);
  });
});

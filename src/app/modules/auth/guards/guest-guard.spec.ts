import { TestBed } from '@angular/core/testing';
import { CanActivateFn } from '@angular/router';
import { provideRouter, Router } from '@angular/router';
import { CustomerPortalSessionStore } from '../../customer-portal/services/customer-portal-session.store';
import { provideHttpClient } from '@angular/common/http';

import { guestGuard } from './guest-guard';

describe('guestGuard', () => {
  const executeGuard: CanActivateFn = (...guardParameters) =>
    TestBed.runInInjectionContext(() => guestGuard(...guardParameters));

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
  });

  it('should be created', () => {
    expect(executeGuard).toBeTruthy();
  });

  it('redirects an authenticated portal customer away from the administrator login', () => {
    TestBed.inject(CustomerPortalSessionStore).apply({
      customer: {
        id: 'customer-id',
        identification: '1712345678',
        email: 'client@example.test',
        email_verified_at: new Date().toISOString(),
      },
    });

    const result = executeGuard({} as never, {} as never);
    expect((result as ReturnType<Router['parseUrl']>).toString()).toBe('/portal/dashboard');
  });
});

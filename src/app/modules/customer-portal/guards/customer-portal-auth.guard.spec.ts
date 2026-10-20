import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { customerPortalAuthGuard, customerPortalGuestGuard } from './customer-portal-auth.guard';
import { CustomerPortalSessionStore } from '../services/customer-portal-session.store';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Observable, firstValueFrom } from 'rxjs';
import { APP_API, PORTAL_ENDPOINTS } from '../../../core/constants/app.constants';
import { Auth } from '../../auth/service/auth';

describe('customer portal guards', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('redirects unauthenticated customers away from protected routes', async () => {
    const result = TestBed.runInInjectionContext(() =>
      customerPortalAuthGuard({} as never, {} as never),
    );
    const completion = firstValueFrom(result as Observable<boolean | ReturnType<Router['parseUrl']>>);
    http.expectOne(`${APP_API.BASE_URL}${PORTAL_ENDPOINTS.ME}`).flush(
      { message: 'No autorizado' },
      { status: 401, statusText: 'Unauthorized' },
    );

    const value = await completion;
    expect(TestBed.inject(Router).serializeUrl(value as ReturnType<Router['parseUrl']>)).toBe('/portal');
  });

  it('allows the protected area and keeps authenticated customers out of login', () => {
    const session = TestBed.inject(CustomerPortalSessionStore);
    session.apply({
      customer: {
        id: 'customer-id',
        identification: '1712345678',
        email: 'client@example.test',
        email_verified_at: new Date().toISOString(),
      },
    });

    const protectedResult = TestBed.runInInjectionContext(() =>
      customerPortalAuthGuard({} as never, {} as never),
    );
    const guestResult = TestBed.runInInjectionContext(() =>
      customerPortalGuestGuard({} as never, {} as never),
    );

    expect(protectedResult).toBe(true);
    expect((guestResult as ReturnType<Router['parseUrl']>).toString()).toBe('/portal/dashboard');
  });

  it('redirects an authenticated administrator away from the portal login', () => {
    TestBed.inject(Auth).setCurrentUser({
      id: 'admin',
      name: 'Admin',
      email: 'admin@example.test',
    });

    const result = TestBed.runInInjectionContext(() =>
      customerPortalGuestGuard({} as never, {} as never),
    );

    expect((result as ReturnType<Router['parseUrl']>).toString()).toBe('/dashboard');
  });
});

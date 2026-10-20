import {
  HTTP_INTERCEPTORS,
  HttpClient,
  provideHttpClient,
  withInterceptorsFromDi,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { APP_API, PORTAL_ENDPOINTS } from '../../../core/constants/app.constants';
import { CustomerPortalSessionStore } from '../services/customer-portal-session.store';
import { CustomerPortalAuthInterceptor } from './customer-portal-auth.interceptor';

describe('CustomerPortalAuthInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: HTTP_INTERCEPTORS, useClass: CustomerPortalAuthInterceptor, multi: true },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    TestBed.inject(CustomerPortalSessionStore).apply({
      customer: {
        id: 'account',
        identification: '1712345678',
        email: 'client@example.test',
        email_verified_at: new Date().toISOString(),
      },
    });
  });

  afterEach(() => controller.verify());

  it('does not expose a bearer token on private portal endpoints', () => {
    http.get(`${APP_API.BASE_URL}${PORTAL_ENDPOINTS.DASHBOARD}`).subscribe();
    const request = controller.expectOne(`${APP_API.BASE_URL}${PORTAL_ENDPOINTS.DASHBOARD}`);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ data: {} });
  });

  it('does not add an authorization header to login', () => {
    http.post(`${APP_API.BASE_URL}${PORTAL_ENDPOINTS.LOGIN}`, {}).subscribe();
    const request = controller.expectOne(`${APP_API.BASE_URL}${PORTAL_ENDPOINTS.LOGIN}`);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });
});

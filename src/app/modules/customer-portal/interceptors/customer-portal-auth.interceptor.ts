import {
  HttpBackend,
  HttpClient,
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
} from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { APP_API, PORTAL_ENDPOINTS } from '../../../core/constants/app.constants';
import { PortalAccessResponse } from '../models/customer-portal.models';
import { CustomerPortalSessionStore } from '../services/customer-portal-session.store';

@Injectable()
export class CustomerPortalAuthInterceptor implements HttpInterceptor {
  private readonly session = inject(CustomerPortalSessionStore);
  private readonly rawHttp = new HttpClient(inject(HttpBackend));
  private readonly router = inject(Router);
  private refreshing = false;
  private refreshed = new BehaviorSubject<boolean | null>(null);

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (!this.isProtectedPortalRequest(request.url)) return next.handle(request);
    return next.handle(request).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 401 || this.isRefreshRequest(request.url))
          return throwError(() => error);
        if (!this.refreshing) {
          this.refreshing = true;
          this.refreshed.next(null);
          return this.rawHttp
            .post<PortalAccessResponse>(
              `${APP_API.BASE_URL}${PORTAL_ENDPOINTS.REFRESH}`,
              {},
              {
                withCredentials: true,
                headers: { 'X-Auth-Transport': 'cookie' },
              },
            )
            .pipe(
              switchMap((response) => {
                this.refreshing = false;
                this.session.apply(response);
                this.refreshed.next(true);
                return next.handle(request);
              }),
              catchError((refreshError) => {
                this.refreshing = false;
                this.refreshed.error(refreshError);
                this.refreshed = new BehaviorSubject<boolean | null>(null);
                return this.expire(refreshError);
              }),
            );
        }

        return this.refreshed.pipe(
          filter((didRefresh): didRefresh is boolean => didRefresh === true),
          take(1),
          switchMap(() => next.handle(request)),
        );
      }),
    );
  }

  private isProtectedPortalRequest(url: string): boolean {
    const path = url.toLowerCase();
    if (!path.includes('/portal/')) return false;

    return ![
      PORTAL_ENDPOINTS.REGISTER,
      PORTAL_ENDPOINTS.LOGIN,
      PORTAL_ENDPOINTS.REFRESH,
      PORTAL_ENDPOINTS.VERIFY_EMAIL,
      PORTAL_ENDPOINTS.RESEND_VERIFICATION,
      PORTAL_ENDPOINTS.FINAL_CONSUMER_VERIFY,
      PORTAL_ENDPOINTS.FINAL_CONSUMER_RIDE,
      PORTAL_ENDPOINTS.FINAL_CONSUMER_XML,
    ].some((endpoint) => path.includes(endpoint));
  }

  private isRefreshRequest(url: string): boolean {
    return url.toLowerCase().includes(PORTAL_ENDPOINTS.REFRESH);
  }

  private expire(error: unknown): Observable<never> {
    const shouldNavigate = this.session.isAuthenticated();
    this.session.clear();
    if (shouldNavigate) void this.router.navigate(['/portal']);
    return throwError(() => error);
  }
}

import { Injectable, inject } from '@angular/core';
import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
} from '@angular/common/http';
import {
  BehaviorSubject,
  Observable,
  catchError,
  filter,
  switchMap,
  take,
  throwError,
} from 'rxjs';
import { Router } from '@angular/router';
import { Auth } from '../service/auth';
import { AUTH_ENDPOINTS } from '../../../core/constants/app.constants';

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  private isRefreshing = false;
  private refreshSubject = new BehaviorSubject<boolean | null>(null);

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    return next.handle(request).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status !== 401 || this.shouldSkipRefreshAttempt(request.url)) {
          return throwError(() => error);
        }

        if (!this.isRefreshing) {
          this.isRefreshing = true;
          this.refreshSubject.next(null);

          return this.auth.refreshToken().pipe(
            switchMap(() => {
              this.isRefreshing = false;
              this.refreshSubject.next(true);

              return next.handle(request);
            }),
            catchError((refreshError: unknown) => {
              this.isRefreshing = false;
              this.refreshSubject.error(refreshError);
              this.refreshSubject = new BehaviorSubject<boolean | null>(null);
              this.handleSessionExpired();
              return throwError(() => refreshError);
            }),
          );
        }

        return this.refreshSubject.pipe(
          filter((refreshed): refreshed is boolean => refreshed === true),
          take(1),
          switchMap(() => next.handle(request)),
        );
      }),
    );
  }

  private shouldSkipRefreshAttempt(url: string): boolean {
    const normalizedUrl = url.toLowerCase();
    if (normalizedUrl.includes('/portal/')) {
      return true;
    }
    return this.matchesAnyAuthEndpoint(normalizedUrl, [
      AUTH_ENDPOINTS.LOGIN,
      AUTH_ENDPOINTS.REGISTER,
      AUTH_ENDPOINTS.REFRESH,
      AUTH_ENDPOINTS.INVITATIONS,
      AUTH_ENDPOINTS.ACCEPT_INVITATION,
      AUTH_ENDPOINTS.FORGOT_PASSWORD,
      AUTH_ENDPOINTS.RESET_PASSWORD,
    ]);
  }

  private matchesAnyAuthEndpoint(url: string, endpoints: string[]): boolean {
    return endpoints.some((endpoint) => url.includes(endpoint));
  }

  private handleSessionExpired(): void {
    const shouldNavigate = this.auth.isAuthenticated();
    this.auth.clear();
    if (shouldNavigate) void this.router.navigate(['/login']);
  }
}

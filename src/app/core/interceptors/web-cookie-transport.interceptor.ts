import { Injectable } from '@angular/core';
import {
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
} from '@angular/common/http';
import { Observable } from 'rxjs';
import { APP_API } from '../constants/app.constants';

@Injectable()
export class WebCookieTransportInterceptor implements HttpInterceptor {
  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (!this.isApiRequest(request.url)) return next.handle(request);

    return next.handle(
      request.clone({
        withCredentials: true,
        setHeaders: { 'X-Auth-Transport': 'cookie' },
      }),
    );
  }

  private isApiRequest(url: string): boolean {
    const base = APP_API.BASE_URL;
    if (base.startsWith('/')) {
      const requestPath = new URL(url, globalThis.location?.origin ?? 'http://localhost').pathname;
      return requestPath === base || requestPath.startsWith(`${base.replace(/\/$/, '')}/`);
    }

    try {
      const api = new URL(base);
      const target = new URL(url, globalThis.location?.origin ?? api.origin);
      return target.origin === api.origin && (
        target.pathname === api.pathname ||
        target.pathname.startsWith(`${api.pathname.replace(/\/$/, '')}/`)
      );
    } catch {
      return false;
    }
  }
}

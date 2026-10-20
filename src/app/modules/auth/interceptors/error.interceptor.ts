import { Injectable, inject } from '@angular/core';
import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
} from '@angular/common/http';
import { Observable, catchError, throwError } from 'rxjs';
import { AUTH_ENDPOINTS, PORTAL_ENDPOINTS } from '../../../core/constants/app.constants';
import { AlertService } from '../../../shared/services/alert.service';

@Injectable()
export class ErrorInterceptor implements HttpInterceptor {
  private readonly alertService = inject(AlertService);

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    return next.handle(request).pipe(
      catchError((error: HttpErrorResponse) => {

        const errorMessage = this.extractErrorMessage(error);

        if (this.shouldShowGlobalAlert(request.url, error.status)) {
          this.alertService.error(errorMessage);
        }

        return throwError(() => error);
      }),
    );
  }

  private extractErrorMessage(error: HttpErrorResponse): string {
    if (error.status === 0) {
      return 'No se pudo conectar con el servidor';
    }

    const apiMessage =
      typeof error.error?.message === 'string' && error.error.message.trim().length > 0
        ? error.error.message
        : null;

    const validationMessage = this.extractValidationMessage(error.error?.error);

    // console.log(validationMessage);

    const fallback =
      typeof error.error?.error === 'string' && error.error.error.trim().length > 0
        ? error.error.error
        : null;

    if(error.status === 422 && validationMessage) {
      return validationMessage;
    }

    return apiMessage || validationMessage || fallback || error.status || 'Error desconocido';
  }

  private shouldShowGlobalAlert(url: string, status: number): boolean {
    const normalizedUrl = url.toLowerCase();
    const isAuthRequest = [
      AUTH_ENDPOINTS.LOGIN,
      AUTH_ENDPOINTS.REGISTER,
      AUTH_ENDPOINTS.REFRESH,
      AUTH_ENDPOINTS.LOGOUT,
      PORTAL_ENDPOINTS.LOGIN,
      PORTAL_ENDPOINTS.REGISTER,
    ].some((endpoint) => normalizedUrl.includes(endpoint));

    if (isAuthRequest) {
      return false;
    }

    // Los errores 4xx de formulario y negocio se presentan en el flujo que
    // conoce la operación; los fallos de conectividad y del servidor sí usan aviso global.
    return status === 0 || status >= 500;
  }

  private extractValidationMessage(errors: unknown): string | null {

    if (!errors || typeof errors !== 'object') {
      return null;
    }

    const entries = Object.values(errors as Record<string, unknown>);

    // console.log(entries);

    for (const entry of entries) {
      if (Array.isArray(entry) && entry.length > 0 && typeof entry[0] === 'string') {
        return entry[0];
      }
    }

    return null;
  }
}

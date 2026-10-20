import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';

import { extractValidationMessage } from './http-error.util';

export abstract class BaseApiService {

  readonly isLoading = signal(false);

  readonly error = signal<string | null>(null);

  readonly successMessage = signal<string | null>(null);

  clearMessages(): void {
    this.error.set(null);
    this.successMessage.set(null);
  }

  protected handleError(
    error: HttpErrorResponse,
    fallbackMessage: string,
    persist = true,
  ): Observable<never> {

    const apiMessage =
      typeof error.error?.message === 'string'
        ? error.error.message
        : null;

    const validationMessage =
      extractValidationMessage(error.error?.errors ?? error.error?.error);

    if (persist) {
      this.error.set(
        apiMessage ||
        validationMessage ||
        fallbackMessage
      );
    }

    this.isLoading.set(false);

    return throwError(() => error);
  }
}

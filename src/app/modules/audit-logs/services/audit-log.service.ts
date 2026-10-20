import { API_TRANSPORT } from '../../../core/http/api-client';
import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, tap } from 'rxjs';
import { AUDIT_ENDPOINTS } from '../../../core/constants/app.constants';
import { ApiCollectionResponse } from '../../../core/http/api-response.model';
import { BaseApiService } from '../../../core/http/base-api.service';
import { AuditLog } from '../models/audit-log.models';

@Injectable({
  providedIn: 'root',
})
export class AuditLogService extends BaseApiService {
  private readonly http = inject(API_TRANSPORT);
  private readonly endpoint = `${AUDIT_ENDPOINTS.LOGS}`;

  readonly logs = signal<AuditLog[]>([]);

  list(): Observable<AuditLog[]> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.get<ApiCollectionResponse<AuditLog>>(this.endpoint).pipe(
      map((response) => response.data ?? []),
      tap((logs) => this.logs.set(logs)),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudieron cargar los logs de auditoria'),
      ),
      finalize(() => this.isLoading.set(false)),
    );
  }
}

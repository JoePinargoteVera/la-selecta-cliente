import { API_TRANSPORT } from '../../../core/http/api-client';
import { HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, tap, throwError } from 'rxjs';
import { INVENTORY_ENDPOINTS } from '../../../core/constants/app.constants';
import {
  InventoryPagination,
  InventoryPayload,
  InventoryQuery,
  InventoryRow,
  InventorySummary,
  InventoryWarehouse,
} from '../models/inventory.models';

@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly http = inject(API_TRANSPORT);
  private readonly endpoint = `${INVENTORY_ENDPOINTS.INVENTORY}`;

  readonly rows = signal<InventoryRow[]>([]);
  readonly summary = signal<InventorySummary | null>(null);
  readonly warehouses = signal<InventoryWarehouse[]>([]);
  readonly pagination = signal<InventoryPagination | null>(null);
  readonly isLoading = signal(false);
  readonly error = signal<string | null>(null);

  load(query: InventoryQuery = {}): Observable<InventoryPayload> {
    this.isLoading.set(true);
    this.error.set(null);

    return this.http.get<{ data: InventoryPayload }>(this.endpoint, { params: this.params(query) }).pipe(
      map((response) => response.data),
      tap((payload) => {
        this.rows.set(payload.rows);
        this.summary.set(payload.summary);
        this.warehouses.set(payload.warehouses);
        this.pagination.set(payload.pagination);
      }),
      catchError((error: HttpErrorResponse) => {
        const message = typeof error.error?.message === 'string'
          ? error.error.message
          : 'No se pudo consultar el inventario. Revisa la conexión e inténtalo nuevamente.';
        this.error.set(message);
        return throwError(() => error);
      }),
      finalize(() => this.isLoading.set(false)),
    );
  }

  private params(query: InventoryQuery): HttpParams {
    let params = new HttpParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) {
        params = params.set(key, String(value));
      }
    });
    return params;
  }
}

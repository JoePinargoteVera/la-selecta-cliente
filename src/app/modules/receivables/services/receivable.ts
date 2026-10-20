import { API_TRANSPORT } from '../../../core/http/api-client';
import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, tap } from 'rxjs';
import { RECEIVABLE_ENDPOINTS } from '../../../core/constants/app.constants';
import { BaseApiService } from '../../../core/http/base-api.service';
import { AlertService } from '../../../shared/services/alert.service';
import { AgingReport, ApiData, CollectionPayload, CollectionResponse, Payment } from '../models/receivable.models';

@Injectable({
  providedIn: 'root',
})
export class ReceivableService extends BaseApiService {
  private readonly http = inject(API_TRANSPORT);
  private readonly alerts = inject(AlertService);
  private readonly agingEndpoint = `${RECEIVABLE_ENDPOINTS.AGING}`;
  private readonly paymentsEndpoint = `${RECEIVABLE_ENDPOINTS.PAYMENTS}`;

  readonly report = signal<AgingReport | null>(null);
  readonly payments = signal<Payment[]>([]);

  loadReport(asOf?: string): Observable<AgingReport> {
    this.isLoading.set(true);
    this.clearMessages();
    return this.http.get<ApiData<AgingReport>>(this.agingEndpoint, {
      params: asOf ? { as_of: asOf } : {},
    }).pipe(
      map((response) => response.data),
      tap((report) => this.report.set(report)),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo cargar la cartera.')),
      finalize(() => this.isLoading.set(false)),
    );
  }

  listPayments(): Observable<Payment[]> {
    return this.http.get<ApiData<Payment[]>>(this.paymentsEndpoint).pipe(
      map((response) => response.data ?? []),
      tap((payments) => this.payments.set(payments)),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudieron cargar los cobros.')),
    );
  }

  collect(payload: CollectionPayload, idempotencyKey: string): Observable<Payment[]> {
    this.isLoading.set(true);
    this.clearMessages();
    return this.http.post<CollectionResponse>(this.paymentsEndpoint, payload, {
      headers: { 'Idempotency-Key': idempotencyKey },
    }).pipe(
      map((response) => response.data),
      tap((payments) => {
        this.payments.update((current) => [...payments, ...current]);
        this.alerts.success('Cobro registrado y conciliado.');
      }),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo registrar el cobro.')),
      finalize(() => this.isLoading.set(false)),
    );
  }

  allocate(paymentId: string, receivableId: string, amount: number, idempotencyKey: string): Observable<Payment> {
    return this.http.post<ApiData<Payment>>(`${this.paymentsEndpoint}/${paymentId}/allocations`, {
      allocations: [{ receivable_id: receivableId, amount }],
    }, { headers: { 'Idempotency-Key': idempotencyKey } }).pipe(
      map((response) => response.data),
      tap(() => this.alerts.success('Anticipo aplicado a la cuota.')),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo aplicar el anticipo.')),
    );
  }

  reverse(paymentId: string, reason: string, idempotencyKey: string): Observable<Payment> {
    return this.http.post<ApiData<Payment>>(`${this.paymentsEndpoint}/${paymentId}/reverse`, { reason }, {
      headers: { 'Idempotency-Key': idempotencyKey },
    }).pipe(
      map((response) => response.data),
      tap(() => this.alerts.success('Reverso contable registrado.')),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo reversar el cobro.')),
    );
  }
}

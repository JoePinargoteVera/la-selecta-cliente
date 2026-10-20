import { API_TRANSPORT } from '../../../core/http/api-client';
import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, tap, throwError } from 'rxjs';
import { INVOICE_ENDPOINTS } from '../../../core/constants/app.constants';
import { BaseApiService } from '../../../core/http/base-api.service';
import { ApiCollectionResponse, ApiResponse } from '../../../core/http/api-response.model';
import { buildHttpParams } from '../../../core/http/http-params.util';
import { AlertService } from '../../../shared/services/alert.service';
import {
  CreateInvoicePayload,
  Invoice,
  InvoiceEmailResponse,
  InvoicePreview,
  InvoicePreviewPayload,
  InvoiceSriStatus,
} from '../models/invoice.models';

@Injectable({
  providedIn: 'root',
})
export class InvoiceService extends BaseApiService {
  private readonly http = inject(API_TRANSPORT);
  private readonly alertService = inject(AlertService);
  private readonly endpoint = `${INVOICE_ENDPOINTS.INVOICES}`;

  readonly invoices = signal<Invoice[]>([]);
  readonly selectedInvoice = signal<Invoice | null>(null);

  list(
    params?: Record<string, string | number | boolean | null | undefined>,
  ): Observable<Invoice[]> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http
      .get<ApiCollectionResponse<Invoice>>(this.endpoint, {
        params: buildHttpParams(params),
      })
      .pipe(
        map((response) => response.data ?? []),
        tap((invoices) => this.invoices.set(invoices)),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo cargar el listado de facturas'),
        ),
        finalize(() => this.isLoading.set(false)),
      );
  }

  create(
    payload: CreateInvoicePayload,
    idempotencyKey: string = crypto.randomUUID(),
  ): Observable<Invoice> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http
      .post<ApiResponse<Invoice>>(this.endpoint, payload, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
      .pipe(
        map((response) => response.data),
        tap((invoice) => {
          this.invoices.update((current) => [invoice, ...current]);
          this.selectedInvoice.set(invoice);
          this.successMessage.set('Factura registrada correctamente');
          this.alertService.success('Factura registrada correctamente');
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo registrar la factura'),
        ),
        finalize(() => this.isLoading.set(false)),
      );
  }

  issue(id: string, idempotencyKey: string = crypto.randomUUID()): Observable<Invoice> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http
      .post<ApiResponse<Invoice>>(
        `${this.endpoint}/${id}/issue`,
        {},
        {
          headers: { 'Idempotency-Key': idempotencyKey },
        },
      )
      .pipe(
        map((response) => response.data),
        tap((invoice) => {
          this.selectedInvoice.set(invoice);
          this.invoices.update((current) =>
            current.map((item) => (String(item.id) === String(id) ? invoice : item)),
          );
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo emitir la factura'),
        ),
        finalize(() => this.isLoading.set(false)),
      );
  }

  retrySri(id: string, idempotencyKey: string = crypto.randomUUID()): Observable<Invoice> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http
      .post<ApiResponse<Invoice>>(
        `${this.endpoint}/${id}/sri-retry`,
        {},
        { headers: { 'Idempotency-Key': idempotencyKey } },
      )
      .pipe(
        map((response) => response.data),
        tap((invoice) => {
          this.selectedInvoice.set(invoice);
          this.invoices.update((current) =>
            current.map((item) => (String(item.id) === String(id) ? invoice : item)),
          );
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo reintentar el envío al SRI'),
        ),
        finalize(() => this.isLoading.set(false)),
      );
  }

  sriStatus(id: string, silent = false): Observable<InvoiceSriStatus> {
    return this.http.get<ApiResponse<InvoiceSriStatus>>(`${this.endpoint}/${id}/sri-status`).pipe(
      map((response) => response.data),
      tap((status) => {
        const mergeStatus = (invoice: Invoice): Invoice =>
          String(invoice.id) === String(id)
            ? {
                ...invoice,
                status: status.status,
                sri_status: status.sri_status,
                sri_process: status.sri_process,
                sri_response: status.sri_response ?? null,
              }
            : invoice;
        this.invoices.update((current) => current.map(mergeStatus));
        this.selectedInvoice.update((invoice) => (invoice ? mergeStatus(invoice) : invoice));
      }),
      catchError((error: HttpErrorResponse) => silent
        ? throwError(() => error)
        : this.handleError(error, 'No se pudo actualizar el estado del SRI')),
    );
  }

  preview(payload: InvoicePreviewPayload): Observable<InvoicePreview> {
    return this.http
      .post<ApiResponse<InvoicePreview>>(`${this.endpoint}/preview`, payload)
      .pipe(map((response) => response.data));
  }

  show(id: string): Observable<Invoice> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.get<ApiResponse<Invoice>>(`${this.endpoint}/${id}`).pipe(
      map((response) => response.data),
      tap((invoice) => {
        this.selectedInvoice.set(invoice);
        this.invoices.update((current) =>
          current.map((item) => (String(item.id) === String(id) ? invoice : item)),
        );
      }),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo cargar la factura solicitada'),
      ),
      finalize(() => this.isLoading.set(false)),
    );
  }

  sendByEmail(id: string): Observable<InvoiceEmailResponse> {
    this.isLoading.set(true);
    this.clearMessages();

    return this.http.post<ApiResponse<unknown>>(`${this.endpoint}/${id}/send-email`, {}).pipe(
      map((response) => ({
        message: response.message ?? 'Factura agregada a la cola de envío',
      })),
      tap((response) => {
        this.successMessage.set(response.message);
        this.alertService.success(response.message);
      }),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'No se pudo enviar la factura por email'),
      ),
      finalize(() => this.isLoading.set(false)),
    );
  }

  rideViewUrl(id: string): Observable<string> {
    return this.http
      .get<ApiResponse<{ url: string }>>(`${this.endpoint}/${id}/ride-url`)
      .pipe(map((response) => response.data.url));
  }
}

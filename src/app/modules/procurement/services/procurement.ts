import { API_TRANSPORT } from '../../../core/http/api-client';
import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { EMPTY, catchError, expand, finalize, map, Observable, reduce, tap } from 'rxjs';
import {
  PARTNER_ENDPOINTS,
  PROCUREMENT_ENDPOINTS,
  PRODUCT_ENDPOINTS,
  TAX_ENDPOINTS,
} from '../../../core/constants/app.constants';
import { BaseApiService } from '../../../core/http/base-api.service';
import { ApiPage } from '../../../core/http/api-response.model';
import { AlertService } from '../../../shared/services/alert.service';
import {
  ApiData,
  OutgoingPayment,
  Payable,
  PayableAging,
  PaymentMethod,
  ProcurementProduct,
  ProcurementTax,
  Purchase,
  PurchasePayload,
  Supplier,
  Warehouse,
} from '../models/procurement.models';

@Injectable({
  providedIn: 'root',
})
export class ProcurementService extends BaseApiService {
  private readonly http = inject(API_TRANSPORT);
  private readonly alerts = inject(AlertService);
  private readonly purchasesEndpoint = `${PROCUREMENT_ENDPOINTS.PURCHASES}`;
  private readonly payablesEndpoint = `${PROCUREMENT_ENDPOINTS.PAYABLES}`;
  private readonly paymentsEndpoint = `${PROCUREMENT_ENDPOINTS.OUTGOING_PAYMENTS}`;

  readonly purchases = signal<Purchase[]>([]);
  readonly payables = signal<Payable[]>([]);
  readonly payments = signal<OutgoingPayment[]>([]);
  readonly suppliers = signal<Supplier[]>([]);
  readonly products = signal<ProcurementProduct[]>([]);
  readonly taxes = signal<ProcurementTax[]>([]);
  readonly warehouses = signal<Warehouse[]>([]);
  readonly aging = signal<PayableAging | null>(null);

  listPurchases(): Observable<Purchase[]> {
    return this.read<Purchase[]>(this.purchasesEndpoint, 'No se pudieron cargar las compras.').pipe(
      tap((rows) => this.purchases.set(rows)),
    );
  }
  listPayables(): Observable<Payable[]> {
    return this.read<Payable[]>(
      this.payablesEndpoint,
      'No se pudieron cargar las cuentas por pagar.',
    ).pipe(tap((rows) => this.payables.set(rows)));
  }
  loadAging(): Observable<PayableAging> {
    return this.read<PayableAging>(
      `${PROCUREMENT_ENDPOINTS.AGING}`,
      'No se pudo calcular el aging de proveedores.',
    ).pipe(tap((report) => this.aging.set(report)));
  }
  listPayments(): Observable<OutgoingPayment[]> {
    return this.read<OutgoingPayment[]>(
      this.paymentsEndpoint,
      'No se pudieron cargar los pagos salientes.',
    ).pipe(tap((rows) => this.payments.set(rows)));
  }
  listSuppliers(): Observable<Supplier[]> {
    return this.read<Supplier[]>(
      `${PARTNER_ENDPOINTS.PARTNERS}?role=supplier`,
      'No se pudieron cargar los proveedores.',
    ).pipe(tap((rows) => this.suppliers.set(rows)));
  }
  createSupplier(payload: { name: string; identification_type: 'ci' | 'ruc' | 'passport'; identification?: string | null; phone?: string | null }): Observable<Supplier> {
    return this.mutate(
      this.http.post<ApiData<Supplier>>(`${PARTNER_ENDPOINTS.PARTNERS}`, {
        ...payload,
        roles: ['supplier'],
        active: true,
      }),
      'Proveedor creado.',
    ).pipe(tap((supplier) => this.suppliers.update((current) => [supplier, ...current])));
  }
  listProducts(): Observable<ProcurementProduct[]> {
    const endpoint = `${PRODUCT_ENDPOINTS.PRODUCTS}`;
    const getPage = (page: number) => this.http.get<ApiData<ApiPage<ProcurementProduct>>>(endpoint, {
      params: { page, per_page: 100 },
    });

    this.isLoading.set(true);
    this.clearMessages();

    return getPage(1).pipe(
      expand((response) => response.data.current_page < response.data.last_page
        ? getPage(response.data.current_page + 1)
        : EMPTY),
      map((response) => response.data.data ?? []),
      reduce((all, page) => [...all, ...page], [] as ProcurementProduct[]),
      tap((rows) => this.products.set(rows)),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudieron cargar los productos.')),
      finalize(() => this.isLoading.set(false)),
    );
  }
  listTaxes(): Observable<ProcurementTax[]> {
    return this.read<ProcurementTax[]>(
      `${TAX_ENDPOINTS.TAXES}`,
      'No se pudieron cargar los impuestos.',
    ).pipe(tap((rows) => this.taxes.set(rows)));
  }
  listWarehouses(): Observable<Warehouse[]> {
    return this.read<Warehouse[]>(
      `${PROCUREMENT_ENDPOINTS.WAREHOUSES}`,
      'No se pudieron cargar las bodegas.',
    ).pipe(tap((rows) => this.warehouses.set(rows)));
  }

  createPurchase(payload: PurchasePayload, key: string): Observable<Purchase> {
    return this.mutate(
      this.http.post<ApiData<Purchase>>(this.purchasesEndpoint, payload, this.idempotency(key)),
      'Compra creada en borrador.',
    ).pipe(tap((row) => this.purchases.update((current) => [row, ...current])));
  }
  updatePurchase(id: string, payload: PurchasePayload): Observable<Purchase> {
    return this.mutate(
      this.http.put<ApiData<Purchase>>(`${this.purchasesEndpoint}/${id}`, payload),
      'Borrador actualizado.',
    ).pipe(tap((row) => this.replacePurchase(row)));
  }
  receivePurchase(id: string, key: string): Observable<Purchase> {
    return this.mutate(
      this.http.post<ApiData<Purchase>>(
        `${this.purchasesEndpoint}/${id}/receive`,
        {},
        this.idempotency(key),
      ),
      'Compra recibida e inventario actualizado.',
    ).pipe(tap((row) => this.replacePurchase(row)));
  }
  cancelPurchase(id: string, reason: string): Observable<Purchase> {
    return this.mutate(
      this.http.post<ApiData<Purchase>>(`${this.purchasesEndpoint}/${id}/cancel`, { reason }),
      'Compra anulada.',
    ).pipe(tap((row) => this.replacePurchase(row)));
  }
  returnPurchase(
    id: string,
    payload: {
      number: string;
      return_date: string;
      reason: string;
      items: Array<{ purchase_item_id: string; quantity: number }>;
    },
    key: string,
  ): Observable<Purchase> {
    return this.mutate(
      this.http.post<ApiData<Purchase>>(
        `${this.purchasesEndpoint}/${id}/returns`,
        payload,
        this.idempotency(key),
      ),
      'Devolución y nota de crédito registradas.',
    ).pipe(tap((row) => this.replacePurchase(row)));
  }
  uploadAttachment(id: string, file: File): Observable<void> {
    const body = new FormData();
    body.append('file', file);
    return this.mutate(
      this.http.post<ApiData<unknown>>(`${this.purchasesEndpoint}/${id}/attachments`, body),
      'Archivo adjuntado.',
    ).pipe(map(() => undefined));
  }
  downloadAttachment(purchaseId: string, attachmentId: string): Observable<Blob> {
    return this.http.get(`${this.purchasesEndpoint}/${purchaseId}/attachments/${attachmentId}`, {
      responseType: 'blob',
    });
  }

  pay(
    payload: {
      partner_id: string;
      payment_date: string;
      notes?: string;
      allow_unapplied: boolean;
      payments: Array<{ method: PaymentMethod; amount: number; reference?: string }>;
      allocations: Array<{ payable_id: string; amount: number }>;
    },
    key: string,
  ): Observable<OutgoingPayment[]> {
    this.isLoading.set(true);
    this.clearMessages();
    return this.http
      .post<ApiData<OutgoingPayment[]>>(this.paymentsEndpoint, payload, this.idempotency(key))
      .pipe(
        map((response) => response.data),
        tap((rows) => {
          this.payments.update((current) => [...rows, ...current]);
          this.alerts.success('Pago saliente registrado.');
        }),
        catchError((error: HttpErrorResponse) =>
          this.handleError(error, 'No se pudo registrar el pago saliente.'),
        ),
        finalize(() => this.isLoading.set(false)),
      );
  }
  allocate(
    paymentId: string,
    payableId: string,
    amount: number,
    key: string,
  ): Observable<OutgoingPayment> {
    return this.mutate(
      this.http.post<ApiData<OutgoingPayment>>(
        `${this.paymentsEndpoint}/${paymentId}/allocations`,
        {
          allocations: [{ payable_id: payableId, amount }],
        },
        this.idempotency(key),
      ),
      'Anticipo aplicado.',
    ).pipe(tap((row) => this.replacePayment(row)));
  }
  reversePayment(paymentId: string, reason: string, key: string): Observable<OutgoingPayment> {
    return this.mutate(
      this.http.post<ApiData<OutgoingPayment>>(
        `${this.paymentsEndpoint}/${paymentId}/reverse`,
        { reason },
        this.idempotency(key),
      ),
      'Pago saliente reversado.',
    ).pipe(tap((row) => this.payments.update((current) => [row, ...current])));
  }

  private read<T>(url: string, fallback: string): Observable<T> {
    this.isLoading.set(true);
    this.clearMessages();
    return this.http.get<ApiData<T>>(url).pipe(
      map((response) => response.data),
      catchError((error: HttpErrorResponse) => this.handleError(error, fallback)),
      finalize(() => this.isLoading.set(false)),
    );
  }
  private mutate<T>(request: Observable<ApiData<T>>, message: string): Observable<T> {
    this.isLoading.set(true);
    this.clearMessages();
    return request.pipe(
      map((response) => response.data),
      tap(() => this.alerts.success(message)),
      catchError((error: HttpErrorResponse) =>
        this.handleError(error, 'La operación no se pudo completar.'),
      ),
      finalize(() => this.isLoading.set(false)),
    );
  }
  private idempotency(key: string): { headers: Record<string, string> } {
    return { headers: { 'Idempotency-Key': key } };
  }
  private replacePurchase(row: Purchase): void {
    this.purchases.update((current) => current.map((item) => (item.id === row.id ? row : item)));
  }
  private replacePayment(row: OutgoingPayment): void {
    this.payments.update((current) => current.map((item) => (item.id === row.id ? row : item)));
  }
}

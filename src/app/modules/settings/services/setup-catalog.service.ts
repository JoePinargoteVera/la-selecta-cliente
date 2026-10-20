import { API_TRANSPORT } from '../../../core/http/api-client';

import { inject, Injectable } from '@angular/core';
import { map, Observable, shareReplay, tap } from 'rxjs';
import { SETUP_ENDPOINTS, TAX_ENDPOINTS } from '../../../core/constants/app.constants';
import { ApiCollectionResponse, ApiResponse } from '../../../core/http/api-response.model';
import { buildHttpParams } from '../../../core/http/http-params.util';
import {
  Company,
  BusinessPolicy,
  CreatePaymentMethodRequest,
  CreatePaymentTermRequest,
  CreateTaxRequest,
  CreateWarehouseRequest,
  DigitalCertificate,
  PaymentMethod,
  PaymentTerm,
  SaveCertificateRequest,
  SaveSequenceRequest,
  Sequence,
  Tax,
  UpdateCompanyRequest,
  UpdatePaymentMethodRequest,
  UpdatePaymentTermRequest,
  UpdateTaxRequest,
  UpdateWarehouseRequest,
  Warehouse,
} from '../models/setup.models';

@Injectable({
  providedIn: 'root',
})
export class SetupCatalogService {
  private readonly http = inject(API_TRANSPORT);
  private readonly taxesEndpoint = `${TAX_ENDPOINTS.TAXES}`;
  private readonly requestCache = new Map<
    string,
    { expiresAt: number; value: Observable<unknown> }
  >();
  private readonly catalogTtlMs = 60_000;

  listCompanies(): Observable<Company[]> {
    return this.cached('companies', () =>
      this.http
        .get<ApiCollectionResponse<Company>>(`${SETUP_ENDPOINTS.COMPANIES}`)
        .pipe(map((response) => response.data ?? [])),
    );
  }

  updateCompany(companyId: string, payload: UpdateCompanyRequest): Observable<Company> {
    return this.http
      .put<ApiResponse<Company>>(`/companies/${companyId}`, payload)
      .pipe(
        map((response) => response.data),
        tap(() => this.invalidate('companies', 'business-policy')),
      );
  }

  getBusinessPolicy(): Observable<BusinessPolicy> {
    return this.cached('business-policy', () =>
      this.http
        .get<ApiResponse<BusinessPolicy>>(`/business-policy`)
        .pipe(map((response) => response.data)),
    );
  }

  saveBusinessPolicy(payload: BusinessPolicy): Observable<BusinessPolicy> {
    return this.http
      .put<ApiResponse<BusinessPolicy>>(`/business-policy`, payload)
      .pipe(
        map((response) => response.data),
        tap(() => this.invalidate('business-policy')),
      );
  }

  listTaxes(companyId?: string): Observable<Tax[]> {
    const key = `taxes:${companyId ?? 'current'}`;
    return this.cached(key, () =>
      this.http
        .get<ApiCollectionResponse<Tax>>(`${SETUP_ENDPOINTS.TAXES}`, {
          params: buildHttpParams(companyId ? { company_id: companyId } : undefined),
        })
        .pipe(map((response) => response.data ?? [])),
    );
  }

  createTax(payload: CreateTaxRequest): Observable<Tax> {
    return this.http.post<ApiResponse<Tax>>(this.taxesEndpoint, payload).pipe(
      map((response) => response.data),
      tap(() => this.invalidatePrefix('taxes:')),
    );
  }

  updateTax(taxId: string, payload: UpdateTaxRequest): Observable<Tax> {
    return this.http.put<ApiResponse<Tax>>(`${this.taxesEndpoint}/${taxId}`, payload).pipe(
      map((response) => response.data),
      tap(() => this.invalidatePrefix('taxes:')),
    );
  }

  listPaymentMethods(): Observable<PaymentMethod[]> {
    return this.cached('payment-methods', () =>
      this.http
        .get<ApiCollectionResponse<PaymentMethod>>(
          `${SETUP_ENDPOINTS.PAYMENT_METHODS}`,
        )
        .pipe(map((response) => response.data ?? [])),
    );
  }

  createPaymentMethod(payload: CreatePaymentMethodRequest): Observable<PaymentMethod> {
    return this.http
      .post<ApiResponse<PaymentMethod>>(
        `${SETUP_ENDPOINTS.PAYMENT_METHODS}`,
        payload,
      )
      .pipe(
        map((response) => response.data),
        tap(() => this.invalidate('payment-methods')),
      );
  }

  updatePaymentMethod(id: string, payload: UpdatePaymentMethodRequest): Observable<PaymentMethod> {
    return this.http
      .put<ApiResponse<PaymentMethod>>(
        `${SETUP_ENDPOINTS.PAYMENT_METHODS}/${id}`,
        payload,
      )
      .pipe(
        map((response) => response.data),
        tap(() => this.invalidate('payment-methods')),
      );
  }

  listPaymentTerms(): Observable<PaymentTerm[]> {
    return this.cached('payment-terms', () =>
      this.http
        .get<ApiCollectionResponse<PaymentTerm>>(
          `${SETUP_ENDPOINTS.PAYMENT_TERMS}`,
        )
        .pipe(map((response) => response.data ?? [])),
    );
  }

  createPaymentTerm(payload: CreatePaymentTermRequest): Observable<PaymentTerm> {
    return this.http
      .post<ApiResponse<PaymentTerm>>(
        `${SETUP_ENDPOINTS.PAYMENT_TERMS}`,
        payload,
      )
      .pipe(
        map((response) => response.data),
        tap(() => this.invalidate('payment-terms')),
      );
  }

  updatePaymentTerm(id: string, payload: UpdatePaymentTermRequest): Observable<PaymentTerm> {
    return this.http
      .put<ApiResponse<PaymentTerm>>(
        `${SETUP_ENDPOINTS.PAYMENT_TERMS}/${id}`,
        payload,
      )
      .pipe(
        map((response) => response.data),
        tap(() => this.invalidate('payment-terms')),
      );
  }

  listWarehouses(): Observable<Warehouse[]> {
    return this.cached('warehouses', () =>
      this.http
        .get<ApiCollectionResponse<Warehouse>>(`${SETUP_ENDPOINTS.WAREHOUSES}`, {
          params: buildHttpParams({ include_inactive: true }),
        })
        .pipe(map((response) => response.data ?? [])),
    );
  }

  createWarehouse(payload: CreateWarehouseRequest): Observable<Warehouse> {
    return this.http
      .post<ApiResponse<Warehouse>>(`${SETUP_ENDPOINTS.WAREHOUSES}`, payload)
      .pipe(
        map((response) => response.data),
        tap(() => this.invalidate('warehouses')),
      );
  }

  updateWarehouse(id: string, payload: UpdateWarehouseRequest): Observable<Warehouse> {
    return this.http
      .put<ApiResponse<Warehouse>>(
        `${SETUP_ENDPOINTS.WAREHOUSES}/${id}`,
        payload,
      )
      .pipe(
        map((response) => response.data),
        tap(() => this.invalidate('warehouses')),
      );
  }

  listSequences(): Observable<Sequence[]> {
    return this.http
      .get<ApiCollectionResponse<Sequence>>(`${SETUP_ENDPOINTS.SEQUENCES}`)
      .pipe(map((response) => response.data ?? []));
  }

  saveSequence(payload: SaveSequenceRequest): Observable<Sequence> {
    return this.http
      .post<ApiResponse<Sequence>>(`${SETUP_ENDPOINTS.SEQUENCES}`, payload)
      .pipe(map((response) => response.data));
  }

  listCertificates(): Observable<DigitalCertificate[]> {
    return this.http
      .get<ApiCollectionResponse<DigitalCertificate>>(
        `${SETUP_ENDPOINTS.CERTIFICATES}`,
      )
      .pipe(map((response) => response.data ?? []));
  }

  saveCertificate(payload: SaveCertificateRequest): Observable<DigitalCertificate> {
    return this.http
      .post<ApiResponse<DigitalCertificate>>(
        `${SETUP_ENDPOINTS.CERTIFICATES}`,
        payload,
      )
      .pipe(map((response) => response.data));
  }

  private cached<T>(key: string, load: () => Observable<T>): Observable<T> {
    const cached = this.requestCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value as Observable<T>;
    }

    const value = load().pipe(shareReplay({ bufferSize: 1, refCount: false }));
    this.requestCache.set(key, { expiresAt: Date.now() + this.catalogTtlMs, value });

    return value;
  }

  private invalidate(...keys: string[]): void {
    keys.forEach((key) => this.requestCache.delete(key));
  }

  private invalidatePrefix(prefix: string): void {
    for (const key of this.requestCache.keys()) {
      if (key.startsWith(prefix)) this.requestCache.delete(key);
    }
  }
}

import { API_TRANSPORT } from '../../../core/http/api-client';

import { Injectable, inject } from '@angular/core';
import { Observable, finalize, map, tap } from 'rxjs';
import { PORTAL_ENDPOINTS } from '../../../core/constants/app.constants';
import { MessageResponse } from '../../auth/models/auth.models';
import {
  PaginationMeta,
  PortalAccessResponse,
  PortalCustomer,
  PortalDashboard,
  PortalDocument,
  PortalDocumentsResponse,
  PortalMeResponse,
  PortalPayment,
  PortalProduct,
  PortalProfile,
  QuoteItem,
  QuotePreview,
} from '../models/customer-portal.models';
import { CustomerPortalSessionStore } from './customer-portal-session.store';

@Injectable({ providedIn: 'root' })
export class CustomerPortalService {
  private readonly http = inject(API_TRANSPORT);
  readonly session = inject(CustomerPortalSessionStore);

  register(payload: {
    identification: string;
    email: string;
    password: string;
    password_confirmation: string;
  }): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(
      `${PORTAL_ENDPOINTS.REGISTER}`,
      payload,
    );
  }

  login(email: string, password: string): Observable<PortalAccessResponse> {
    return this.http
      .post<PortalAccessResponse>(`${PORTAL_ENDPOINTS.LOGIN}`, {
        email,
        password,
      })
      .pipe(
        tap((response) => {
          this.session.apply(response);
        }),
      );
  }

  verifyEmail(token: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(`${PORTAL_ENDPOINTS.VERIFY_EMAIL}`, {
      token,
    });
  }

  resendVerification(email: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(
      `${PORTAL_ENDPOINTS.RESEND_VERIFICATION}`,
      { email },
    );
  }

  logout(): Observable<MessageResponse> {
    return this.http
      .post<MessageResponse>(`${PORTAL_ENDPOINTS.LOGOUT}`, {})
      .pipe(finalize(() => this.session.clear()));
  }

  me(): Observable<PortalCustomer> {
    return this.http.get<PortalMeResponse>(`${PORTAL_ENDPOINTS.ME}`).pipe(
      map((response) => response.data),
      tap((customer) => this.session.setCustomer(customer)),
    );
  }

  refresh(): Observable<PortalAccessResponse> {
    return this.http
      .post<PortalAccessResponse>(`${PORTAL_ENDPOINTS.REFRESH}`, {})
      .pipe(tap((response) => this.session.apply(response)));
  }

  dashboard(): Observable<PortalDashboard> {
    return this.http
      .get<{ data: PortalDashboard }>(`${PORTAL_ENDPOINTS.DASHBOARD}`)
      .pipe(map((r) => r.data));
  }
  documents(params: Record<string, string | number> = {}): Observable<PortalDocumentsResponse> {
    return this.http.get<PortalDocumentsResponse>(
      `${PORTAL_ENDPOINTS.DOCUMENTS}`,
      { params },
    );
  }
  document(id: string): Observable<PortalDocument> {
    return this.http
      .get<{ data: PortalDocument }>(`${PORTAL_ENDPOINTS.DOCUMENTS}/${id}`)
      .pipe(map((r) => r.data));
  }
  payments(page = 1): Observable<{ data: PortalPayment[]; meta: PaginationMeta }> {
    return this.http.get<{ data: PortalPayment[]; meta: PaginationMeta }>(
      `${PORTAL_ENDPOINTS.PAYMENTS}`,
      { params: { page, per_page: 10 } },
    );
  }
  profile(): Observable<PortalProfile> {
    return this.http
      .get<{ data: PortalProfile }>(`${PORTAL_ENDPOINTS.PROFILE}`)
      .pipe(map((r) => r.data));
  }
  updateProfile(
    payload: Pick<PortalProfile, 'email' | 'phone' | 'address'>,
  ): Observable<{ message: string; data: PortalProfile }> {
    return this.http.put<{ message: string; data: PortalProfile }>(
      `${PORTAL_ENDPOINTS.PROFILE}`,
      payload,
    );
  }
  categories(): Observable<Array<{ id: string; name: string }>> {
    return this.http
      .get<{ data: Array<{ id: string; name: string }> }>(
        `${PORTAL_ENDPOINTS.CATEGORIES}`,
      )
      .pipe(map((r) => r.data));
  }
  products(
    params: Record<string, string | number> = {},
  ): Observable<{ data: PortalProduct[]; meta: PaginationMeta }> {
    return this.http.get<{ data: PortalProduct[]; meta: PaginationMeta }>(
      `${PORTAL_ENDPOINTS.PRODUCTS}`,
      { params },
    );
  }
  product(id: string): Observable<PortalProduct> {
    return this.http
      .get<{ data: PortalProduct }>(`${PORTAL_ENDPOINTS.PRODUCTS}/${id}`)
      .pipe(map((r) => r.data));
  }
  quotePreview(items: QuoteItem[]): Observable<QuotePreview> {
    return this.http
      .post<{ data: QuotePreview }>(`${PORTAL_ENDPOINTS.QUOTE_PREVIEW}`, {
        items: items.map((item) => ({ product_id: item.productId, quantity: item.quantity })),
      })
      .pipe(map((r) => r.data));
  }

  verifyFinalConsumer(accessKey: string): Observable<PortalDocument> {
    return this.http
      .post<{ data: PortalDocument }>(
        `${PORTAL_ENDPOINTS.FINAL_CONSUMER_VERIFY}`,
        { access_key: accessKey },
      )
      .pipe(map((response) => response.data));
  }

  downloadCustomerArtifact(documentId: string, kind: 'ride' | 'xml'): Observable<Blob> {
    return this.http.get(`${PORTAL_ENDPOINTS.DOCUMENTS}/${documentId}/${kind}`, {
      responseType: 'blob',
    });
  }

  downloadFinalConsumerArtifact(accessKey: string, kind: 'ride' | 'xml'): Observable<Blob> {
    const endpoint =
      kind === 'ride' ? PORTAL_ENDPOINTS.FINAL_CONSUMER_RIDE : PORTAL_ENDPOINTS.FINAL_CONSUMER_XML;
    return this.http.post(
      `${endpoint}`,
      { access_key: accessKey },
      { responseType: 'blob' },
    );
  }

  clearSession(): void {
    this.session.clear();
  }

  saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }
}

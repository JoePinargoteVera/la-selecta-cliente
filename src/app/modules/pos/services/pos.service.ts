import { API_TRANSPORT } from '../../../core/http/api-client';

import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { APP_API, POS_ENDPOINTS } from '../../../core/constants/app.constants';
import { ApiCollectionResponse, ApiResponse } from '../../../core/http/api-response.model';
import {
  CashMovement,
  CashDashboard,
  CashMovementType,
  CashRegister,
  CashSession,
  CashSessionReport,
  PosSalePayload,
  PosSaleResult,
  PosSetup,
  PosRefund,
  PosPromotion,
  CustomerCreditBalance,
} from '../models/pos.models';
import { Invoice } from '../../invoices/models/invoice.models';
import { InvoicePreview } from '../../invoices/models/invoice.models';

@Injectable({ providedIn: 'root' })
export class PosService {
  private readonly http = inject(API_TRANSPORT);
  private readonly api = APP_API.BASE_URL;

  preview(items: PosSalePayload['items'], partnerId: string | null): Observable<InvoicePreview & { promotions: Array<{ line: number; name: string; amount: number }> }> {
    return this.http.post<ApiResponse<InvoicePreview & { promotions: Array<{ line: number; name: string; amount: number }> }>>(
      `${this.api}/pos/preview`,
      { currency: 'USD', items, partner_id: partnerId },
    ).pipe(map((response) => response.data));
  }

  todayPromotions(): Observable<{ enabled: boolean; promotions: PosPromotion[] }> {
    return this.http.get<ApiResponse<PosPromotion[]> & { enabled?: boolean }>(`${this.api}/promotions/today`)
      .pipe(map((response) => ({ enabled: response.enabled ?? true, promotions: response.data ?? [] })));
  }

  setup(): Observable<PosSetup> {
    return this.http.get<ApiResponse<PosSetup>>(`${this.api}${POS_ENDPOINTS.SETUP}`).pipe(map((response) => response.data));
  }

  customerCredits(partnerId: string): Observable<CustomerCreditBalance> {
    return this.http
      .get<ApiResponse<CustomerCreditBalance>>(`${this.api}${POS_ENDPOINTS.CUSTOMER_CREDITS}/${partnerId}/credits`)
      .pipe(map((response) => response.data));
  }

  registers(): Observable<CashRegister[]> {
    return this.http.get<ApiCollectionResponse<CashRegister>>(`${this.api}${POS_ENDPOINTS.CASH_REGISTERS}`).pipe(map((response) => response.data ?? []));
  }

  openSession(cashRegisterId: string, openingAmount: number, notes: string): Observable<CashSession> {
    return this.http.post<ApiResponse<CashSession>>(`${this.api}${POS_ENDPOINTS.CASH_SESSIONS}/open`, {
      cash_register_id: cashRegisterId,
      opening_amount: this.money(openingAmount),
      notes: notes || null,
    }, { headers: this.idempotencyHeaders() }).pipe(map((response) => response.data));
  }

  addMovement(sessionId: string, type: CashMovementType, amount: number, reason: string, reference: string): Observable<CashMovement> {
    return this.http.post<ApiResponse<CashMovement>>(`${this.api}${POS_ENDPOINTS.CASH_SESSIONS}/${sessionId}/movements`, {
      type,
      amount: this.money(amount),
      reason,
      reference: reference || null,
    }, { headers: this.idempotencyHeaders() }).pipe(map((response) => response.data));
  }

  closeSession(sessionId: string, countedCash: number, notes: string): Observable<CashSession> {
    return this.http.post<ApiResponse<CashSession>>(`${this.api}${POS_ENDPOINTS.CASH_SESSIONS}/${sessionId}/close`, {
      counted_cash: this.money(countedCash),
      notes: notes || null,
    }, { headers: this.idempotencyHeaders() }).pipe(map((response) => response.data));
  }

  closeSessionWithCount(
    sessionId: string,
    countedCash: number,
    notes: string,
    differenceReason: string,
    countBreakdown: Array<{ denomination: number; quantity: number }>,
  ): Observable<CashSession> {
    return this.http.post<ApiResponse<CashSession>>(`${this.api}${POS_ENDPOINTS.CASH_SESSIONS}/${sessionId}/close`, {
      counted_cash: this.money(countedCash),
      notes: notes || null,
      difference_reason: differenceReason || null,
      count_breakdown: countBreakdown.length ? countBreakdown.map((row) => ({ denomination: this.money(row.denomination), quantity: row.quantity })) : null,
    }, { headers: this.idempotencyHeaders() }).pipe(map((response) => response.data));
  }

  approveClose(sessionId: string): Observable<CashSession> {
    return this.http.post<ApiResponse<CashSession>>(`${this.api}${POS_ENDPOINTS.CASH_SESSIONS}/${sessionId}/approve-close`, {}, { headers: this.idempotencyHeaders() }).pipe(map((response) => response.data));
  }

  report(sessionId: string): Observable<CashSessionReport> {
    return this.http.get<ApiResponse<CashSessionReport>>(`${this.api}${POS_ENDPOINTS.CASH_SESSIONS}/${sessionId}/report`).pipe(map((response) => response.data));
  }

  dashboard(params: Record<string, string | undefined> = {}): Observable<CashDashboard> {
    return this.http.get<ApiResponse<CashDashboard>>(`${this.api}${POS_ENDPOINTS.CASH_SESSIONS}/dashboard`, { params: Object.fromEntries(Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1]))) }).pipe(map((response) => response.data));
  }

  createRegister(payload: Record<string, unknown>): Observable<CashRegister> {
    return this.http.post<ApiResponse<CashRegister>>(`${this.api}${POS_ENDPOINTS.CASH_REGISTERS}`, payload).pipe(map((response) => response.data));
  }

  updateRegister(id: string, payload: Partial<CashRegister>): Observable<CashRegister> {
    return this.http.put<ApiResponse<CashRegister>>(`${this.api}${POS_ENDPOINTS.CASH_REGISTERS}/${id}`, payload).pipe(map((response) => response.data));
  }

  deleteRegister(id: string): Observable<void> {
    return this.http.delete<void>(`${this.api}${POS_ENDPOINTS.CASH_REGISTERS}/${id}`);
  }

  sell(payload: PosSalePayload, key: string = crypto.randomUUID()): Observable<PosSaleResult> {
    return this.http.post<ApiResponse<PosSaleResult>>(`${this.api}${POS_ENDPOINTS.SALES}`, payload, {
      headers: { 'Idempotency-Key': key },
    }).pipe(map((response) => response.data));
  }

  suspend(payload: Omit<PosSalePayload, 'payments' | 'credit_amount' | 'payment_term_id' | 'keep_excess_as_advance' | 'advance_allocations'> & { total: string }, key: string = crypto.randomUUID()): Observable<Invoice> {
    return this.http.post<ApiResponse<Invoice>>(`${this.api}${POS_ENDPOINTS.SUSPENDED_SALES}`, payload, {
      headers: { 'Idempotency-Key': key },
    }).pipe(map((response) => response.data));
  }

  suspended(): Observable<Invoice[]> {
    return this.http.get<ApiCollectionResponse<Invoice>>(`${this.api}${POS_ENDPOINTS.SUSPENDED_SALES}`).pipe(map((response) => response.data ?? []));
  }

  resume(documentId: string): Observable<Invoice> {
    return this.http.post<ApiResponse<Invoice>>(`${this.api}${POS_ENDPOINTS.SUSPENDED_SALES}/${documentId}/resume`, {}).pipe(map((response) => response.data));
  }

  recordPrint(documentId: string, documentKind: 'ticket' | 'ride', paperWidthMm?: 58 | 80): Observable<{ id: string; printed_at: string; print_count: number }> {
    return this.http.post<ApiResponse<{ id: string; printed_at: string; print_count: number }>>(`${this.api}${POS_ENDPOINTS.SALES}/${documentId}/prints`, {
      document_kind: documentKind,
      paper_width_mm: paperWidthMm ?? null,
    }).pipe(map((response) => response.data));
  }

  salesForRefund(cashRegisterId: string, search = ''): Observable<Invoice[]> {
    return this.http.get<ApiCollectionResponse<Invoice>>(`${this.api}${POS_ENDPOINTS.SALES}`, {
      params: { cash_register_id: cashRegisterId, search, limit: 30 },
    }).pipe(map((response) => response.data ?? []));
  }

  refund(documentId: string, payload: Record<string, unknown>, key: string = crypto.randomUUID()): Observable<PosRefund> {
    return this.http.post<ApiResponse<PosRefund>>(`${this.api}${POS_ENDPOINTS.SALES}/${documentId}/refunds`, payload, {
      headers: { 'Idempotency-Key': key },
    }).pipe(map((response) => response.data));
  }

  private idempotencyHeaders(): Record<string, string> {
    return { 'Idempotency-Key': crypto.randomUUID() };
  }

  private money(value: number): string {
    return Number.isFinite(value) ? value.toFixed(2) : '0.00';
  }
}

import { API_TRANSPORT } from '../../../core/http/api-client';
import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, tap } from 'rxjs';
import { EXPENSE_ENDPOINTS } from '../../../core/constants/app.constants';
import { buildHttpParams } from '../../../core/http/http-params.util';
import { BaseApiService } from '../../../core/http/base-api.service';
import { AlertService } from '../../../shared/services/alert.service';
import { ApiData, CostCenter, Expense, ExpenseCategory, ExpenseFilters, ExpenseListResponse, ExpensePayload, ExpenseRecurrence, ExpenseSummaryResponse, ExpenseSummaryTotals } from '../models/expense.models';

@Injectable({
  providedIn: 'root',
})
export class ExpenseService extends BaseApiService {
  private readonly http = inject(API_TRANSPORT);
  private readonly alerts = inject(AlertService);
  private readonly endpoint = `${EXPENSE_ENDPOINTS.EXPENSES}`;

  readonly expenses = signal<Expense[]>([]);
  readonly categories = signal<ExpenseCategory[]>([]);
  readonly costCenters = signal<CostCenter[]>([]);
  readonly recurrences = signal<ExpenseRecurrence[]>([]);
  readonly summary = signal<ExpenseSummaryTotals>({ accrued: 0, paid: 0, balance: 0, overdue: 0 });
  readonly totalRows = signal(0);
  readonly pagination = signal<ExpenseListResponse['meta'] | null>(null);

  list(filters?: ExpenseFilters): Observable<Expense[]> {
    this.isLoading.set(true);
    this.clearMessages();
    return this.http.get<ExpenseListResponse>(this.endpoint, {
      params: buildHttpParams(filters as Record<string, unknown> | undefined),
    }).pipe(
      tap((response) => { this.totalRows.set(response.meta?.total ?? 0); this.pagination.set(response.meta ?? null); }),
      map((response) => response.data ?? []),
      tap((expenses) => this.expenses.set(expenses)),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudieron cargar los gastos.')),
      finalize(() => this.isLoading.set(false)),
    );
  }

  loadSummary(filters?: ExpenseFilters): Observable<ExpenseSummaryTotals> {
    const { per_page: _perPage, page: _page, ...summaryFilters } = filters ?? {};
    return this.http.get<ExpenseSummaryResponse>(`${this.endpoint}/summary`, {
      params: buildHttpParams({ ...summaryFilters, group_by: 'category' }),
    }).pipe(
      map((response) => response.totals),
      tap((totals) => this.summary.set(totals)),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo cargar el resumen de gastos.')),
    );
  }

  create(payload: ExpensePayload, idempotencyKey: string): Observable<Expense> {
    this.isLoading.set(true);
    this.clearMessages();
    return this.http.post<ApiData<Expense>>(this.endpoint, payload, { headers: { 'Idempotency-Key': idempotencyKey } }).pipe(
      map((response) => response.data),
      tap((expense) => { this.expenses.update((current) => [expense, ...current]); this.alerts.success('Gasto registrado.'); }),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo registrar el gasto.')),
      finalize(() => this.isLoading.set(false)),
    );
  }

  pay(id: string, payload: { amount: string; paid_at: string; method: string; reference?: string | null }, idempotencyKey: string): Observable<Expense> {
    return this.http.post<ApiData<Expense>>(`${this.endpoint}/${id}/payments`, payload, { headers: { 'Idempotency-Key': idempotencyKey } }).pipe(
      map((response) => response.data),
      tap((expense) => { this.replaceExpense(expense); this.alerts.success('Pago aplicado al gasto.'); }),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo aplicar el pago.')),
    );
  }

  reversePayment(id: string, paymentId: string, reason: string): Observable<Expense> {
    return this.http.post<ApiData<Expense>>(`${this.endpoint}/${id}/payments/${paymentId}/reverse`, { reason }).pipe(
      map((response) => response.data),
      tap((expense) => { this.replaceExpense(expense); this.alerts.success('Pago reversado.'); }),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo reversar el pago.')),
    );
  }

  cancel(id: string, reason: string): Observable<Expense> {
    return this.http.post<ApiData<Expense>>(`${this.endpoint}/${id}/cancel`, { reason }).pipe(
      map((response) => response.data),
      tap((expense) => { this.replaceExpense(expense); this.alerts.success('Gasto anulado.'); }),
      catchError((error: HttpErrorResponse) => this.handleError(error, 'No se pudo anular el gasto.')),
    );
  }

  uploadAttachment(id: string, file: File): Observable<void> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<ApiData<unknown>>(`${this.endpoint}/${id}/attachments`, form).pipe(
      map(() => undefined),
      catchError((error: HttpErrorResponse) => this.handleError(error, `No se pudo adjuntar ${file.name}.`)),
    );
  }

  downloadAttachment(expenseId: string, attachmentId: string): Observable<Blob> {
    return this.http.get(`${this.endpoint}/${expenseId}/attachments/${attachmentId}`, { responseType: 'blob' });
  }

  loadCategories(): Observable<ExpenseCategory[]> {
    return this.http.get<ApiData<ExpenseCategory[]>>(`${EXPENSE_ENDPOINTS.CATEGORIES}`).pipe(
      map((response) => response.data), tap((rows) => this.categories.set(rows)),
    );
  }

  createCategory(name: string): Observable<ExpenseCategory> {
    return this.http.post<ApiData<ExpenseCategory>>(`${EXPENSE_ENDPOINTS.CATEGORIES}`, { name }).pipe(
      map((response) => response.data),
      tap((row) => this.categories.update((current) => [...current, row].sort((a, b) => a.name.localeCompare(b.name)))),
    );
  }

  loadCostCenters(): Observable<CostCenter[]> {
    return this.http.get<ApiData<CostCenter[]>>(`${EXPENSE_ENDPOINTS.COST_CENTERS}`).pipe(
      map((response) => response.data), tap((rows) => this.costCenters.set(rows)),
    );
  }

  createCostCenter(code: string, name: string): Observable<CostCenter> {
    return this.http.post<ApiData<CostCenter>>(`${EXPENSE_ENDPOINTS.COST_CENTERS}`, { code, name }).pipe(
      map((response) => response.data),
      tap((row) => this.costCenters.update((current) => [...current, row].sort((a, b) => a.code.localeCompare(b.code)))),
    );
  }

  loadRecurrences(): Observable<ExpenseRecurrence[]> {
    return this.http.get<ApiData<ExpenseRecurrence[]>>(`${EXPENSE_ENDPOINTS.RECURRENCES}`).pipe(
      map((response) => response.data), tap((rows) => this.recurrences.set(rows)),
    );
  }

  cancelRecurrence(id: string): Observable<ExpenseRecurrence> {
    return this.http.post<ApiData<ExpenseRecurrence>>(`${EXPENSE_ENDPOINTS.RECURRENCES}/${id}/cancel`, {}).pipe(
      map((response) => response.data),
      tap((row) => this.recurrences.update((current) => current.map((item) => item.id === row.id ? row : item))),
    );
  }

  private replaceExpense(expense: Expense): void {
    this.expenses.update((current) => current.map((item) => item.id === expense.id ? expense : item));
  }
}

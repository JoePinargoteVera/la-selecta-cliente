import { API_TRANSPORT } from '../../../core/http/api-client';
import { HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, shareReplay, tap, throwError } from 'rxjs';
import { REPORTING_ENDPOINTS } from '../../../core/constants/app.constants';
import { AnalyticsReport, DashboardReport, ReportFilters } from '../models/reporting.models';

@Injectable({
  providedIn: 'root',
})
export class Reporting {
  private readonly http = inject(API_TRANSPORT);
  private readonly analyticsState = signal<AnalyticsReport | null>(null);
  private readonly dashboardState = signal<DashboardReport | null>(null);
  private readonly loadingState = signal(false);
  private readonly errorState = signal<string | null>(null);
  private readonly responseCache = new Map<
    string,
    { expiresAt: number; value: Observable<unknown> }
  >();

  readonly analytics = this.analyticsState.asReadonly();
  readonly dashboard = this.dashboardState.asReadonly();
  readonly isLoading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly filterModel = signal<ReportFilters>(this.defaultFilters());

  loadAnalytics(filters: ReportFilters = this.filterModel()): Observable<AnalyticsReport> {
    this.beginRequest();

    return this.cached('analytics', filters, () =>
      this.http
        .get<{ data: AnalyticsReport }>(`${REPORTING_ENDPOINTS.ANALYTICS}`, {
          params: this.params(filters),
        })
        .pipe(
          map((response) => response.data),
          tap((report) => this.analyticsState.set(report)),
          catchError((error) => this.handleError(error)),
          finalize(() => this.loadingState.set(false)),
        ),
    );
  }

  loadDashboard(filters: ReportFilters = this.filterModel()): Observable<DashboardReport> {
    this.beginRequest();

    const scopedFilters = this.dashboardScope(filters);
    return this.cached('dashboard', scopedFilters, () =>
      this.http
        .get<{ data: DashboardReport }>(`${REPORTING_ENDPOINTS.DASHBOARD}`, {
          params: this.params(scopedFilters),
        })
        .pipe(
          map((response) => response.data),
          tap((report) => this.dashboardState.set(report)),
          catchError((error) => this.handleError(error)),
          finalize(() => this.loadingState.set(false)),
        ),
    );
  }

  export(
    format: 'pdf' | 'xlsx',
    view: string,
    filters: ReportFilters = this.filterModel(),
  ): Observable<Blob> {
    return this.http.get(`${REPORTING_ENDPOINTS.ANALYTICS_EXPORT}/${format}`, {
      params: this.params({ ...filters, view } as ReportFilters & { view: string }),
      responseType: 'blob',
    });
  }

  resetFilters(): void {
    this.filterModel.set(this.defaultFilters());
  }

  private defaultFilters(): ReportFilters {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), 1);

    return {
      from: this.localDate(start),
      to: this.localDate(today),
      timezone: 'America/Guayaquil',
      product_id: null,
      product_category_id: null,
      expense_category_id: null,
      customer_id: null,
      supplier_id: null,
      user_id: null,
      warehouse_id: null,
      payment_method: null,
      inactive_days: 60,
    };
  }

  private params(filters: ReportFilters): HttpParams {
    let params = new HttpParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) {
        params = params.set(key, String(value));
      }
    });

    return params;
  }

  private dashboardScope(filters: ReportFilters): ReportFilters {
    return {
      ...filters,
      product_id: null,
      product_category_id: null,
      expense_category_id: null,
      customer_id: null,
      supplier_id: null,
      user_id: null,
      warehouse_id: null,
      payment_method: null,
      inactive_days: 60,
    };
  }

  private beginRequest(): void {
    this.loadingState.set(true);
    this.errorState.set(null);
  }

  private handleError(error: HttpErrorResponse): Observable<never> {
    const message =
      error.error?.message ??
      (error.status === 0
        ? 'No fue posible conectar con el servicio de reportes.'
        : 'No se pudo generar el reporte. Revisa los filtros e inténtalo nuevamente.');
    this.errorState.set(message);

    return throwError(() => error);
  }

  private localDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  private cached<T>(
    kind: string,
    filters: ReportFilters,
    load: () => Observable<T>,
  ): Observable<T> {
    const normalized = Object.entries(filters)
      .filter(([, value]) => value !== '' && value !== null && value !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));
    const key = `${kind}:${JSON.stringify(normalized)}`;
    const cached = this.responseCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      this.loadingState.set(false);
      return cached.value as Observable<T>;
    }

    const value = load().pipe(
      catchError((error) => {
        this.responseCache.delete(key);
        return throwError(() => error);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.responseCache.set(key, { expiresAt: Date.now() + 30_000, value });

    return value;
  }
}

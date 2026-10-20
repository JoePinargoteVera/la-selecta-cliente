import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { Auth } from '../../../auth/service/auth';
import { ReportFilters } from '../../models/reporting.models';
import { Reporting } from '../../services/reporting';
import { reportFixture } from '../../testing/reporting.fixture';

import { Report } from './report';

describe('Report', () => {
  let component: Report;
  let fixture: ComponentFixture<Report>;
  const analytics = reportFixture();
  const filters = signal<ReportFilters>({
    from: '2026-08-01',
    to: '2026-08-21',
    timezone: 'America/Guayaquil',
    product_id: '',
    product_category_id: '',
    expense_category_id: '',
    customer_id: '',
    supplier_id: '',
    user_id: '',
    warehouse_id: '',
    payment_method: '',
    inactive_days: 60,
  });
  const initialFilters = { ...filters() };
  const reporting = {
    analytics: signal(analytics),
    isLoading: signal(false),
    error: signal<string | null>(null),
    filterModel: filters,
    loadAnalytics: vi.fn(() => of(analytics)),
    export: vi.fn(() => of(new Blob(['fixture']))),
  };

  beforeEach(async () => {
    reporting.loadAnalytics.mockClear();
    reporting.export.mockClear();
    filters.set({ ...initialFilters });
    reporting.analytics.set(analytics);
    await TestBed.configureTestingModule({
      imports: [Report],
      providers: [
        provideRouter([]),
        { provide: Reporting, useValue: reporting },
        { provide: Auth, useValue: { hasPermission: vi.fn(() => true) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Report);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders the comparable ledger and changes analytical view', async () => {
    expect(reporting.loadAnalytics).toHaveBeenCalledOnce();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Vendido');
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('[role="listitem"]')
        ?.getAttribute('aria-label'),
    ).toContain('vendido');

    component.activeView.set('profitability');
    fixture.detectChanges();
    await fixture.whenStable();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Puente de rentabilidad');
    expect(text).toContain('Ingreso neto');
    expect(text).toContain('Costo de ventas');
  });

  it('supports arrow navigation across report tabs', () => {
    const salesTab = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '#report-tab-sales',
    );
    salesTab?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();

    expect(component.activeView()).toBe('products');
    expect(document.activeElement?.id).toBe('report-tab-products');
  });

  it('supports vertical keyboard navigation and wraps across the report directory', () => {
    const root = fixture.nativeElement as HTMLElement;
    root
      .querySelector('#report-tab-sales')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    fixture.detectChanges();
    expect(component.activeView()).toBe('team');
    expect(document.activeElement?.id).toBe('report-tab-team');

    root
      .querySelector('#report-tab-team')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    expect(component.activeView()).toBe('sales');
    expect(root.querySelector('[role="tablist"]')?.getAttribute('aria-orientation')).toBe(
      'vertical',
    );
  });

  it('shows previous-period comparisons only when comparison is enabled', () => {
    component.setComparisonEnabled(false);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.headline-strip')?.textContent).not.toContain('vs período anterior');
    expect(root.querySelector('.period-context')?.textContent).not.toContain('vs.');

    component.setComparisonEnabled(true);
    fixture.detectChanges();
    expect(root.querySelector('.headline-strip')?.textContent).toContain('vs período anterior');
    expect(root.querySelector('.period-context')?.textContent).toContain('vs.');
    component.setComparisonEnabled(false);
  });

  it('keeps comparison opt-in throughout the detail views and retains estimation labels', () => {
    const root = fixture.nativeElement as HTMLElement;
    component.setComparisonEnabled(false);
    component.activeView.set('products');
    fixture.detectChanges();
    expect(root.querySelector('[data-label="Variación"]')).toBeNull();
    expect(root.textContent).not.toContain('mass');
    expect(root.textContent).not.toContain('count');
    component.activeView.set('expenses');
    fixture.detectChanges();
    expect(root.querySelector('.category-ledger')?.textContent).not.toContain('vs anterior');
    component.activeView.set('profitability');
    fixture.detectChanges();
    expect(root.querySelector('.profit-bridge')?.textContent).not.toContain('vs período anterior');

    reporting.analytics.set({
      ...analytics,
      summary: {
        ...analytics.summary,
        gross_profit: { ...analytics.summary.gross_profit, kind: 'management_estimate' },
      },
    });
    component.setComparisonEnabled(true);
    fixture.detectChanges();
    expect(root.querySelector('.headline-strip')?.textContent).toContain('Estimación gerencial');
    expect(root.querySelector('.headline-strip')?.textContent).toContain('vs período anterior');
  });

  it('offers filters matching the report scope and labels the payment responsibility', () => {
    const root = fixture.nativeElement as HTMLElement;
    component.selectView('customers');
    fixture.detectChanges();
    expect(root.querySelector('#report-product')).toBeNull();
    expect(root.querySelector('#report-customer')).not.toBeNull();
    component.selectView('products');
    fixture.detectChanges();
    expect(root.querySelector('#report-user')).not.toBeNull();
    component.selectView('payments');
    fixture.detectChanges();
    expect(root.querySelector('label[for="report-user"]')?.textContent).toContain(
      'Responsable del cobro',
    );
  });

  it('blocks export for pending or invalid filters, including direct method calls', () => {
    expect(component.canPrepareExport()).toBe(true);
    filters.update((value) => ({ ...value, from: '2026-08-02' }));
    fixture.detectChanges();
    expect(component.canPrepareExport()).toBe(false);
    component.prepareExport('pdf');
    filters.update((value) => ({ ...value, from: '2027-01-01' }));
    fixture.detectChanges();
    component.prepareExport('xlsx');
    expect(reporting.export).not.toHaveBeenCalled();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '.export-actions > button',
      )?.disabled,
    ).toBe(true);
  });

  it('uses the same frozen filters for the export request and filename', () => {
    const response = new Subject<Blob>();
    reporting.export.mockReturnValueOnce(response.asObservable());
    const selected = { ...filters() };
    component.prepareExport('pdf');
    filters.update((value) => ({ ...value, from: '2026-08-02' }));
    component.activeView.set('products');
    response.next(new Blob(['fixture']));
    response.complete();
    expect(reporting.export).toHaveBeenCalledWith('pdf', 'sales', selected);
    expect(component.preparedExport()?.file.name).toBe('reporte-sales-2026-08-01-2026-08-21.pdf');
  });

  it('reloads combined filters automatically and prevents invalid date requests', async () => {
    filters.update((value) => ({ ...value, customer_id: 'customer-1', payment_method: 'cash' }));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 260));
    await fixture.whenStable();
    expect(reporting.loadAnalytics).toHaveBeenLastCalledWith(
      expect.objectContaining({ customer_id: 'customer-1', payment_method: 'cash' }),
    );
    const count = reporting.loadAnalytics.mock.calls.length;
    filters.update((value) => ({ ...value, from: '2027-01-01' }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(reporting.loadAnalytics.mock.calls.length).toBe(count);
    filters.update((value) => ({
      ...value,
      from: '2026-08-01',
      customer_id: '',
      payment_method: '',
    }));
  });

  it('sends only the final request when combination filters change quickly', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    try {
      const initialCalls = reporting.loadAnalytics.mock.calls.length;
      filters.update((value) => ({ ...value, customer_id: 'customer-1' }));
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(30);
      filters.update((value) => ({ ...value, payment_method: 'cash' }));
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(280);
      expect(reporting.loadAnalytics.mock.calls.length).toBe(initialCalls + 1);
      expect(reporting.loadAnalytics).toHaveBeenLastCalledWith(
        expect.objectContaining({
          customer_id: 'customer-1',
          payment_method: 'cash',
        }),
      );
      filters.update((value) => ({ ...value, customer_id: null, payment_method: null }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('fits a long date range into twelve chart intervals without losing totals', () => {
    const series = Array.from({ length: 365 }, (_, index) => ({
      ...analytics.series[0],
      date: new Date(Date.UTC(2025, 0, index + 1)).toISOString().slice(0, 10),
      sales: index + 1,
      collected: index / 2,
      expenses: 1,
    }));
    reporting.analytics.set({ ...analytics, series });
    fixture.detectChanges();

    expect(component.chartSeries().length).toBeLessThanOrEqual(12);
    expect(component.chartSeries().reduce((sum, point) => sum + point.sales, 0)).toBe(
      series.reduce((sum, point) => sum + point.sales, 0),
    );
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Monto (USD)');
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('ng-select').length,
    ).toBeGreaterThan(0);
  });

  it('uses sales categories for the pie and renders the sales trend', () => {
    expect(component.salesPieItems()).toEqual([{ name: 'General', value: 120 }]);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-category-pie-chart')).not.toBeNull();
    expect(root.querySelector('app-sales-line-chart path.line.sales')).not.toBeNull();
    expect(root.querySelector('.chart-axis-label')?.textContent).toContain('Monto (USD)');
  });

  it('uses each report metric for the additional charts', async () => {
    component.activeView.set('expenses');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.expenseLineSeries()[0].sales).toBe(analytics.series[0].expenses);
    expect(component.expensePieItems()).toEqual([{ name: 'Servicios', value: 30 }]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Evolución de gastos');

    component.activeView.set('payments');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.paymentLineSeries()[0].sales).toBe(analytics.series[0].collected);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Cobros por método');

    component.activeView.set('profitability');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.profitabilityLineSeries()[0]).toMatchObject({ sales: 120, collected: 68 });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Ingreso neto y costo de ventas',
    );
  });

  it('weights product price and unit cost by sold units', () => {
    filters.update((value) => ({ ...value, product_id: 'product-1' }));
    reporting.analytics.set({
      ...analytics,
      details: {
        taxes: [],
        expense_history: [],
        expenses_by_supplier: [],
        customer_payments: [],
        product_history: [
          { date: '2026-08-01', units: 1, price: 10, unit_cost: 6, revenue: 10, cost: 6 },
          { date: '2026-08-02', units: 3, price: 20, unit_cost: 12, revenue: 60, cost: 36 },
          ...Array.from({ length: 11 }, (_, index) => ({
            date: `2026-08-${String(index + 3).padStart(2, '0')}`,
            units: 1,
            price: 20,
            unit_cost: 12,
            revenue: 20,
            cost: 12,
          })),
        ],
      },
    });
    component.activeView.set('products');
    fixture.detectChanges();
    expect(component.productPriceSeries()).toHaveLength(7);
    expect(component.productPriceSeries()[0]).toMatchObject({ sales: 17.5, collected: 10.5 });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Precio y costo unitario del producto',
    );
    filters.update((value) => ({ ...value, product_id: null }));
  });
});

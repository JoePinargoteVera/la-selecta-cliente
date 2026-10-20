import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Auth } from '../../../auth/service/auth';
import { ReportFilters } from '../../../reports/models/reporting.models';
import { Reporting } from '../../../reports/services/reporting';
import { reportFixture } from '../../../reports/testing/reporting.fixture';

import { Dashboard } from './dashboard';

describe('Dashboard', () => {
  let component: Dashboard;
  let fixture: ComponentFixture<Dashboard>;
  const analytics = reportFixture();
  const dashboard = {
    ...analytics,
    chart_data: {
      period: { from: '2026-08-15', to: '2026-08-21', days: 7 },
      series: analytics.series,
      sales_by_category: analytics.rankings.sales_by_category,
    },
    highlights: {
      products: analytics.rankings.products,
      customers: analytics.rankings.customers,
      expense_categories: analytics.rankings.expense_categories,
    },
  };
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
  const reporting = {
    dashboard: signal(dashboard),
    isLoading: signal(false),
    error: signal<string | null>(null),
    filterModel: filters,
    loadDashboard: vi.fn(() => of(dashboard)),
  };

  beforeEach(async () => {
    reporting.loadDashboard.mockClear();
    await TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [
        provideRouter([]),
        { provide: Reporting, useValue: reporting },
        { provide: Auth, useValue: { hasPermission: vi.fn(() => true) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Dashboard);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('uses today without changing the report filters or exposing date controls', () => {
    const request = reporting.loadDashboard.mock.calls[0] as unknown as [ReportFilters];
    expect(request[0].from).toBe(request[0].to);
    expect(request[0].comparison).toBe('previous');
    expect(filters().from).toBe('2026-08-01');
    expect((fixture.nativeElement as HTMLElement).querySelector('input[type="date"]')).toBeNull();
  });

  it('loads and renders financial and management metrics separately', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    const day = (fixture.nativeElement as HTMLElement).querySelector('[role="listitem"]');
    expect(reporting.loadDashboard).toHaveBeenCalledOnce();
    expect(text).toContain('Vendido');
    expect(text).toContain('Resultado operativo estimado');
    expect(text).toContain('Estimación gerencial');
    expect(day?.getAttribute('aria-label')).toContain('vendido');
  });

  it('renders a 7-day sales trend and sales category pie separately from today metrics', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(component.trendSeries()[0].sales).toBe(138);
    expect(component.salesPieItems()).toEqual([{ name: 'General', value: 120 }]);
    expect(root.querySelector('app-sales-line-chart path.line.sales')).not.toBeNull();
    expect(root.querySelector('app-category-pie-chart .pie')).not.toBeNull();
  });
});

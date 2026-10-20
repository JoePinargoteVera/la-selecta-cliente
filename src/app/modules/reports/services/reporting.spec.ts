import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_API, REPORTING_ENDPOINTS } from '../../../core/constants/app.constants';
import { ReportFilters } from '../models/reporting.models';
import { reportFixture } from '../testing/reporting.fixture';
import { Reporting } from './reporting';

describe('Reporting', () => {
  let service: Reporting;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(Reporting);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('starts optional combination filters empty so their placeholders are visible', () => {
    expect(service.filterModel().product_id).toBeNull();
    expect(service.filterModel().product_category_id).toBeNull();
    expect(service.filterModel().payment_method).toBeNull();
  });

  it('serializes active filters and stores the analytics response', () => {
    const filters: ReportFilters = {
      ...service.filterModel(),
      from: '2026-08-01',
      to: '2026-08-21',
      customer_id: 'customer-1',
      product_id: '',
    };

    service.loadAnalytics(filters).subscribe();

    const request = http.expectOne(
      (candidate) => candidate.url === `${APP_API.BASE_URL}${REPORTING_ENDPOINTS.ANALYTICS}`,
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('customer_id')).toBe('customer-1');
    expect(request.request.params.get('from')).toBe('2026-08-01');
    expect(request.request.params.has('product_id')).toBe(false);
    request.flush({ data: reportFixture() });

    expect(service.analytics()?.summary.sales.value).toBe(138);
    expect(service.isLoading()).toBe(false);
    expect(service.error()).toBeNull();
  });

  it('uses the compact dashboard endpoint without replacing analytics state', () => {
    service.loadDashboard({ ...service.filterModel(), customer_id: 'hidden-filter' }).subscribe();

    const request = http.expectOne(
      (candidate) => candidate.url === `${APP_API.BASE_URL}${REPORTING_ENDPOINTS.DASHBOARD}`,
    );
    expect(request.request.params.has('customer_id')).toBe(false);
    request.flush({ data: reportFixture() });

    expect(service.dashboard()?.summary.operating_result.value).toBe(22);
    expect(service.analytics()).toBeNull();
  });

  it('reuses the same dashboard response during the short navigation cache window', () => {
    const filters = service.filterModel();
    const first: unknown[] = [];
    const second: unknown[] = [];

    service.loadDashboard(filters).subscribe((report) => first.push(report));
    const request = http.expectOne(
      (candidate) => candidate.url === `${APP_API.BASE_URL}${REPORTING_ENDPOINTS.DASHBOARD}`,
    );
    request.flush({ data: reportFixture() });

    service.loadDashboard({ ...filters }).subscribe((report) => second.push(report));
    http.expectNone(
      (candidate) => candidate.url === `${APP_API.BASE_URL}${REPORTING_ENDPOINTS.DASHBOARD}`,
    );

    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(service.isLoading()).toBe(false);
  });

  it('exposes the backend error and releases loading state', () => {
    service.loadAnalytics().subscribe({ error: () => undefined });
    const request = http.expectOne(
      (candidate) => candidate.url === `${APP_API.BASE_URL}${REPORTING_ENDPOINTS.ANALYTICS}`,
    );

    request.flush(
      { message: 'El período no puede superar 366 días.' },
      { status: 422, statusText: 'Invalid' },
    );

    expect(service.error()).toBe('El período no puede superar 366 días.');
    expect(service.isLoading()).toBe(false);
  });
});

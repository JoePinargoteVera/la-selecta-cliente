import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AlertService } from '../../../shared/services/alert.service';
import { ReceivableService } from './receivable';

describe('ReceivableService', () => {
  let service: ReceivableService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AlertService, useValue: { success: vi.fn() } },
      ],
    });
    service = TestBed.inject(ReceivableService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the aging report into signal state', () => {
    service.loadReport('2026-08-20').subscribe();
    const request = http.expectOne((item) => item.url.endsWith('/receivables/aging'));
    expect(request.request.params.get('as_of')).toBe('2026-08-20');
    request.flush({ data: {
      as_of: '2026-08-20', currency: 'USD', receivables: [], credits: [],
      totals: { current: 10, days_1_30: 0, days_31_60: 0, days_61_90: 0, days_91_plus: 0, outstanding: 10, unapplied_credits: 0 },
    } });
    expect(service.report()?.totals.outstanding).toBe(10);
  });

  it('sends the idempotency key when collecting mixed payments', () => {
    service.collect({
      partner_id: 'partner-1', currency: 'USD', payment_date: '2026-08-20', allow_unapplied: false,
      payments: [{ method: 'cash', amount: 30 }, { method: 'card', amount: 20 }],
      allocations: [{ receivable_id: 'receivable-1', amount: 50 }],
    }, 'collection-key-001').subscribe();
    const request = http.expectOne((item) => item.url.endsWith('/payments'));
    expect(request.request.headers.get('Idempotency-Key')).toBe('collection-key-001');
    expect(request.request.body.payments).toHaveLength(2);
    request.flush({ message: 'ok', batch_id: 'batch-1', data: [] });
  });
});

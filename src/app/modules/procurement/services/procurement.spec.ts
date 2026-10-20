import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AlertService } from '../../../shared/services/alert.service';
import { ProcurementService } from './procurement';

describe('ProcurementService', () => {
  let service: ProcurementService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AlertService, useValue: { success: vi.fn() } },
      ],
    });
    service = TestBed.inject(ProcurementService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads payable aging into signal state', () => {
    service.loadAging().subscribe();
    const request = http.expectOne((item) => item.url.endsWith('/payables/aging'));
    request.flush({
      data: {
        as_of: '2026-08-20',
        totals: { outstanding: 80, overdue: 20, open_count: 2 },
        buckets: { current: 60, days_1_30: 20, days_31_60: 0, days_61_90: 0, days_91_plus: 0 },
        payables: [],
      },
    });
    expect(service.aging()?.totals.outstanding).toBe(80);
  });

  it('sends idempotency key for an outgoing supplier payment', () => {
    service
      .pay(
        {
          partner_id: 'supplier-1',
          payment_date: '2026-08-20',
          allow_unapplied: false,
          payments: [{ method: 'transfer', amount: 40 }],
          allocations: [{ payable_id: 'payable-1', amount: 40 }],
        },
        'outgoing-key-001',
      )
      .subscribe();
    const request = http.expectOne((item) => item.url.endsWith('/outgoing-payments'));
    expect(request.request.headers.get('Idempotency-Key')).toBe('outgoing-key-001');
    expect(request.request.body.allocations[0].payable_id).toBe('payable-1');
    request.flush({ data: [] });
  });
});

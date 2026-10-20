import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_API } from '../../../core/constants/app.constants';
import { ExpensePayload } from '../models/expense.models';
import { ExpenseService } from './expense';

describe('ExpenseService', () => {
  let service: ExpenseService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ExpenseService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends an idempotency key and stores the created expense', () => {
    const payload: ExpensePayload = {
      expense_category_id: 'category-1', description: 'Internet', expense_date: '2026-08-20',
      currency: 'USD', subtotal: '100.00', tax_total: '15.00',
    };

    service.create(payload, 'expense-key-001').subscribe();

    const request = http.expectOne(`${APP_API.BASE_URL}/expenses`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe('expense-key-001');
    request.flush({ data: expenseFixture() });
    expect(service.expenses()).toHaveLength(1);
  });

  it('uses backend totals for the complete filtered ledger', () => {
    service.loadSummary({ category_id: 'category-1', per_page: 100 }).subscribe();

    const request = http.expectOne((candidate) => candidate.url === `${APP_API.BASE_URL}/expenses/summary`);
    expect(request.request.params.get('category_id')).toBe('category-1');
    expect(request.request.params.has('per_page')).toBe(false);
    request.flush({ data: [], totals: { accrued: 300, paid: 125, balance: 175, overdue: 75 } });

    expect(service.summary()).toEqual({ accrued: 300, paid: 125, balance: 175, overdue: 75 });
  });
});

function expenseFixture() {
  return {
    id: 'expense-1', company_id: 'company-1', expense_category_id: 'category-1', description: 'Internet',
    expense_date: '2026-08-20', currency: 'USD', subtotal: 100, tax_total: 15, total: 115,
    paid_amount: 0, balance: 115, status: 'pending' as const, payments: [], attachments: [],
  };
}

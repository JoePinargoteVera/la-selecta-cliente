import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { AlertService } from '../../../../shared/services/alert.service';
import { Auth } from '../../../auth/service/auth';
import { CustomerService } from '../../../customers/services/customer';
import { Expense } from '../../models/expense.models';
import { ExpenseService } from '../../services/expense';

import { Expenses } from './expenses';

describe('Expenses', () => {
  let component: Expenses;
  let fixture: ComponentFixture<Expenses>;
  const expenses = signal<Expense[]>([]);
  const expenseService = {
    expenses,
    categories: signal([]),
    costCenters: signal([]),
    recurrences: signal([]),
    summary: signal({ accrued: 115, paid: 20, balance: 95, overdue: 95 }),
    totalRows: signal(1),
    pagination: signal(null),
    isLoading: signal(false),
    error: signal<string | null>(null),
    list: vi.fn(() => of([])),
    loadSummary: vi.fn(() => of({ accrued: 115, paid: 20, balance: 95, overdue: 95 })),
    loadCategories: vi.fn(() => of([])),
    loadCostCenters: vi.fn(() => of([])),
    loadRecurrences: vi.fn(() => of([])),
    create: vi.fn(), pay: vi.fn(), reversePayment: vi.fn(), cancel: vi.fn(), uploadAttachment: vi.fn(),
    downloadAttachment: vi.fn(), createCategory: vi.fn(), createCostCenter: vi.fn(), cancelRecurrence: vi.fn(),
  };
  const customerService = { partners: signal([]), list: vi.fn(() => of([])) };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Expenses],
      providers: [
        { provide: ExpenseService, useValue: expenseService },
        { provide: CustomerService, useValue: customerService },
        { provide: Auth, useValue: { hasPermission: () => true } },
        { provide: AlertService, useValue: { warning: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Expenses);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders the ledger relationship and an overdue expense', async () => {
    expenses.set([expenseFixture()]);
    await fixture.whenStable();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Devengado');
    expect(text).toContain('Saldo abierto');
    expect(text).toContain('Arriendo vencido');
    expect(text).toContain('Vencido');
  });

  it('opens the inline expense editor', async () => {
    component.openEditor();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Nuevo gasto');
  });
});

function expenseFixture(): Expense {
  return {
    id: 'expense-1', company_id: 'company-1', expense_category_id: 'category-1', description: 'Arriendo vencido',
    expense_date: '2026-08-01', due_date: '2026-08-10', currency: 'USD', subtotal: 100, tax_total: 15,
    total: 115, paid_amount: 20, balance: 95, status: 'overdue', payments: [], attachments: [],
    category: { id: 'category-1', name: 'Arriendo' }, partner: null, cost_center: null,
  };
}

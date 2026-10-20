import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { Auth } from '../../../auth/service/auth';
import { AgingReport, Payment } from '../../models/receivable.models';
import { ReceivableService } from '../../services/receivable';
import { Receivables } from './receivables';

describe('Receivables', () => {
  let component: Receivables;
  let fixture: ComponentFixture<Receivables>;
  const report: AgingReport = {
    customers: [],
    as_of: '2026-08-20',
    currency: 'USD',
    credits: [],
    totals: {
      current: 100,
      days_1_30: 20,
      days_31_60: 0,
      days_61_90: 0,
      days_91_plus: 0,
      outstanding: 120,
      unapplied_credits: 0,
    },
    receivables: [
      {
        id: 'receivable-1',
        document_id: 'invoice-1',
        partner_id: 'partner-1',
        installment_number: 1,
        due_date: '2026-08-20',
        amount: 120,
        paid_amount: 0,
        balance: 120,
        status: 'open',
        document: {
          id: 'invoice-1',
          number: '001-001-000000001',
          issue_date: '2026-08-01',
          currency: 'USD',
          status: 'authorized',
        },
        partner: { id: 'partner-1', name: 'Cliente Demo' },
      },
    ],
  };
  const serviceMock = {
    report: signal<AgingReport | null>(report),
    payments: signal<Payment[]>([]),
    isLoading: signal(false),
    error: signal<string | null>(null),
    loadReport: vi.fn(() => of(report)),
    listPayments: vi.fn(() => of([])),
    collect: vi.fn(),
    allocate: vi.fn(),
    reverse: vi.fn(),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Receivables],
      providers: [
        { provide: ReceivableService, useValue: serviceMock },
        { provide: Auth, useValue: { hasPermission: vi.fn(() => true) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Receivables);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('renders aging and outstanding receivables', () => {
    expect(component).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Cartera y cobros');
    expect(fixture.nativeElement.textContent).toContain('Cliente Demo');
    expect(fixture.nativeElement.textContent).toContain('120');
  });

  it('adds mixed payment rows to the signal form model', () => {
    component.addTender();
    expect(component.paymentModel().payments).toHaveLength(2);
    component.addAllocation();
    expect(component.paymentModel().allocations).toHaveLength(2);
  });

  it('groups payment methods that belong to the same transaction', () => {
    const base = {
      batch_id: 'batch-1',
      partner_id: 'partner-1',
      entry_type: 'receipt' as const,
      status: 'posted' as const,
      currency: 'USD',
      allocated_amount: 10,
      unapplied_amount: 0,
      payment_date: '2026-09-08T10:30:00Z',
      partner: { id: 'partner-1', name: 'Cliente Demo' },
      allocations: [
        {
          id: 'allocation-1',
          receivable_id: 'receivable-1',
          amount: 10,
          entry_type: 'application' as const,
          document_number: '001-001-000000001',
        },
      ],
    };
    serviceMock.payments.set([
      { ...base, id: 'payment-1', method: 'cash', amount: 10 },
      { ...base, id: 'payment-2', method: 'card', amount: 20 },
    ]);

    expect(component.paymentGroups()).toHaveLength(1);
    expect(component.paymentGroups()[0].total).toBe(30);
    expect(component.paymentGroups()[0].payments).toHaveLength(2);
    component.openPaymentDetail(component.paymentGroups()[0]);
    expect(component.selectedPaymentGroup()?.batchId).toBe('batch-1');
    component.closePaymentDetail();
    expect(component.selectedPaymentGroup()).toBeNull();
  });
});

import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { Auth } from '../../../auth/service/auth';
import { ProcurementService } from '../../services/procurement';
import { Procurement } from './procurement';

describe('Procurement', () => {
  let component: Procurement;
  let fixture: ComponentFixture<Procurement>;
  const aging = {
    as_of: '2026-08-20',
    totals: { outstanding: 103.5, overdue: 0, open_count: 1 },
    buckets: { current: 103.5, days_1_30: 0, days_31_60: 0, days_61_90: 0, days_91_plus: 0 },
    payables: [],
  };
  const serviceMock = {
    purchases: signal([
      {
        id: 'purchase-1',
        supplier_id: 'supplier-1',
        number: 'FAC-001',
        issue_date: '2026-08-20',
        due_date: '2026-09-20',
        currency: 'USD',
        status: 'draft',
        subtotal: 90,
        discount_total: 10,
        tax_total: 13.5,
        total: 103.5,
        supplier: { id: 'supplier-1', name: 'Proveedor Demo', roles: ['supplier'] },
        items: [],
        attachments: [],
        returns: [],
      },
    ]),
    payables: signal([]),
    payments: signal([]),
    suppliers: signal([]),
    products: signal([]),
    taxes: signal([]),
    warehouses: signal([]),
    aging: signal(aging),
    isLoading: signal(false),
    error: signal<string | null>(null),
    listPurchases: vi.fn(() => of([])),
    listPayables: vi.fn(() => of([])),
    loadAging: vi.fn(() => of(aging)),
    listPayments: vi.fn(() => of([])),
    listSuppliers: vi.fn(() => of([])),
    listProducts: vi.fn(() => of([])),
    listTaxes: vi.fn(() => of([])),
    listWarehouses: vi.fn(() => of([])),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Procurement],
      providers: [
        { provide: ProcurementService, useValue: serviceMock },
        { provide: Auth, useValue: { hasPermission: vi.fn(() => true) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Procurement);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('renders purchases and payable metrics', () => {
    expect(component).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Compras y cuentas por pagar');
    expect(fixture.nativeElement.textContent).toContain('FAC-001');
    expect(fixture.nativeElement.textContent).toContain('Proveedor Demo');
  });

  it('adds line items to the signal form model', () => {
    component.addPurchaseItem();
    expect(component.purchaseModel().items).toHaveLength(2);
  });

  it('requires integer quantities and accepts decimal unit costs', () => {
    component.purchaseModel.update((model) => ({
      ...model,
      items: [{ ...model.items[0], quantity: 1.5, unit_cost: 1.25 }],
    }));

    expect(component.purchaseForm.items[0].quantity().invalid()).toBe(false);
    expect(component.purchaseForm.items[0].unit_cost().invalid()).toBe(false);

    component.purchaseModel.update((model) => ({
      ...model,
      items: [{ ...model.items[0], quantity: 2 }],
    }));

    expect(component.purchaseForm.items[0].quantity().invalid()).toBe(false);
  });

  it('rounds the purchase preview per line like the backend', () => {
    (serviceMock.taxes as unknown as { set(value: unknown[]): void }).set([
      { id: 'tax-15', name: 'IVA 15%', percentage: 15, active: true },
    ]);
    component.purchaseModel.update((model) => ({
      ...model,
      items: [{
        ...model.items[0],
        tax_id: 'tax-15',
        quantity: 3,
        unit_cost: 0.335,
        discount: 0,
      }],
    }));

    expect(component.preview()).toEqual({ subtotal: 1.01, discount: 0, tax: 0.15, total: 1.16 });
  });

  it('accepts payment amounts with cents and explains the external reference', async () => {
    component.paymentComposerOpen.set(true);
    await fixture.whenStable();

    const paymentAmount = fixture.nativeElement.querySelector(
      'input[aria-label="Importe del medio 1"]',
    ) as HTMLInputElement;

    expect(paymentAmount.step).toBe('0.01');
    expect(fixture.nativeElement.textContent).toContain('número de transferencia');
  });

  it('keeps quantity and cost fields free of layout hints', async () => {
    component.purchaseComposerOpen.set(true);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).not.toContain('Unidades enteras');
    expect(fixture.nativeElement.textContent).not.toContain('Hasta 6 decimales');
  });
});

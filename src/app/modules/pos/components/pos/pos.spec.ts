import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, Subject } from 'rxjs';
import { Auth } from '../../../auth/service/auth';
import { CustomerService } from '../../../customers/services/customer';
import { InvoiceService } from '../../../invoices/services/invoice.service';
import { InvoicePreview } from '../../../invoices/models/invoice.models';
import { ProductService } from '../../../products/services/product.service';
import { PosSalePayload, PosSetup } from '../../models/pos.models';
import { PosService } from '../../services/pos.service';
import { Pos } from './pos';

describe('Pos', () => {
  let fixture: ComponentFixture<Pos>;
  let component: Pos;

  const session = {
    id: 'session-1',
    cash_register_id: 'register-1',
    user_id: 'user-1',
    status: 'open' as const,
    opening_amount: '20.00',
    opened_at: '2026-09-07T10:00:00Z',
    register: {
      id: 'register-1',
      code: 'C01',
      name: 'Caja principal',
      warehouse_id: 'warehouse-1',
      active: true,
    },
  };
  const setup: PosSetup = {
    session,
    allow_credit_sales: false,
    payment_methods: [
      {
        id: 'cash-1',
        name: 'Efectivo',
        type: 'cash',
        affects_cash: true,
        requires_reference: false,
      },
    ],
    payment_terms: [],
    taxes: [{ id: 'tax-15', name: 'IVA 15%', percentage: 15, sri_code: '4' }],
    permissions: [],
  };
  const posService = {
    setup: vi.fn(() => of(setup)),
    todayPromotions: vi.fn(() => of({ enabled: true, promotions: [] })),
    preview: vi.fn((_items: PosSalePayload['items'], _partnerId: string | null): Observable<InvoicePreview & { promotions: Array<{ line: number; name: string; amount: number }> }> => of({
      currency: 'USD', rounding: 'HALF_UP_PER_LINE', gross_subtotal: '10.00',
      discount_total: '0.00', subtotal: '10.00', tax_total: '0.00', total: '10.00',
      taxes: [], lines: [], promotions: [],
    })),
    customerCredits: vi.fn(() => of({ total: 0, credits: [] })),
    registers: vi.fn(() => of([session.register])),
    suspended: vi.fn(() => of([])),
  };
  const productService = { search: vi.fn(() => of([])), findByBarcode: vi.fn() };
  const customerService = { list: vi.fn(() => of([])), create: vi.fn() };
  const invoiceService = { preview: vi.fn(() => of(null)) };
  const auth = {
    hasPermission: vi.fn(() => true),
    hasAnyPermission: vi.fn(() => true),
  };

  beforeEach(async () => {
    posService.preview.mockClear();
    setup.allow_credit_sales = false;
    setup.payment_terms.splice(0);
    setup.payment_methods.splice(1);
    await TestBed.configureTestingModule({
      imports: [Pos],
      providers: [
        { provide: PosService, useValue: posService },
        { provide: ProductService, useValue: productService },
        { provide: CustomerService, useValue: customerService },
        { provide: InvoiceService, useValue: invoiceService },
        { provide: Auth, useValue: auth },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Pos);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows the promotion benefit and the applied saving in the POS', () => {
    component.promotions.set([{
      id: 'promotion-1', name: 'Oferta de café', kind: 'percent', value: '10',
      starts_at: '2026-09-01T00:00:00-05:00', ends_at: '2026-09-30T23:59:00-05:00',
      product_id: null, category_id: null, scope: 'all', buy_quantity: null,
      get_quantity: null, active_now: true,
    }]);
    component.promotionsOpen.set(true);
    const product = {
      id: 'search-promo', company_id: 'company-1', name: 'Producto en oferta',
      type: 'product' as const, active: true, price: '10.00', track_inventory: false,
    };
    component.productResults.set([product]);
    component.productOptionsOpen.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('10% de descuento');
    expect(fixture.nativeElement.textContent).toContain('Vigente ahora');
    expect(component.productPromotionalPrice(product)?.amount).toBe(9);
    expect((fixture.nativeElement.querySelector('.pos-product-table') as HTMLElement).textContent).toContain('$9.00');

    component.addProduct(product);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Precio final');
    expect(fixture.nativeElement.textContent).toContain('$9.00 por unidad');

    component.promotions.set([]);
    component.promotionsEnabled.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Promociones pausadas');
  });

  it('calculates the promotion immediately, displays the full line discount and accepts server correction', async () => {
    const response = new Subject<InvoicePreview & { promotions: Array<{ line: number; name: string; amount: number }> }>();
    posService.preview.mockReturnValueOnce(response.asObservable());
    component.promotions.set([{
      id: 'promotion-1', name: 'Oferta', kind: 'percent', value: '20',
      starts_at: '2026-09-01T00:00:00-05:00', ends_at: '2026-09-30T23:59:00-05:00',
      product_id: 'product-promo', category_id: null, scope: 'product',
      buy_quantity: null, get_quantity: null, active_now: true,
    }]);
    component.addProduct({
      id: 'product-promo', company_id: 'company-1', name: 'Artículo',
      type: 'product', active: true, price: '10.00', track_inventory: false,
    });
    expect(component.cart()[0].promotion_discount).toBe(2);
    expect(component.total()).toBe(8);
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('input[aria-label="Descuento de Artículo"]') as HTMLInputElement).value).toBe('2');

    component.updateLine(0, 'discount', { target: { value: '3' } } as unknown as Event);
    expect(component.cart()[0].discount).toBe(1);
    expect(component.cart()[0].promotion_discount).toBe(2);
    expect(component.total()).toBe(7);

    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(posService.preview).toHaveBeenCalled();
    expect(posService.preview.mock.calls.at(-1)?.[0][0].discount).toBe('1.00');
    response.next({
      currency: 'USD', rounding: 'HALF_UP_PER_LINE', gross_subtotal: '10.00',
      discount_total: '2.50', subtotal: '7.50', tax_total: '0.00', total: '7.50',
      taxes: [], lines: [], promotions: [{ line: 0, name: 'Oferta confirmada', amount: 1.5 }],
    });
    expect(component.cart()[0].promotion_discount).toBe(1.5);
    expect(component.total()).toBe(7.5);
    expect(component.lineDiscountedUnitPrice(component.cart()[0])).toBe(7.5);
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('input[aria-label="Descuento de Artículo"]') as HTMLInputElement).value).toBe('2.5');
  });

  it('increments the same line when a barcode is scanned repeatedly', () => {
    const product = {
      id: 'product-1',
      company_id: 'company-1',
      name: 'Café',
      barcode: '123',
      type: 'product' as const,
      active: true,
      price: '2.50',
      available_stock: '8',
      track_inventory: true,
    };
    component.addProduct(product);
    component.addProduct(product);
    expect(component.cart()).toHaveLength(1);
    expect(component.cart()[0].quantity).toBe(2);
  });

  it('edits service prices in the POS and keeps physical product prices locked', () => {
    component.addProduct({
      id: 'service-1',
      company_id: 'company-1',
      name: 'Contrato',
      type: 'service',
      active: true,
      price: '10.00',
      tax_included: true,
    });
    component.addProduct({
      id: 'physical-1',
      company_id: 'company-1',
      name: 'Equipo',
      type: 'product',
      active: true,
      price: '20.00',
      track_inventory: false,
    });
    fixture.detectChanges();

    const servicePrice = fixture.nativeElement.querySelector(
      'input[aria-label="Precio de Contrato"]',
    ) as HTMLInputElement;
    const physicalPrice = fixture.nativeElement.querySelector(
      'input[aria-label="Precio de Equipo"]',
    ) as HTMLInputElement;
    expect(servicePrice.disabled).toBe(false);
    expect(physicalPrice.disabled).toBe(true);
    component.updateLine(0, 'unit_price', { target: { value: '17.50' } } as unknown as Event);
    component.updateLine(1, 'unit_price', { target: { value: '99' } } as unknown as Event);
    expect(component.cart()[0].unit_price).toBe(17.5);
    expect(component.cart()[0].tax_included).toBe(true);
    expect(component.cart()[1].unit_price).toBe(20);
  });

  it('rejects raw material even if a stale catalog result reaches the POS', () => {
    component.addProduct({
      id: 'raw-1',
      company_id: 'company-1',
      name: 'Harina',
      type: 'raw_material',
      active: true,
      price: '1.50',
      available_stock: '10',
    });
    expect(component.cart()).toHaveLength(0);
    expect(component.error()).toContain('materia prima');
  });

  it('opens an active checkout without waiting for the registers list', () => {
    const registers = new Subject<(typeof session.register)[]>();
    posService.registers.mockReturnValueOnce(registers.asObservable());
    component.loadWorkspace();
    expect(component.isLoading()).toBe(false);
    expect(component.session()?.id).toBe('session-1');
    registers.complete();
  });

  it('calculates cash change separately from the applied sale amount', () => {
    component.addProduct({
      id: 'product-2',
      company_id: 'company-1',
      name: 'Servicio',
      type: 'service',
      active: true,
      price: '10.00',
    });
    component.preview.set({
      currency: 'USD',
      rounding: 'HALF_UP_PER_LINE',
      gross_subtotal: '10.00',
      discount_total: '0.00',
      subtotal: '10.00',
      tax_total: '0.00',
      total: '10.00',
      taxes: [],
      lines: [],
    });
    component.openPayment();
    component.paymentModel.update((model) => ({
      ...model,
      payments: [{ ...model.payments[0], amount: 10, received_amount: 15 }],
    }));
    expect(component.paidAmount()).toBe(10);
    expect(component.pendingAmount()).toBe(0);
    expect(component.cashChange()).toBe(5);
  });

  it('updates the change when the cashier types a larger received amount', () => {
    component.addProduct({
      id: 'service-change',
      company_id: 'company-1',
      name: 'Servicio cambio',
      type: 'service',
      active: true,
      price: '10.00',
    });
    component.preview.set({
      currency: 'USD',
      rounding: 'HALF_UP_PER_LINE',
      gross_subtotal: '10.00',
      discount_total: '0.00',
      subtotal: '10.00',
      tax_total: '0.00',
      total: '10.00',
      taxes: [],
      lines: [],
    });
    component.openPayment();
    fixture.detectChanges();

    const received = fixture.nativeElement.querySelector(
      'input[aria-label="Valor recibido 1"]',
    ) as HTMLInputElement;
    received.value = '15';
    received.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(component.paymentModel().payments[0].received_amount).toBe(15);
    expect(component.cashChange()).toBe(5);
    expect(fixture.nativeElement.textContent).toContain('Cambio');
    expect(fixture.nativeElement.textContent).toContain('$5.00');
  });

  it('lets the cashier choose an active IVA rate only when the product has no configured tax', () => {
    component.addProduct({
      id: 'without-tax',
      company_id: 'company-1',
      name: 'Producto sin IVA definido',
      type: 'product',
      active: true,
      price: '10.00',
      track_inventory: false,
    });
    component.updateLineTax(0, { target: { value: 'tax-15' } } as unknown as Event);

    expect(component.cart()[0]).toMatchObject({
      tax_configurable: true,
      tax_id: 'tax-15',
      tax_rate: 15,
    });
  });

  it('keeps the applied amount intact until the user adds another payment method', () => {
    setup.payment_methods.push({
      id: 'transfer-1',
      name: 'Transferencia',
      type: 'bank_transfer',
      affects_cash: false,
      requires_reference: true,
    });
    component.addProduct({
      id: 'product-split',
      company_id: 'company-1',
      name: 'Servicio mixto',
      type: 'service',
      active: true,
      price: '10.00',
    });
    component.preview.set({
      currency: 'USD',
      rounding: 'HALF_UP_PER_LINE',
      gross_subtotal: '10.00',
      discount_total: '0.00',
      subtotal: '10.00',
      tax_total: '0.00',
      total: '10.00',
      taxes: [],
      lines: [],
    });

    component.openPayment();
    component.updateReceived(0, { target: { value: '4' } } as unknown as Event);

    expect(component.paymentModel().payments).toHaveLength(1);
    expect(component.paymentModel().payments[0].amount).toBe(10);
    expect(component.pendingAmount()).toBe(6);
    expect(component.canAddPayment()).toBe(true);

    component.addPayment();

    expect(component.paymentModel().payments[0].amount).toBe(4);
    expect(component.paymentModel().payments[1]).toMatchObject({
      payment_method_id: 'transfer-1',
      amount: 6,
      received_amount: 0,
    });
    expect(component.pendingAmount()).toBe(6);
    expect(component.paymentReady()).toBe(false);
  });

  it('only offers another payment row when an unused configured method exists', () => {
    component.paymentModel.set({
      credit_amount: 0,
      payment_term_id: '',
      payments: [{ payment_method_id: 'cash-1', amount: 10, received_amount: 10, reference: '' }],
    });
    expect(component.canAddPayment()).toBe(false);

    setup.payment_methods.push({
      id: 'card-1',
      name: 'Tarjeta',
      type: 'card',
      affects_cash: false,
      requires_reference: true,
    });
    component.setup.set({ ...setup, payment_methods: [...setup.payment_methods] });
    expect(component.canAddPayment()).toBe(false);

    component.updateReceived(0, { target: { value: '4' } } as unknown as Event);
    expect(component.canAddPayment()).toBe(true);

    component.addPayment();
    expect(component.paymentModel().payments[1].payment_method_id).toBe('card-1');
    expect(component.canAddPayment()).toBe(false);
  });

  it('returns a removed payment amount to the first method and always keeps that method', () => {
    component.paymentModel.set({
      credit_amount: 0,
      payment_term_id: '',
      payments: [
        { payment_method_id: 'cash-1', amount: 4, received_amount: 4, reference: '' },
        { payment_method_id: 'transfer-1', amount: 6, received_amount: 0, reference: 'ABC' },
      ],
    });

    component.removePayment(1);
    expect(component.paymentModel().payments).toHaveLength(1);
    expect(component.paymentModel().payments[0].amount).toBe(10);

    component.removePayment(0);
    expect(component.paymentModel().payments).toHaveLength(1);
    expect(component.paymentModel().payments[0].amount).toBe(10);

    component.paymentModel.set({
      credit_amount: 0,
      payment_term_id: '',
      payments: [
        { payment_method_id: 'cash-1', amount: 4, received_amount: 4, reference: '' },
        { payment_method_id: 'transfer-1', amount: 6, received_amount: 0, reference: 'ABC' },
      ],
    });
    component.removePayment(0);
    expect(component.paymentModel().payments).toEqual([
      { payment_method_id: 'transfer-1', amount: 10, received_amount: 0, reference: 'ABC' },
    ]);
  });

  it('only enables credit explicitly when company configuration allows it', () => {
    expect(component.canUseCredit()).toBe(false);
    setup.allow_credit_sales = true;
    setup.payment_terms.push({ id: 'term-30', name: '30 días', days: 30 });
    component.setup.set({ ...setup, payment_terms: [...setup.payment_terms] });

    component.paymentModel.set({ credit_amount: 0, payment_term_id: '', payments: [] });
    component.toggleCredit({ target: { checked: true } } as unknown as Event);

    expect(component.creditEnabled()).toBe(true);
    expect(component.paymentModel().payment_term_id).toBe('term-30');
  });

  it('uses an identified customer balance before requesting new money', () => {
    component.addProduct({
      id: 'product-credit',
      company_id: 'company-1',
      name: 'Servicio saldo',
      type: 'service',
      active: true,
      price: '10.00',
    });
    component.selectedCustomer.set({
      id: 'customer-credit',
      company_id: 'company-1',
      name: 'Cliente saldo',
      type: 'customer',
      identification_type: 'ruc',
      active: true,
    });
    component.customerCreditTotal.set(6);
    component.customerCredits.set([
      {
        payment_id: 'advance-1',
        available_amount: 6,
        payment_date: '2026-09-08T10:00:00Z',
        method: 'Efectivo',
      },
    ]);
    component.preview.set({
      currency: 'USD',
      rounding: 'HALF_UP_PER_LINE',
      gross_subtotal: '10.00',
      discount_total: '0.00',
      subtotal: '10.00',
      tax_total: '0.00',
      total: '10.00',
      taxes: [],
      lines: [],
    });
    component.paymentModel.set({
      credit_amount: 0,
      payment_term_id: '',
      payments: [{ payment_method_id: 'cash-1', amount: 10, received_amount: 10, reference: '' }],
    });

    component.toggleCustomerCredit({ target: { checked: true } } as unknown as Event);

    expect(component.advanceAmount()).toBe(6);
    expect(component.paymentModel().payments[0].amount).toBe(4);
    expect(component.advanceAllocations()).toEqual([{ payment_id: 'advance-1', amount: 6 }]);
    expect(component.pendingAmount()).toBe(0);
  });

  it('converts cash excess into a new balance only after explicit selection', () => {
    component.selectedCustomer.set({
      id: 'customer-credit',
      company_id: 'company-1',
      name: 'Cliente saldo',
      type: 'customer',
      identification_type: 'ruc',
      active: true,
    });
    component.paymentModel.set({
      credit_amount: 0,
      payment_term_id: '',
      payments: [{ payment_method_id: 'cash-1', amount: 10, received_amount: 15, reference: '' }],
    });

    expect(component.cashChange()).toBe(5);
    component.toggleKeepExcess({ target: { checked: true } } as unknown as Event);
    expect(component.cashChange()).toBe(0);
    expect(component.generatedAdvance()).toBe(5);
  });

  it('shows prefetched products and customers as soon as their search receives focus', () => {
    const product = {
      id: 'product-3',
      company_id: 'company-1',
      name: 'Agua',
      type: 'product' as const,
      active: true,
      price: '1.00',
    };
    const customer = {
      id: 'customer-1',
      company_id: 'company-1',
      name: 'Ana Perez',
      type: 'customer' as const,
      identification_type: 'ruc',
      active: true,
    };
    component.defaultProducts.set([product]);
    component.defaultCustomers.set([customer]);

    component.showProductOptions();
    component.showCustomerOptions();

    expect(component.productResults()).toEqual([product]);
    expect(component.customerResults()).toEqual([customer]);
  });

  it('closes customer options immediately after selecting a customer', () => {
    const customer = {
      id: 'customer-2',
      company_id: 'company-1',
      name: 'Maria Lopez',
      type: 'customer' as const,
      identification_type: 'ruc',
      active: true,
    };
    component.customerOptionsOpen.set(true);
    component.customerResults.set([customer]);

    component.selectCustomer(customer);

    expect(component.selectedCustomer()).toEqual(customer);
    expect(component.customerOptionsOpen()).toBe(false);
    expect(component.customerResults()).toEqual([]);
  });

  it('updates a manual quantity on every input event without waiting for blur', () => {
    component.addProduct({
      id: 'product-4',
      company_id: 'company-1',
      name: 'Cuaderno',
      type: 'product',
      active: true,
      price: '3.00',
      track_inventory: false,
    });

    component.updateLine(0, 'quantity', { target: { value: '4' } } as unknown as Event);

    expect(component.cart()[0].quantity).toBe(4);
    expect(component.itemCount()).toBe(4);
  });

  it('keeps product options closed when focus returns to the scanner after a selection', async () => {
    component.productOptionsOpen.set(true);
    component.addProduct({
      id: 'product-5',
      company_id: 'company-1',
      name: 'Lapiz',
      type: 'product',
      active: true,
      price: '1.00',
      track_inventory: false,
    });

    await Promise.resolve();

    expect(component.productOptionsOpen()).toBe(false);
  });

  it('calculates subtotal tax and total locally in the same input cycle', () => {
    component.addProduct({
      id: 'product-6',
      company_id: 'company-1',
      name: 'Agenda',
      type: 'product',
      active: true,
      price: '10.00',
      track_inventory: false,
      tax: { id: 'tax-1', name: 'IVA 15%', percentage: '15' },
    });

    component.updateLine(0, 'quantity', { target: { value: '2' } } as unknown as Event);

    expect(component.subtotal()).toBe(20);
    expect(component.taxTotal()).toBe(3);
    expect(component.total()).toBe(23);
  });

  it('closes both search option panels when the user points outside them', () => {
    component.productOptionsOpen.set(true);
    component.customerOptionsOpen.set(true);

    component.onDocumentPointerDown({ target: document.body } as unknown as PointerEvent);

    expect(component.productOptionsOpen()).toBe(false);
    expect(component.customerOptionsOpen()).toBe(false);
  });

  it('allows cancelling the opening dialog when there is no active session', () => {
    component.session.set(null);
    component.dialog.set('opening');

    component.closeDialog();

    expect(component.dialog()).toBeNull();
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { Auth } from '../../../auth/service/auth';
import { CustomerService } from '../../../customers/services/customer';
import { ProductService } from '../../../products/services/product.service';
import { Product } from '../../../products/models/product.models';
import { SetupCatalogService } from '../../../settings/services/setup-catalog.service';
import { Invoice } from '../../models/invoice.models';
import { InvoiceService } from '../../services/invoice.service';

import { InvoiceNew } from './invoice-new';

describe('InvoiceNew', () => {
  let component: InvoiceNew;
  let fixture: ComponentFixture<InvoiceNew>;
  let invoiceServiceMock: Partial<InvoiceService>;
  const testProduct: Product = {
    id: 'product-1',
    company_id: 'company-1',
    name: 'Servicio registrado',
    description: 'Servicio registrado',
    sku: 'SERV-001',
    type: 'service',
    active: true,
    tax_id: null,
    price: 10,
    currency: 'USD',
  };

  beforeEach(async () => {
    sessionStorage.clear();
    invoiceServiceMock = {
      isLoading: signal(false),
      error: signal<string | null>(null),
      create: vi.fn().mockReturnValue(of({})),
      preview: vi.fn().mockReturnValue(
        of({
          currency: 'USD',
          rounding: 'HALF_UP_PER_LINE',
          gross_subtotal: '0.00',
          discount_total: '0.00',
          subtotal: '0.00',
          tax_total: '0.00',
          total: '0.00',
          taxes: [],
          lines: [],
        }),
      ),
    };

    const customerServiceMock: Partial<CustomerService> = {
      partners: signal([]),
      list: vi.fn().mockReturnValue(of([])),
      create: vi.fn().mockReturnValue(
        of({
          id: '1',
          name: 'Cliente prueba',
          identification: '0912345678',
          type: 'customer',
          identification_type: 'ci',
          company_id: 'company-1',
        }),
      ),
    };

    const productServiceMock: Partial<ProductService> = {
      products: signal([testProduct]),
      list: vi.fn().mockReturnValue(of([testProduct])),
      search: vi.fn().mockReturnValue(of([testProduct])),
      findByBarcode: vi.fn().mockReturnValue(of(testProduct)),
    };

    const setupCatalogServiceMock: Partial<SetupCatalogService> = {
      listTaxes: vi.fn().mockReturnValue(of([])),
      listCompanies: vi.fn().mockReturnValue(of([{
        id: 'company-1', name: 'Empresa', ruc: '1790012345001', environment: 'test', allow_credit_sales: false,
      }])),
      listPaymentMethods: vi.fn().mockReturnValue(of([{
        id: 'cash-1', company_id: 'company-1', name: 'Efectivo', sri_code: '01', active: true,
      }])),
      listPaymentTerms: vi.fn().mockReturnValue(of([])),
    };

    const authMock: Partial<Auth> = {
      currentUser: signal({
        id: 'user-1',
        company_id: 'company-1',
        name: 'Admin',
        email: 'admin@test.com',
      }),
      hasPermission: vi.fn().mockReturnValue(false),
    };

    await TestBed.configureTestingModule({
      imports: [InvoiceNew],
      providers: [
        provideRouter([]),
        { provide: InvoiceService, useValue: invoiceServiceMock },
        { provide: CustomerService, useValue: customerServiceMock },
        { provide: ProductService, useValue: productServiceMock },
        { provide: SetupCatalogService, useValue: setupCatalogServiceMock },
        { provide: Auth, useValue: authMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InvoiceNew);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('keeps the commercial subtotal visible while using the authoritative fiscal preview', () => {
    component.taxes.set([{
      id: 'tax-15',
      company_id: 'company-1',
      name: 'IVA',
      percentage: 15,
      sri_code: '4',
      active: true,
    }]);
    component.addProductFromSearch({
      ...testProduct,
      tax_id: 'tax-15',
      tax_included: true,
      price: 11.5,
    });
    component.items.at(0).patchValue({ quantity: 2 });
    component.invoicePreview.set({
      currency: 'USD',
      rounding: 'HALF_UP_PER_LINE',
      gross_subtotal: '20.00',
      discount_total: '0.00',
      subtotal: '20.00',
      tax_total: '3.00',
      total: '23.00',
      taxes: [],
      lines: [
        {
          index: 0,
          product_id: null,
          tax_id: null,
          description: 'Servicio',
          tax_included: true,
          quantity: '2.000000',
          source_unit_price: '11.500000',
          source_discount: '0.00',
          unit_price: '10.000000',
          discount: '0.00',
          gross_subtotal: '20.00',
          subtotal: '20.00',
          tax_rate: '15.0000',
          tax_amount: '3.00',
          total: '23.00',
          tax_name: 'IVA 15%',
          tax_sri_code: '4',
        },
      ],
    });

    expect(component.totals().grossSubtotal).toBe(23);
    expect(component.totals().subtotal).toBe(20);
    expect(component.totals().total).toBe(23);
    expect(component.getLineSubtotal(0)).toBe(23);
    expect(component.getLineTax(0)).toBe(3);
  });

  it('calculates a tax-included USD 2 product immediately and locks its catalog price', () => {
    component.taxes.set([{
      id: 'tax-15',
      company_id: 'company-1',
      name: 'IVA',
      percentage: 15,
      sri_code: '4',
      active: true,
    }]);
    component.addProductFromSearch({
      ...testProduct,
      tax_id: 'tax-15',
      tax_included: true,
      price: 2,
    });

    component.items.at(0).patchValue({ quantity: 2, discount: 0 });

    expect(component.invoicePreview()).toBeNull();
    expect(component.getLineSubtotal(0)).toBe(4);
    expect(component.getLineTax(0)).toBe(0.52);
    expect(component.getLineTotal(0)).toBe(4);
    expect(component.totals()).toEqual({
      grossSubtotal: 4,
      discountTotal: 0,
      subtotal: 3.48,
      taxTotal: 0.52,
      total: 4,
    });

    fixture.detectChanges();
    const priceInput = fixture.nativeElement.querySelector(
      '#invoice-item-price-0',
    ) as HTMLInputElement;
    expect(priceInput.readOnly).toBe(true);

    component.isPreviewLoading.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Calculando importes');
  });

  it('uses cent precision and explains whether VAT is included in the price', () => {
    component.taxes.set([{
      id: 'tax-15',
      company_id: 'company-1',
      name: 'IVA',
      percentage: 15,
      sri_code: '4',
      active: true,
    }]);
    component.addProductFromSearch({
      ...testProduct,
      tax_id: 'tax-15',
      tax_included: true,
      price: 2.05,
    });

    expect(component.items.at(0).get('unit_price')?.value).toBe(2.05);
    expect(component.getItemTaxLabel(0)).toContain('incluido');
  });

  it('reuses the idempotency key when retrying the same submission', () => {
    const createMock = vi.mocked(invoiceServiceMock.create!);
    createMock
      .mockReturnValueOnce(throwError(() => new Error('network error')))
      .mockReturnValueOnce(of({ id: 'invoice-1' } as Invoice));

    component.addProductFromSearch(testProduct);
    component.invoiceForm.patchValue({ partner_id: 'partner-1', currency: 'USD' });
    component.items.at(0).patchValue({
      description: 'Servicio idempotente',
      quantity: 1,
      unit_price: 10,
      discount: 0,
    });
    component.invoicePreview.set({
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

    component.onSubmit();
    component.onSubmit();

    expect(createMock).toHaveBeenCalledTimes(2);
    expect(createMock.mock.calls[0][1]).toBe(createMock.mock.calls[1][1]);
  });

  it('blocks a second submit while the first request is pending', () => {
    const pendingCreate = new Subject<Invoice>();
    const createMock = vi.mocked(invoiceServiceMock.create!);
    createMock.mockReturnValue(pendingCreate);

    component.addProductFromSearch(testProduct);
    component.invoiceForm.patchValue({ partner_id: 'partner-1', currency: 'USD' });
    component.items.at(0).patchValue({ description: 'Servicio', quantity: 1, unit_price: 10 });
    component.invoicePreview.set({
      currency: 'USD', rounding: 'HALF_UP_PER_LINE', gross_subtotal: '10.00',
      discount_total: '0.00', subtotal: '10.00', tax_total: '0.00', total: '10.00',
      taxes: [], lines: [],
    });

    component.onSubmit();
    component.onSubmit();

    expect(createMock).toHaveBeenCalledTimes(1);
    expect(component.isSubmitting()).toBe(true);
    pendingCreate.error(new Error('offline'));
    expect(component.isSubmitting()).toBe(false);
  });

  it('keeps the draft and prevents submit while offline', () => {
    const createMock = vi.mocked(invoiceServiceMock.create!);
    component.addProductFromSearch(testProduct);
    component.invoiceForm.patchValue({ partner_id: 'partner-1' });
    component.onOffline();

    component.onSubmit();

    expect(createMock).not.toHaveBeenCalled();
    expect(component.items.length).toBe(1);
    expect(component.hasPendingChanges()).toBe(true);
  });

  it('submits credit only after the user selects an administrator-defined term', () => {
    const createMock = vi.mocked(invoiceServiceMock.create!);
    component.company.set({
      id: 'company-1', name: 'Empresa', ruc: '1790012345001', environment: 'test', allow_credit_sales: true,
    });
    component.paymentTerms.set([{
      id: 'term-30', company_id: 'company-1', name: 'Crédito 30 días', days: 30, active: true,
    }]);
    component.invoiceForm.controls.is_credit_sale.setValue(true);
    component.invoiceForm.controls.payment_term_id.setValue('term-30');
    component.invoiceForm.controls.partner_id.setValue('partner-1');
    component.addProductFromSearch(testProduct);
    component.invoicePreview.set({
      currency: 'USD', rounding: 'HALF_UP_PER_LINE', gross_subtotal: '10.00',
      discount_total: '0.00', subtotal: '10.00', tax_total: '0.00', total: '10.00',
      taxes: [], lines: [],
    });

    component.onSubmit();

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sale_condition: 'credit',
        payment_term_id: 'term-30',
      }),
      expect.any(String),
    );
  });

  it('configures consumidor final without a customer and forces a cash sale', () => {
    component.invoiceForm.patchValue({
      partner_id: 'partner-1',
      is_credit_sale: true,
      payment_term_id: 'term-30',
    });

    component.setBuyerMode(true);

    expect(component.isFinalConsumer()).toBe(true);
    expect(component.invoiceForm.controls.partner_id.value).toBe('');
    expect(component.invoiceForm.controls.partner_id.valid).toBe(true);
    expect(component.invoiceForm.controls.is_credit_sale.value).toBe(false);
    expect(component.invoiceForm.controls.payment_term_id.disabled).toBe(true);
    expect(component.invoiceForm.controls.payment_term_id.value).toBe('');
  });

  it('autocompletes consumidor final after typing the third 9', () => {
    const target = document.createElement('input');
    target.value = '999';
    component.onCustomerSearchInput({ target } as unknown as Event);

    expect(component.isFinalConsumer()).toBe(true);
    expect(component.customerSearch()).toBe('9999999999');
    expect(target.value).toBe('9999999999');
    expect(component.invoiceForm.controls.partner_id.value).toBe('');
  });

  it('keeps consumidor final normalized when another 9 is entered', () => {
    const target = document.createElement('input');
    target.value = '999';
    component.onCustomerSearchInput({ target } as unknown as Event);
    target.value = '99999999999';
    component.onCustomerSearchInput({ target } as unknown as Event);

    expect(component.isFinalConsumer()).toBe(true);
    expect(target.value).toBe('9999999999');
  });

  it('allows deleting the final consumer identification', () => {
    const target = document.createElement('input');
    target.value = '999';
    component.onCustomerSearchInput({ target } as unknown as Event);
    target.value = '999999999';
    component.onCustomerSearchInput({ target } as unknown as Event);

    expect(component.isFinalConsumer()).toBe(false);
    expect(component.customerSearch()).toBe('999999999');
    expect(target.value).toBe('999999999');
  });

  it('closes and clears quick customer creation when the search is emptied', () => {
    component.onCustomerSearchInput({ target: { value: '1234567890' } } as unknown as Event);
    component.newCustomerForm.patchValue({ identification: '1234567890', name: 'Cliente temporal' });
    expect(component.showQuickCreateCustomer()).toBe(true);

    component.onCustomerSearchInput({ target: { value: '' } } as unknown as Event);

    expect(component.showQuickCreateCustomer()).toBe(false);
    expect(component.newCustomerForm.controls.identification.value).toBe('');
    expect(component.newCustomerForm.dirty).toBe(false);
  });

  it('submits consumidor final at the USD 50 boundary with the explicit payload', () => {
    const createMock = vi.mocked(invoiceServiceMock.create!);
    component.setBuyerMode(true);
    component.addProductFromSearch(testProduct);
    component.items.at(0).patchValue({ description: 'Venta al contado', quantity: 1, unit_price: 50 });
    component.invoicePreview.set({
      currency: 'USD', rounding: 'HALF_UP_PER_LINE', gross_subtotal: '50.00',
      discount_total: '0.00', subtotal: '50.00', tax_total: '0.00', total: '50.00',
      taxes: [], lines: [],
    });

    component.onSubmit();

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        partner_id: null,
        is_final_consumer: true,
        sale_condition: 'cash',
        payment_term_id: null,
      }),
      expect.any(String),
    );
  });

  it('blocks consumidor final when the authoritative total exceeds USD 50', () => {
    const createMock = vi.mocked(invoiceServiceMock.create!);
    component.setBuyerMode(true);
    component.addProductFromSearch(testProduct);
    component.items.at(0).patchValue({ description: 'Venta sobre limite', quantity: 1, unit_price: 50.01 });
    component.invoicePreview.set({
      currency: 'USD', rounding: 'HALF_UP_PER_LINE', gross_subtotal: '50.01',
      discount_total: '0.00', subtotal: '50.01', tax_total: '0.00', total: '50.01',
      taxes: [], lines: [],
    });

    component.onSubmit();

    expect(createMock).not.toHaveBeenCalled();
    expect(component.previewError()).toContain('hasta USD 50,00');
  });

  it('exposes search shortcuts without creating manual items', () => {
    fixture.detectChanges();
    const customerInput = fixture.nativeElement.querySelector('#invoice-customer-search') as HTMLInputElement;
    const productInput = fixture.nativeElement.querySelector('#invoice-product-search') as HTMLInputElement;
    const customerFocusSpy = vi.spyOn(customerInput, 'focus');
    const productFocusSpy = vi.spyOn(productInput, 'focus');

    component.onWorkspaceShortcut(new KeyboardEvent('keydown', { altKey: true, key: 'c' }));
    component.onWorkspaceShortcut(new KeyboardEvent('keydown', { altKey: true, key: 'p' }));

    expect(customerFocusSpy).toHaveBeenCalled();
    expect(productFocusSpy).toHaveBeenCalled();
    expect(component.items.length).toBe(0);
  });
});

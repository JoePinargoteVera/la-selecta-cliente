import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AlertService } from '../../../../shared/services/alert.service';
import { Auth } from '../../../auth/service/auth';
import { WebPushService } from '../../../../core/service/web-push';
import { BusinessPolicy, Company, PaymentMethod, PaymentTerm, Tax, Warehouse } from '../../models/setup.models';
import { SetupCatalogService } from '../../services/setup-catalog.service';

import { Setting } from './setting';

describe('Setting', () => {
  let component: Setting;
  let fixture: ComponentFixture<Setting>;
  let setupCatalogServiceMock: {
    listCompanies: ReturnType<typeof vi.fn>;
    listTaxes: ReturnType<typeof vi.fn>;
    updateCompany: ReturnType<typeof vi.fn>;
    getBusinessPolicy: ReturnType<typeof vi.fn>;
    saveBusinessPolicy: ReturnType<typeof vi.fn>;
    createTax: ReturnType<typeof vi.fn>;
    updateTax: ReturnType<typeof vi.fn>;
    listPaymentMethods: ReturnType<typeof vi.fn>;
    createPaymentMethod: ReturnType<typeof vi.fn>;
    updatePaymentMethod: ReturnType<typeof vi.fn>;
    listPaymentTerms: ReturnType<typeof vi.fn>;
    createPaymentTerm: ReturnType<typeof vi.fn>;
    updatePaymentTerm: ReturnType<typeof vi.fn>;
    listWarehouses: ReturnType<typeof vi.fn>;
    createWarehouse: ReturnType<typeof vi.fn>;
    updateWarehouse: ReturnType<typeof vi.fn>;
    listSequences: ReturnType<typeof vi.fn>;
    saveSequence: ReturnType<typeof vi.fn>;
  };

  const company: Company = {
    id: 'company-1',
    name: 'Empresa de prueba',
    trade_name: 'Prueba',
    ruc: '1790012345001',
    email: 'empresa@example.test',
    phone: '0999999999',
    address: 'Quito',
    environment: 'test',
    allow_credit_sales: false,
  };

  beforeEach(async () => {
    setupCatalogServiceMock = {
      listCompanies: vi.fn().mockReturnValue(of([company])),
      listTaxes: vi.fn().mockReturnValue(of([])),
      updateCompany: vi.fn(),
      getBusinessPolicy: vi.fn(),
      saveBusinessPolicy: vi.fn(),
      createTax: vi.fn(),
      updateTax: vi.fn(),
      listPaymentMethods: vi.fn().mockReturnValue(of([])),
      createPaymentMethod: vi.fn(),
      updatePaymentMethod: vi.fn(),
      listPaymentTerms: vi.fn().mockReturnValue(of([])),
      createPaymentTerm: vi.fn(),
      updatePaymentTerm: vi.fn(),
      listWarehouses: vi.fn().mockReturnValue(of([])),
      createWarehouse: vi.fn(),
      updateWarehouse: vi.fn(),
      listSequences: vi.fn().mockReturnValue(of([])),
      saveSequence: vi.fn(),
    };

    const alertServiceMock: Partial<AlertService> = {
      success: vi.fn(),
      error: vi.fn(),
      warning: vi.fn(),
      info: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [Setting],
      providers: [
        { provide: SetupCatalogService, useValue: setupCatalogServiceMock },
        { provide: AlertService, useValue: alertServiceMock },
        { provide: Auth, useValue: { hasPermission: vi.fn().mockReturnValue(true), isAdmin: vi.fn().mockReturnValue(true) } },
        { provide: WebPushService, useValue: { publicKey: vi.fn().mockResolvedValue(null) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Setting);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('sends the last issued number with the administrator password', () => {
    const sequence = {
      id: 'sequence-1', company_id: company.id, document_type: 'invoice' as const,
      establishment: '001', emission_point: '001', current_number: 157, active: true,
    };
    setupCatalogServiceMock.saveSequence.mockReturnValue(of(sequence));
    component.sequenceForm.setValue({
      document_type: 'invoice', establishment: '001', emission_point: '001',
      current_number: 157, admin_password: 'secret123',
    });

    component.saveSequence();

    expect(setupCatalogServiceMock.saveSequence).toHaveBeenCalledWith({
      document_type: 'invoice', establishment: '001', emission_point: '001',
      current_number: 157, admin_password: 'secret123',
    });
    expect(component.sequenceForm.controls.admin_password.value).toBe('');
    expect(component.sequences()[0].current_number).toBe(157);
  });

  it('allows an administrator to update company information', () => {
    const updatedCompany = { ...company, phone: '022222222' };
    setupCatalogServiceMock.updateCompany.mockReturnValue(of(updatedCompany));
    component.companyForm.patchValue({ phone: '022222222' });

    component.saveCompany();

    expect(setupCatalogServiceMock.updateCompany).toHaveBeenCalledWith(
      company.id,
      expect.objectContaining({
        name: company.name,
        ruc: company.ruc,
        phone: '022222222',
        environment: 'test',
      }),
    );
    expect(component.selectedCompany()?.phone).toBe('022222222');
  });

  it('applies the credit sales decision from business administration', () => {
    const policy: BusinessPolicy = {
      allow_credit_sales: false, price_mode: 'manual', price_markup_percent: null,
      consider_purchase_discount: false, lot_expiry_notice_days: 30,
      notifications: { price_suggestion: [], price_changed: ['system'], low_stock: ['system'], lot_expiring: ['system'] },
    };
    setupCatalogServiceMock.getBusinessPolicy.mockReturnValue(of(policy));
    setupCatalogServiceMock.saveBusinessPolicy.mockReturnValue(of({ ...policy, allow_credit_sales: true }));
    component.selectSection('business');
    fixture.detectChanges();
    component.businessPolicyForm.patchValue({ allow_credit_sales: true });

    component.saveBusinessPolicy();

    expect(setupCatalogServiceMock.saveBusinessPolicy).toHaveBeenCalledWith(
      expect.objectContaining({ allow_credit_sales: true }),
    );
  });

  it('creates an admin-defined payment method with its SRI code', () => {
    const paymentMethod: PaymentMethod = {
      id: 'payment-1', company_id: company.id, name: 'Transferencia', sri_code: '20', active: true,
    };
    setupCatalogServiceMock.createPaymentMethod.mockReturnValue(of(paymentMethod));
    component.paymentMethodForm.setValue({ name: 'Transferencia', sri_code: '20', active: true });

    component.createPaymentMethod();

    expect(setupCatalogServiceMock.createPaymentMethod).toHaveBeenCalledWith({
      name: 'Transferencia', sri_code: '20', active: true,
    });
    expect(component.paymentMethods()).toEqual([paymentMethod]);
  });

  it('creates an admin-defined credit term', () => {
    const paymentTerm: PaymentTerm = {
      id: 'term-30', company_id: company.id, name: 'Crédito 30 días', days: 30, active: true,
    };
    setupCatalogServiceMock.createPaymentTerm.mockReturnValue(of(paymentTerm));
    component.paymentTermForm.setValue({ name: 'Crédito 30 días', days: 30, active: true });

    component.createPaymentTerm();

    expect(setupCatalogServiceMock.createPaymentTerm).toHaveBeenCalledWith({
      name: 'Crédito 30 días', days: 30, active: true,
    });
    expect(component.paymentTerms()).toEqual([paymentTerm]);
  });

  it('creates an admin-defined warehouse', () => {
    const warehouse: Warehouse = {
      id: 'warehouse-1', company_id: company.id, name: 'Bodega principal', location: 'Planta baja', active: true,
    };
    setupCatalogServiceMock.createWarehouse.mockReturnValue(of(warehouse));
    component.warehouseForm.setValue({ name: 'Bodega principal', location: 'Planta baja', active: true });

    component.createWarehouse();

    expect(setupCatalogServiceMock.createWarehouse).toHaveBeenCalledWith({
      name: 'Bodega principal', location: 'Planta baja', active: true,
    });
    expect(component.warehouses()).toEqual([warehouse]);
  });

  it('preserves the inactive state when creating a tax', () => {
    const inactiveTax: Tax = {
      id: 'tax-1',
      company_id: company.id,
      name: 'IVA cero',
      percentage: 0,
      sri_code: '0',
      active: false,
    };
    setupCatalogServiceMock.createTax.mockReturnValue(of(inactiveTax));
    component.taxForm.setValue({ name: 'IVA cero', percentage: 0, sri_code: '0', active: false });

    component.createTax();

    expect(setupCatalogServiceMock.createTax).toHaveBeenCalledWith({
      company_id: company.id,
      name: 'IVA cero',
      percentage: 0,
      sri_code: '0',
      active: false,
    });
    expect(component.taxes()[0].active).toBe(false);
  });

  it('changes the state of an existing tax from the UI action', () => {
    const inactiveTax: Tax = {
      id: 'tax-1',
      company_id: company.id,
      name: 'IVA cero',
      percentage: 0,
      active: false,
    };
    setupCatalogServiceMock.updateTax.mockReturnValue(of({ ...inactiveTax, active: true }));
    component.taxes.set([inactiveTax]);

    component.toggleTaxStatus(inactiveTax);

    expect(setupCatalogServiceMock.updateTax).toHaveBeenCalledWith(inactiveTax.id, { active: true });
    expect(component.taxes()[0].active).toBe(true);
  });
});

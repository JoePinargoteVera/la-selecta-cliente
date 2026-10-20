import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { extractValidationMessage } from '../../../../core/http/http-error.util';
import { AlertService } from '../../../../shared/services/alert.service';
import { Auth } from '../../../auth/service/auth';
import {
  BusinessNotificationChannel,
  BusinessNotificationEvent,
  BusinessPolicy,
  Company,
  CreatePaymentMethodRequest,
  CreatePaymentTermRequest,
  CreateTaxRequest,
  CreateWarehouseRequest,
  DigitalCertificate,
  PaymentMethod,
  PaymentTerm,
  SaveCertificateRequest,
  SaveSequenceRequest,
  Sequence,
  SriDocumentType,
  SriPaymentCode,
  Tax,
  UpdateCompanyRequest,
  Warehouse,
} from '../../models/setup.models';
import { SetupCatalogService } from '../../services/setup-catalog.service';
import { WebPushService } from '../../../../core/service/web-push';
import { APP_API } from '../../../../core/constants/app.constants';
import { isDesktopRuntime } from '../../../../core/constants/runtime-mode';
import { DesktopMailStatus } from '../../../../core/desktop/desktop-mail-bridge';
import { HttpClient } from '@angular/common/http';

type SettingSection = 'company' | 'business' | 'taxes' | 'payments' | 'warehouses' | 'certificate' | 'mail';

interface SettingTab {
  id: SettingSection;
  label: string;
  description: string;
  icon: string;
}

@Component({
  selector: 'app-setting',
  imports: [AppIcon, PaginateTableDirective, CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './setting.html',
  styleUrls: ['./setting.css', './certificate.css'],
})
export class Setting {
  private static readonly MAX_CERTIFICATE_BYTES = 3 * 1024 * 1024;
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly alerts = inject(AlertService);
  private readonly auth = inject(Auth);
  private readonly setupCatalogService = inject(SetupCatalogService);
  private readonly webPush = inject(WebPushService);
  private readonly http = inject(HttpClient);
  readonly desktopRuntime = isDesktopRuntime();
  readonly mailStatus = signal<DesktopMailStatus | null>(null);
  readonly isSavingMail = signal(false);
  readonly isTestingMail = signal(false);
  readonly mailTestRecipient = signal('');
  readonly mailForm = this.fb.nonNullable.group({
    host: ['', [Validators.required, Validators.maxLength(255)]],
    port: [587, [Validators.required, Validators.min(1), Validators.max(65535)]],
    username: [''],
    password: [''],
    fromAddress: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    fromName: ['', [Validators.required, Validators.maxLength(120)]],
    encryption: ['tls' as 'tls' | 'ssl', Validators.required],
    frontendUrl: ['', [Validators.required, Validators.pattern(/^https:\/\/.+/i)]],
  });

  readonly tabs: SettingTab[] = [
    {
      id: 'company',
      label: 'Empresa',
      description: 'Datos fiscales y operativos de la compania.',
      icon: 'corporate_fare',
    },
    {
      id: 'taxes',
      label: 'Impuestos',
      description: 'Gestion de impuestos para la emision de comprobantes.',
      icon: 'percent',
    },
    {
      id: 'payments',
      label: 'Pagos',
      description: 'Formas de pago disponibles al facturar.',
      icon: 'payments',
    },
    {
      id: 'warehouses',
      label: 'Bodegas',
      description: 'Lugares físicos donde se recibe y controla inventario.',
      icon: 'warehouse',
    },
    {
      id: 'business',
      label: 'Administración empresarial',
      description: 'Decisiones sobre precios, costos y avisos.',
      icon: 'tune',
    },
    {
      id: 'certificate',
      label: 'Certificado digital',
      description: 'Configuracion de firma electronica.',
      icon: 'verified_user',
    },
    {
      id: 'mail',
      label: 'Correo',
      description: 'Configura el envío de invitaciones desde este equipo.',
      icon: 'mail',
    },
  ];

  readonly companies = signal<Company[]>([]);
  readonly taxes = signal<Tax[]>([]);
  readonly paymentMethods = signal<PaymentMethod[]>([]);
  readonly paymentTerms = signal<PaymentTerm[]>([]);
  readonly warehouses = signal<Warehouse[]>([]);
  readonly sequences = signal<Sequence[]>([]);
  readonly isSavingSequence = signal(false);
  readonly sequenceError = signal('');
  readonly certificates = signal<DigitalCertificate[]>([]);
  readonly isLoading = signal(false);
  readonly isSavingCompany = signal(false);
  readonly isCreatingTax = signal(false);
  readonly updatingTaxId = signal<string | null>(null);
  readonly isCreatingPaymentMethod = signal(false);
  readonly updatingPaymentMethodId = signal<string | null>(null);
  readonly isCreatingPaymentTerm = signal(false);
  readonly updatingPaymentTermId = signal<string | null>(null);
  readonly isCreatingWarehouse = signal(false);
  readonly updatingWarehouseId = signal<string | null>(null);
  readonly businessPolicy = signal<BusinessPolicy | null>(null);
  readonly isLoadingBusinessPolicy = signal(false);
  readonly isSavingBusinessPolicy = signal(false);
  readonly businessPolicyError = signal('');
  readonly pushConfigured = signal(false);
  readonly notificationEvents: ReadonlyArray<{
    id: BusinessNotificationEvent;
    label: string;
    description: string;
  }> = [
    {
      id: 'price_suggestion',
      label: 'Sugerencia de precio',
      description: 'Cuando una compra justifica revisar el precio manual.',
    },
    {
      id: 'price_changed',
      label: 'Precio automatizado',
      description: 'Cuando la política actualiza el precio de venta.',
    },
    {
      id: 'low_stock',
      label: 'Stock mínimo',
      description: 'Cuando una salida alcanza el mínimo de una bodega.',
    },
    {
      id: 'lot_expiring',
      label: 'Lote próximo a vencer',
      description: 'Revisión diaria de lotes con existencias.',
    },
  ];
  readonly notificationChannels: ReadonlyArray<{ id: BusinessNotificationChannel; label: string }> =
    [
      { id: 'system', label: 'Sistema' },
      { id: 'email', label: 'Correo' },
      { id: 'push', label: 'Push web' },
    ];
  readonly isSavingCertificate = signal(false);
  readonly certificateBase64 = signal('');
  readonly certificateFileName = signal('');
  readonly error = signal<string | null>(null);
  readonly selectedCompanyId = signal<string | null>(null);
  readonly selectedSection = signal<SettingSection>('company');
  readonly canUpdateSettings = computed(() => this.auth.hasPermission(PERMISSIONS.SETTINGS_UPDATE));
  readonly canManageMail = computed(() => this.desktopRuntime && this.auth.isAdmin());
  readonly canManageBusiness = this.auth.isAdmin;
  readonly businessPolicyForm = this.fb.nonNullable.group({
    allow_credit_sales: [false],
    price_mode: ['manual' as 'manual' | 'automatic', Validators.required],
    price_markup_percent: [null as number | null, [Validators.min(0), Validators.max(999.99)]],
    consider_purchase_discount: [false],
    lot_expiry_notice_days: [30, [Validators.required, Validators.min(1), Validators.max(365)]],
  });
  readonly notificationSelection = signal<
    Record<BusinessNotificationEvent, BusinessNotificationChannel[]>
  >({
    price_suggestion: [],
    price_changed: ['system'],
    low_stock: ['system'],
    lot_expiring: ['system'],
  });
  readonly companyForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(255)]],
    trade_name: ['', Validators.maxLength(255)],
    ruc: ['', [Validators.required, Validators.pattern(/^\d{13}$/)]],
    email: ['', [Validators.email, Validators.maxLength(255)]],
    phone: ['', Validators.maxLength(50)],
    address: ['', Validators.maxLength(1000)],
    environment: ['test' as 'test' | 'prod', Validators.required],
  });
  readonly sequenceForm = this.fb.nonNullable.group({
    document_type: ['invoice' as SriDocumentType, Validators.required],
    establishment: ['001', [Validators.required, Validators.pattern(/^\d{3}$/)]],
    emission_point: ['001', [Validators.required, Validators.pattern(/^\d{3}$/)]],
    current_number: [0, [Validators.required, Validators.min(0), Validators.max(999999998)]],
    admin_password: ['', Validators.required],
  });
  readonly taxForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    percentage: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    sri_code: [''],
    active: [true],
  });
  readonly paymentMethodForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    sri_code: ['01' as SriPaymentCode, Validators.required],
    active: [true],
  });
  readonly paymentTermForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    days: [30, [Validators.required, Validators.min(1), Validators.max(3650)]],
    active: [true],
  });
  readonly warehouseForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(255)]],
    location: ['', Validators.maxLength(255)],
    active: [true],
  });
  readonly sriPaymentOptions: ReadonlyArray<{ value: SriPaymentCode; label: string }> = [
    { value: '01', label: '01 · Sin utilización del sistema financiero (efectivo)' },
    { value: '15', label: '15 · Compensación de deudas' },
    { value: '16', label: '16 · Tarjeta de débito' },
    { value: '17', label: '17 · Dinero electrónico' },
    { value: '18', label: '18 · Tarjeta prepago' },
    { value: '19', label: '19 · Tarjeta de crédito' },
    { value: '20', label: '20 · Otros con sistema financiero (transferencia)' },
    { value: '21', label: '21 · Endoso de títulos' },
  ];
  readonly certificateForm = this.fb.nonNullable.group({
    alias: [''],
    password: ['', Validators.required],
    key_password: [''],
    full_chain: [true],
    is_active: [true],
  });

  readonly selectedCompany = computed<Company | null>(() => {
    const companyId = this.selectedCompanyId();
    if (!companyId) {
      return null;
    }

    return this.companies().find((company) => company.id === companyId) ?? null;
  });

  readonly activeTaxes = computed(() => this.taxes().filter((tax) => tax.active));
  readonly inactiveTaxes = computed(() => this.taxes().filter((tax) => !tax.active));
  readonly activePaymentMethods = computed(() =>
    this.paymentMethods().filter((method) => method.active),
  );
  readonly activePaymentTerms = computed(() => this.paymentTerms().filter((term) => term.active));
  readonly activeWarehouses = computed(() =>
    this.warehouses().filter((warehouse) => warehouse.active),
  );

  constructor() {
    effect(() => {
      const company = this.selectedCompany();
      this.companyForm.reset(
        {
          name: company?.name ?? '',
          trade_name: company?.trade_name ?? '',
          ruc: company?.ruc ?? '',
          email: company?.email ?? '',
          phone: company?.phone ?? '',
          address: company?.address ?? '',
          environment: company?.environment ?? 'test',
        },
        { emitEvent: false },
      );
    });

    effect(() => {
      const shouldDisable =
        !this.canUpdateSettings() || !this.selectedCompany() || this.isSavingCompany();
      if (shouldDisable) {
        this.companyForm.disable({ emitEvent: false });
      } else {
        this.companyForm.enable({ emitEvent: false });
      }
    });

    effect(() => {
      const shouldDisable =
        !this.canUpdateSettings() || !this.selectedCompanyId() || this.isCreatingTax();
      if (shouldDisable) {
        this.taxForm.disable({ emitEvent: false });
      } else {
        this.taxForm.enable({ emitEvent: false });
      }
    });

    effect(() => {
      const policy = this.businessPolicy();
      if (!policy) return;
      this.businessPolicyForm.reset(
        {
          allow_credit_sales: policy.allow_credit_sales,
          price_mode: policy.price_mode,
          price_markup_percent:
            policy.price_markup_percent === null ? null : Number(policy.price_markup_percent),
          consider_purchase_discount: policy.consider_purchase_discount,
          lot_expiry_notice_days: policy.lot_expiry_notice_days,
        },
        { emitEvent: false },
      );
      this.notificationSelection.set(structuredClone(policy.notifications));
    });

    this.loadSettings();
  }

  selectSection(section: SettingSection): void {
    this.selectedSection.set(section);
    if (section === 'company' && this.auth.isAdmin()) this.loadSequences();
    if (section === 'business') this.loadBusinessPolicy();
    if (section === 'certificate') this.loadCertificates();
    if (section === 'payments') {
      this.loadPaymentMethods();
      this.loadPaymentTerms();
    }
    if (section === 'warehouses') this.loadWarehouses();
    if (section === 'mail') void this.loadMailSettings();
  }

  private async loadMailSettings(): Promise<void> {
    if (!this.desktopRuntime || !window.desktopMail) return;
    try {
      const status = await window.desktopMail.getStatus();
      this.mailStatus.set(status);
      this.mailForm.patchValue({
        host: status.host,
        port: status.port,
        username: status.username,
        fromAddress: status.fromAddress,
        fromName: status.fromName,
        encryption: status.encryption,
        frontendUrl: status.frontendUrl,
      });
    } catch {
      this.alerts.error('No se pudo leer la configuración segura de correo.');
    }
  }

  async saveMailSettings(): Promise<void> {
    if (!this.auth.isAdmin() || !this.desktopRuntime || !window.desktopMail) return;
    if (this.mailForm.invalid || this.isSavingMail()) {
      this.mailForm.markAllAsTouched();
      return;
    }
    this.isSavingMail.set(true);
    try {
      await window.desktopMail.save(this.mailForm.getRawValue());
      this.alerts.success('Configuración guardada con cifrado de Windows. La aplicación se reiniciará.');
    } catch (error) {
      this.alerts.error(error instanceof Error ? error.message : 'No se pudo guardar la configuración de correo.');
      this.isSavingMail.set(false);
    }
  }

  testMailSettings(): void {
    const recipient = this.mailTestRecipient().trim();
    if (!recipient || this.isTestingMail()) return;
    this.isTestingMail.set(true);
    this.http.post<{ message: string }>(`${APP_API.BASE_URL}/mail/test`, { email: recipient })
      .pipe(finalize(() => this.isTestingMail.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.alerts.success(response.message),
        error: (error: HttpErrorResponse) => this.alerts.error(
          typeof error.error?.message === 'string' ? error.error.message : 'No se pudo enviar el correo de prueba.',
        ),
      });
  }

  onCompanyChange(companyId: string): void {
    this.selectedCompanyId.set(companyId || null);
    this.loadTaxes(companyId || undefined);
    if (this.selectedSection() === 'company' && this.auth.isAdmin()) this.loadSequences();
    if (this.selectedSection() === 'business') this.loadBusinessPolicy();
    if (this.selectedSection() === 'certificate') this.loadCertificates();
    if (this.selectedSection() === 'payments') {
      this.loadPaymentMethods();
      this.loadPaymentTerms();
    }
    if (this.selectedSection() === 'warehouses') this.loadWarehouses();
  }

  isSectionSelected(section: SettingSection): boolean {
    return this.selectedSection() === section;
  }

  reloadSettings(): void {
    this.loadSettings();
  }

  hasNotificationChannel(
    event: BusinessNotificationEvent,
    channel: BusinessNotificationChannel,
  ): boolean {
    return this.notificationSelection()[event].includes(channel);
  }

  needsPriceMarkup(): boolean {
    return (
      this.businessPolicyForm.controls.price_mode.value === 'automatic' ||
      this.notificationSelection().price_suggestion.length > 0
    );
  }

  setNotificationChannel(
    event: BusinessNotificationEvent,
    channel: BusinessNotificationChannel,
    enabled: boolean,
  ): void {
    this.notificationSelection.update((current) => ({
      ...current,
      [event]: enabled
        ? [...new Set([...current[event], channel])]
        : current[event].filter((item) => item !== channel),
    }));
  }

  saveBusinessPolicy(): void {
    if (!this.canManageBusiness() || this.businessPolicyForm.invalid) {
      this.businessPolicyForm.markAllAsTouched();
      return;
    }
    const value = this.businessPolicyForm.getRawValue();
    if (this.needsPriceMarkup() && value.price_markup_percent === null) {
      this.businessPolicyError.set(
        'Define el porcentaje de recargo para automatizar o sugerir precios.',
      );
      return;
    }
    this.businessPolicyError.set('');
    this.isSavingBusinessPolicy.set(true);
    this.setupCatalogService
      .saveBusinessPolicy({
        ...value,
        notifications: this.notificationSelection(),
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSavingBusinessPolicy.set(false)),
      )
      .subscribe({
        next: (policy) => {
          this.businessPolicy.set(policy);
          this.alerts.success('Decisiones empresariales guardadas.');
        },
        error: (error: HttpErrorResponse) =>
          this.businessPolicyError.set(
            this.resolveApiError(error, 'No se pudieron guardar las decisiones empresariales.'),
          ),
      });
  }

  private loadBusinessPolicy(): void {
    void this.webPush
      .publicKey()
      .then((key) => this.pushConfigured.set(!!key))
      .catch(() => this.pushConfigured.set(false));
    this.isLoadingBusinessPolicy.set(true);
    this.businessPolicyError.set('');
    this.setupCatalogService
      .getBusinessPolicy()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoadingBusinessPolicy.set(false)),
      )
      .subscribe({
        next: (policy) => this.businessPolicy.set(policy),
        error: (error: HttpErrorResponse) =>
          this.businessPolicyError.set(
            this.resolveApiError(error, 'No se pudieron cargar las decisiones empresariales.'),
          ),
      });
  }

  saveCompany(): void {
    const companyId = this.selectedCompanyId();
    if (!companyId || !this.canUpdateSettings()) {
      return;
    }

    if (this.companyForm.invalid) {
      this.companyForm.markAllAsTouched();
      return;
    }

    const value = this.companyForm.getRawValue();
    const payload: UpdateCompanyRequest = {
      name: value.name.trim(),
      trade_name: this.normalizeOptionalString(value.trade_name),
      ruc: value.ruc.trim(),
      email: this.normalizeOptionalString(value.email),
      phone: this.normalizeOptionalString(value.phone),
      address: this.normalizeOptionalString(value.address),
      environment: value.environment,
    };

    this.isSavingCompany.set(true);
    this.setupCatalogService
      .updateCompany(companyId, payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSavingCompany.set(false)),
      )
      .subscribe({
        next: (updatedCompany) => {
          this.companies.update((companies) =>
            companies.map((company) =>
              company.id === updatedCompany.id ? updatedCompany : company,
            ),
          );
          this.alerts.success('Información de la empresa actualizada correctamente');
        },
        error: (error: HttpErrorResponse) => {
          this.alerts.error(this.resolveApiError(error, 'No se pudo actualizar la empresa'));
        },
      });
  }

  createPaymentMethod(): void {
    if (!this.canUpdateSettings() || this.paymentMethodForm.invalid) {
      this.paymentMethodForm.markAllAsTouched();
      return;
    }

    const value = this.paymentMethodForm.getRawValue();
    const payload: CreatePaymentMethodRequest = {
      name: value.name.trim(),
      sri_code: value.sri_code,
      active: value.active,
    };
    this.isCreatingPaymentMethod.set(true);
    this.setupCatalogService
      .createPaymentMethod(payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isCreatingPaymentMethod.set(false)),
      )
      .subscribe({
        next: (created) => {
          this.paymentMethods.update((items) => this.sortPaymentMethods([created, ...items]));
          this.paymentMethodForm.reset({ name: '', sri_code: '01', active: true });
          this.alerts.success('Forma de pago creada correctamente');
        },
        error: (error: HttpErrorResponse) =>
          this.alerts.error(this.resolveApiError(error, 'No se pudo crear la forma de pago')),
      });
  }

  togglePaymentMethodStatus(method: PaymentMethod): void {
    if (!this.canUpdateSettings() || this.updatingPaymentMethodId()) return;

    this.updatingPaymentMethodId.set(method.id);
    this.setupCatalogService
      .updatePaymentMethod(method.id, { active: !method.active })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.updatingPaymentMethodId.set(null)),
      )
      .subscribe({
        next: (updated) => {
          this.paymentMethods.update((items) =>
            this.sortPaymentMethods(items.map((item) => (item.id === updated.id ? updated : item))),
          );
          this.alerts.success(
            updated.active ? 'Forma de pago activada' : 'Forma de pago desactivada',
          );
        },
        error: (error: HttpErrorResponse) =>
          this.alerts.error(this.resolveApiError(error, 'No se pudo cambiar la forma de pago')),
      });
  }

  createPaymentTerm(): void {
    if (!this.canUpdateSettings() || this.paymentTermForm.invalid) {
      this.paymentTermForm.markAllAsTouched();
      return;
    }

    const value = this.paymentTermForm.getRawValue();
    const payload: CreatePaymentTermRequest = {
      name: value.name.trim(),
      days: Number(value.days),
      active: value.active,
    };
    this.isCreatingPaymentTerm.set(true);
    this.setupCatalogService
      .createPaymentTerm(payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isCreatingPaymentTerm.set(false)),
      )
      .subscribe({
        next: (created) => {
          this.paymentTerms.update((items) => this.sortPaymentTerms([created, ...items]));
          this.paymentTermForm.reset({ name: '', days: 30, active: true });
          this.alerts.success('Plazo de pago creado correctamente');
        },
        error: (error: HttpErrorResponse) =>
          this.alerts.error(this.resolveApiError(error, 'No se pudo crear el plazo de pago')),
      });
  }

  togglePaymentTermStatus(term: PaymentTerm): void {
    if (!this.canUpdateSettings() || this.updatingPaymentTermId()) return;

    this.updatingPaymentTermId.set(term.id);
    this.setupCatalogService
      .updatePaymentTerm(term.id, { active: !term.active })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.updatingPaymentTermId.set(null)),
      )
      .subscribe({
        next: (updated) => {
          this.paymentTerms.update((items) =>
            this.sortPaymentTerms(items.map((item) => (item.id === updated.id ? updated : item))),
          );
          this.alerts.success(
            updated.active ? 'Plazo de pago activado' : 'Plazo de pago desactivado',
          );
        },
        error: (error: HttpErrorResponse) =>
          this.alerts.error(this.resolveApiError(error, 'No se pudo cambiar el plazo de pago')),
      });
  }

  createWarehouse(): void {
    if (!this.canUpdateSettings() || this.warehouseForm.invalid) {
      this.warehouseForm.markAllAsTouched();
      return;
    }

    const value = this.warehouseForm.getRawValue();
    const payload: CreateWarehouseRequest = {
      name: value.name.trim(),
      location: this.normalizeOptionalString(value.location),
      active: value.active,
    };

    this.isCreatingWarehouse.set(true);
    this.setupCatalogService
      .createWarehouse(payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isCreatingWarehouse.set(false)),
      )
      .subscribe({
        next: (created) => {
          this.warehouses.update((items) => this.sortWarehouses([created, ...items]));
          this.warehouseForm.reset({ name: '', location: '', active: true });
          this.alerts.success('Bodega creada correctamente');
        },
        error: (error: HttpErrorResponse) =>
          this.alerts.error(this.resolveApiError(error, 'No se pudo crear la bodega')),
      });
  }

  toggleWarehouseStatus(warehouse: Warehouse): void {
    if (!this.canUpdateSettings() || this.updatingWarehouseId()) return;

    this.updatingWarehouseId.set(warehouse.id);
    this.setupCatalogService
      .updateWarehouse(warehouse.id, { active: !warehouse.active })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.updatingWarehouseId.set(null)),
      )
      .subscribe({
        next: (updated) => {
          this.warehouses.update((items) =>
            this.sortWarehouses(items.map((item) => (item.id === updated.id ? updated : item))),
          );
          this.alerts.success(updated.active ? 'Bodega activada' : 'Bodega desactivada');
        },
        error: (error: HttpErrorResponse) =>
          this.alerts.error(this.resolveApiError(error, 'No se pudo cambiar la bodega')),
      });
  }

  createTax(): void {
    if (!this.canUpdateSettings()) {
      return;
    }

    const companyId = this.selectedCompanyId();
    if (!companyId) {
      this.alerts.warning('Selecciona una empresa para crear impuestos.');
      return;
    }

    if (this.taxForm.invalid) {
      this.taxForm.markAllAsTouched();
      return;
    }

    const value = this.taxForm.getRawValue();
    const payload: CreateTaxRequest = {
      company_id: companyId,
      name: value.name.trim(),
      percentage: Number(value.percentage),
      sri_code: this.normalizeOptionalString(value.sri_code),
      active: value.active,
    };

    this.isCreatingTax.set(true);

    this.setupCatalogService
      .createTax(payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isCreatingTax.set(false)),
      )
      .subscribe({
        next: (createdTax) => {
          this.taxes.update((current) => this.sortTaxes([createdTax, ...current]));
          this.taxForm.reset({
            name: '',
            percentage: 0,
            sri_code: '',
            active: true,
          });
          this.alerts.success('Impuesto creado correctamente');
        },
        error: (error: HttpErrorResponse) => {
          this.alerts.error(this.resolveApiError(error, 'No se pudo crear el impuesto'));
        },
      });
  }

  toggleTaxStatus(tax: Tax): void {
    if (!this.canUpdateSettings() || this.updatingTaxId()) {
      return;
    }

    const active = !tax.active;
    this.updatingTaxId.set(tax.id);
    this.setupCatalogService
      .updateTax(tax.id, { active })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.updatingTaxId.set(null)),
      )
      .subscribe({
        next: (updatedTax) => {
          this.taxes.update((taxes) =>
            this.sortTaxes(taxes.map((item) => (item.id === updatedTax.id ? updatedTax : item))),
          );
          this.alerts.success(
            updatedTax.active
              ? 'Impuesto activado correctamente'
              : 'Impuesto desactivado correctamente',
          );
        },
        error: (error: HttpErrorResponse) => {
          this.alerts.error(
            this.resolveApiError(error, 'No se pudo cambiar el estado del impuesto'),
          );
        },
      });
  }

  onCertificateFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    this.certificateBase64.set('');
    this.certificateFileName.set(file?.name ?? '');
    if (!file) return;
    if (file.size > Setting.MAX_CERTIFICATE_BYTES) {
      this.certificateFileName.set('');
      (event.target as HTMLInputElement).value = '';
      this.alerts.warning('El certificado no puede superar 3 MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      this.certificateBase64.set(
        result.includes(',') ? result.slice(result.indexOf(',') + 1) : result,
      );
    };
    reader.onerror = () => this.alerts.error('No se pudo leer el archivo seleccionado');
    reader.readAsDataURL(file);
  }

  saveCertificate(): void {
    const companyId = this.selectedCompanyId();
    if (
      !companyId ||
      !this.certificateBase64() ||
      this.certificateForm.invalid ||
      !this.canUpdateSettings()
    ) {
      this.certificateForm.markAllAsTouched();
      if (!this.certificateBase64()) this.alerts.warning('Selecciona un certificado PKCS12');
      return;
    }

    const value = this.certificateForm.getRawValue();
    const payload: SaveCertificateRequest = {
      company_id: companyId,
      certificate_base64: this.certificateBase64(),
      password: value.password,
      key_password: this.normalizeOptionalString(value.key_password),
      alias: this.normalizeOptionalString(value.alias),
      keystore_type: 'pkcs12',
      full_chain: value.full_chain,
      is_active: value.is_active,
    };

    this.isSavingCertificate.set(true);
    this.setupCatalogService
      .saveCertificate(payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSavingCertificate.set(false)),
      )
      .subscribe({
        next: (saved) => {
          this.certificates.update((items) => [
            saved,
            ...items.map((item) => ({
              ...item,
              is_active: saved.is_active ? false : item.is_active,
            })),
          ]);
          this.certificateForm.reset({
            alias: '',
            password: '',
            key_password: '',
            full_chain: true,
            is_active: true,
          });
          this.certificateBase64.set('');
          this.certificateFileName.set('');
          this.alerts.success('Certificado registrado correctamente');
        },
        error: (error: HttpErrorResponse) =>
          this.alerts.error(this.resolveApiError(error, 'No se pudo registrar el certificado')),
      });
  }

  sequenceLabel(type: SriDocumentType): string {
    const labels: Record<SriDocumentType, string> = {
      invoice: 'Factura',
      credit_note: 'Nota de crédito',
      debit_note: 'Nota de débito',
      retention: 'Retención',
      remission: 'Guía de remisión',
    };
    return labels[type];
  }

  formatSequence(sequence: Sequence): string {
    return `${sequence.establishment}-${sequence.emission_point}-${String(sequence.current_number).padStart(9, '0')}`;
  }

  editSequence(sequence: Sequence): void {
    this.sequenceError.set('');
    this.sequenceForm.reset({
      document_type: sequence.document_type,
      establishment: sequence.establishment,
      emission_point: sequence.emission_point,
      current_number: sequence.current_number,
      admin_password: '',
    });
  }

  saveSequence(): void {
    if (!this.auth.isAdmin() || this.sequenceForm.invalid || this.isSavingSequence()) {
      this.sequenceForm.markAllAsTouched();
      return;
    }
    const payload: SaveSequenceRequest = this.sequenceForm.getRawValue();
    this.sequenceError.set('');
    this.isSavingSequence.set(true);
    this.setupCatalogService
      .saveSequence(payload)
      .pipe(
        finalize(() => {
          this.isSavingSequence.set(false);
          this.sequenceForm.controls.admin_password.reset('');
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (sequence) => {
          this.sequences.update((items) => {
            const other = items
              .filter((item) => item.id !== sequence.id)
              .map((item) =>
                item.document_type === sequence.document_type ? { ...item, active: false } : item,
              );
            return [...other, sequence].sort((a, b) =>
              a.document_type.localeCompare(b.document_type),
            );
          });
          this.alerts.success(
            'Secuencial actualizado. La siguiente emisión usará el número posterior.',
          );
        },
        error: (error: HttpErrorResponse) =>
          this.sequenceError.set(this.resolveApiError(error, 'No se pudo guardar el secuencial.')),
      });
  }

  getTaxFieldError(fieldName: 'name' | 'percentage'): string {
    const control = this.taxForm.get(fieldName);
    if (!control || !control.touched || !control.errors) {
      return '';
    }

    if (control.errors['required']) {
      return 'Este campo es obligatorio';
    }

    if (control.errors['minlength']) {
      return `Minimo ${control.errors['minlength'].requiredLength} caracteres`;
    }

    if (control.errors['min']) {
      return 'El valor minimo permitido es 0';
    }

    if (control.errors['max']) {
      return 'El valor maximo permitido es 100';
    }

    return 'Campo invalido';
  }

  getCompanyFieldError(fieldName: 'name' | 'ruc' | 'email'): string {
    const control = this.companyForm.get(fieldName);
    if (!control?.touched || !control.errors) {
      return '';
    }

    if (control.errors['required']) {
      return 'Este campo es obligatorio';
    }

    if (control.errors['minlength']) {
      return `Mínimo ${control.errors['minlength'].requiredLength} caracteres`;
    }

    if (control.errors['pattern']) {
      return 'El RUC debe contener exactamente 13 dígitos';
    }

    if (control.errors['email']) {
      return 'Ingresa un correo electrónico válido';
    }

    return 'Revisa el valor ingresado';
  }

  getEnvironmentLabel(environment?: 'test' | 'prod'): string {
    if (environment === 'prod') {
      return 'Produccion';
    }

    if (environment === 'test') {
      return 'Pruebas';
    }

    return 'No definido';
  }

  private loadSettings(): void {
    this.isLoading.set(true);
    this.error.set(null);

    this.setupCatalogService
      .listCompanies()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (companies) => {
          this.companies.set(companies);

          const currentCompanyId = this.selectedCompanyId();
          const defaultCompanyId =
            currentCompanyId && companies.some((company) => company.id === currentCompanyId)
              ? currentCompanyId
              : (companies[0]?.id ?? null);

          this.selectedCompanyId.set(defaultCompanyId);
          this.loadTaxes(defaultCompanyId ?? undefined);
          if (this.auth.isAdmin()) this.loadSequences();
          if (this.selectedSection() === 'business') this.loadBusinessPolicy();
        },
        error: () => {
          this.error.set('No se pudieron cargar las empresas');
          this.taxes.set([]);
          this.isLoading.set(false);
        },
      });
  }

  private loadTaxes(companyId?: string): void {
    if (!companyId) {
      this.taxes.set([]);
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);
    this.error.set(null);

    this.setupCatalogService
      .listTaxes(companyId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (taxes) => {
          this.taxes.set(this.sortTaxes(taxes));
          this.isLoading.set(false);
        },
        error: () => {
          this.error.set('No se pudieron cargar los impuestos');
          this.isLoading.set(false);
        },
      });
  }

  private loadSequences(): void {
    this.setupCatalogService
      .listSequences()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.sequences.set(items),
        error: (error: HttpErrorResponse) =>
          this.alerts.error(this.resolveApiError(error, 'No se pudieron cargar los secuenciales')),
      });
  }

  private loadCertificates(): void {
    this.setupCatalogService
      .listCertificates()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.certificates.set(items),
        error: (error: HttpErrorResponse) =>
          this.alerts.error(this.resolveApiError(error, 'No se pudieron cargar los certificados')),
      });
  }

  private loadPaymentMethods(): void {
    this.setupCatalogService
      .listPaymentMethods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.paymentMethods.set(this.sortPaymentMethods(items)),
        error: (error: HttpErrorResponse) =>
          this.alerts.error(
            this.resolveApiError(error, 'No se pudieron cargar las formas de pago'),
          ),
      });
  }

  private loadPaymentTerms(): void {
    this.setupCatalogService
      .listPaymentTerms()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.paymentTerms.set(this.sortPaymentTerms(items)),
        error: (error: HttpErrorResponse) =>
          this.alerts.error(
            this.resolveApiError(error, 'No se pudieron cargar los plazos de pago'),
          ),
      });
  }

  private loadWarehouses(): void {
    this.setupCatalogService
      .listWarehouses()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.warehouses.set(this.sortWarehouses(items)),
        error: (error: HttpErrorResponse) =>
          this.alerts.error(this.resolveApiError(error, 'No se pudieron cargar las bodegas')),
      });
  }

  private normalizeOptionalString(value: string): string | null {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private resolveApiError(error: HttpErrorResponse, fallbackMessage: string): string {
    const apiMessage = typeof error.error?.message === 'string' ? error.error.message : null;
    const validationMessage = extractValidationMessage(error.error?.errors);
    return apiMessage || validationMessage || fallbackMessage;
  }

  private sortTaxes(taxes: Tax[]): Tax[] {
    return [...taxes].sort((a, b) => {
      if (a.active !== b.active) {
        return a.active ? -1 : 1;
      }

      return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
    });
  }

  private sortPaymentMethods(items: PaymentMethod[]): PaymentMethod[] {
    return [...items].sort(
      (a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'es'),
    );
  }

  private sortPaymentTerms(items: PaymentTerm[]): PaymentTerm[] {
    return [...items].sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        a.days - b.days ||
        a.name.localeCompare(b.name, 'es'),
    );
  }

  private sortWarehouses(items: Warehouse[]): Warehouse[] {
    return [...items].sort(
      (a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'es'),
    );
  }
}

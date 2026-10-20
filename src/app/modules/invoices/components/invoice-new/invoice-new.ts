import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  ViewChild,
  WritableSignal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  finalize,
  forkJoin,
  map,
  of,
  Subject,
  startWith,
  switchMap,
} from 'rxjs';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { Auth } from '../../../auth/service/auth';
import { CreatePartnerRequest, Partner } from '../../../customers/models/customer.models';
import { CustomerService } from '../../../customers/services/customer';
import { Product, ProductInventorySummary } from '../../../products/models/product.models';
import { ProductService } from '../../../products/services/product.service';
import { Company, PaymentMethod, PaymentTerm, Tax } from '../../../settings/models/setup.models';
import { SetupCatalogService } from '../../../settings/services/setup-catalog.service';
import {
  CreateInvoicePayload,
  InvoicePreview,
  InvoicePreviewPayload,
} from '../../models/invoice.models';
import { InvoiceService } from '../../services/invoice.service';
import { InvoiceTotalsSummary } from '../invoice-totals-summary/invoice-totals-summary';
import { InvoiceProductResult } from '../invoice-product-result/invoice-product-result';
import { HasPendingChanges } from '../../../customers/guards/pending-customer-changes.guard';

export interface InvoiceTotals {
  grossSubtotal: number;
  discountTotal: number;
  subtotal: number;
  taxTotal: number;
  total: number;
}

type IdentificationType = 'ci' | 'ruc' | 'passport';

const FINAL_CONSUMER_IDENTIFICATION = '9999999999';

interface InvoiceItemRawValue {
  product_id: string;
  tax_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  discount: number;
  tax_included: boolean;
}

interface InvoiceLineCalculation {
  commercialSubtotal: number;
  discount: number;
  taxableBase: number;
  tax: number;
  total: number;
}

interface InvoiceDraft {
  invoice?: {
    partner_id?: string;
    is_final_consumer?: boolean;
    currency?: string;
    issue_now?: boolean;
    payment_method_id?: string;
    is_credit_sale?: boolean;
    payment_term_id?: string;
    items?: Partial<InvoiceItemRawValue>[];
  };
  customerSearch?: string;
}

@Component({
  selector: 'app-invoice-new',
  imports: [AppIcon,
    CommonModule,
    ReactiveFormsModule,
    CurrencyPipe,
    InvoiceTotalsSummary,
    InvoiceProductResult,
  ],
  templateUrl: './invoice-new.html',
  styleUrl: './invoice-new.css',
})
export class InvoiceNew implements HasPendingChanges {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly invoiceService = inject(InvoiceService);
  private readonly customerService = inject(CustomerService);
  private readonly productService = inject(ProductService);
  private readonly setupCatalogService = inject(SetupCatalogService);
  private submissionIdempotencyKey: string | null = null;
  private submissionFingerprint: string | null = null;
  private readonly draftStorageKey = 'the-precision.invoice-draft.v1';
  private submitted = false;
  private readonly productSearchRequests = new Subject<string>();

  @ViewChild('customerSearchInput') private customerSearchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('productSearchInput') private productSearchInput?: ElementRef<HTMLInputElement>;

  readonly customers = this.customerService.partners;
  readonly products = this.productService.products;
  readonly taxes = signal<Tax[]>([]);
  readonly paymentMethods = signal<PaymentMethod[]>([]);
  readonly paymentTerms = signal<PaymentTerm[]>([]);
  readonly company = signal<Company | null>(null);
  readonly isLoading = this.invoiceService.isLoading;
  readonly apiError = this.invoiceService.error;
  readonly isCreatingCustomer = signal(false);
  readonly customerCreateError = signal<string | null>(null);
  readonly totalsVersion = signal(0);
  readonly invoicePreview = signal<InvoicePreview | null>(null);
  readonly isPreviewLoading = signal(false);
  readonly previewError = signal<string | null>(null);
  readonly isRefreshingStock = signal(false);
  readonly isSubmitting = signal(false);
  readonly isOnline = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly draftRestored = signal(false);
  readonly isFinalConsumer = signal(false);
  readonly allowCreditSales = computed(() => this.company()?.allow_credit_sales === true);
  readonly activePaymentMethods = computed(() =>
    this.paymentMethods().filter((method) => method.active),
  );
  readonly activePaymentTerms = computed(() => this.paymentTerms().filter((term) => term.active));
  readonly canIssueInvoice = computed(() => this.auth.hasPermission(PERMISSIONS.DOCUMENTS_ISSUE));
  readonly canCreateCustomer = computed(() => this.auth.hasPermission(PERMISSIONS.PARTNERS_CREATE));

  readonly productSearch = signal('');
  readonly productSearchResults = signal<Product[]>([]);
  readonly isProductSearchLoading = signal(false);
  readonly productSearchError = signal<string | null>(null);
  readonly customerSearch = signal('');
  readonly activeProductIndex = signal(-1);
  readonly activeCustomerIndex = signal(-1);
  readonly showProductResults = signal(false);
  readonly showCustomerResults = signal(false);
  readonly inventoryByProductId = signal<Record<string, ProductInventorySummary>>({});
  readonly inventoryLoadingProductIds = signal<Set<string>>(new Set<string>());
  readonly inventoryFailedProductIds = signal<Set<string>>(new Set<string>());
  readonly defaultVatTax = computed(() => this.resolveDefaultVatTax());
  readonly finalConsumerLimitExceeded = computed(
    () => this.isFinalConsumer() && this.totals().total > 50,
  );
  readonly finalConsumerRemaining = computed(() => Math.max(0, 50 - this.totals().total));
  readonly stockValidationMessage = computed(() => {
    this.totalsVersion();

    for (let index = 0; index < this.items.controls.length; index += 1) {
      const product = this.getProductByItem(index);
      if (
        product &&
        this.isStockManagedProduct(product) &&
        this.getProductAvailableStock(product) === null
      ) {
        if (this.inventoryFailedProductIds().has(product.id)) {
          return `No se pudo consultar el stock de ${product.name}.`;
        }

        if (this.inventoryLoadingProductIds().has(product.id)) {
          return `Se esta consultando el stock de ${product.name}.`;
        }

        return `El stock de ${product.name} esta pendiente de consulta.`;
      }

      if (this.isItemOverStock(index)) {
        const stock = this.getItemAvailableStock(index);
        return `${product?.name ?? 'Producto'} tiene ${this.formatQuantity(stock ?? 0)} disponible(s).`;
      }
    }

    return null;
  });

  readonly invoiceForm = this.fb.nonNullable.group({
    partner_id: ['', [Validators.required]],
    is_final_consumer: [false],
    currency: ['USD'],
    payment_method_id: ['', Validators.required],
    is_credit_sale: [false],
    issue_now: [
      {
        value: this.auth.hasPermission(PERMISSIONS.DOCUMENTS_ISSUE),
        disabled: !this.auth.hasPermission(PERMISSIONS.DOCUMENTS_ISSUE),
      },
    ],
    payment_term_id: [{ value: '', disabled: true }, Validators.required],
    items: this.fb.array([]),
  });

  readonly newCustomerForm = this.fb.nonNullable.group({
    identification: ['', [Validators.required, Validators.minLength(10)]],
    name: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.email]],
    phone: [''],
    address: [''],
  });

  readonly selectedCustomer = computed(() => {
    const partnerId = this.invoiceForm.controls.partner_id.value;
    if (!partnerId) {
      return null;
    }

    return this.customers().find((customer) => customer.id === partnerId) ?? null;
  });

  readonly filteredProducts = computed(() => this.productSearchResults());

  readonly filteredCustomers = computed(() => {
    const query = this.normalizeSearch(this.customerSearch());
    const digitsTerm = this.onlyDigits(this.customerSearch());
    const customers = this.customers().filter((customer) => this.isCustomerType(customer));

    if (!query) {
      return customers.slice(0, 12);
    }

    return customers
      .filter((customer) => {
        const identificationDigits = this.onlyDigits(customer.identification);
        const name = this.normalizeSearch(customer.name);
        const email = this.normalizeSearch(customer.email);

        return (
          (digitsTerm.length > 0 && identificationDigits.includes(digitsTerm)) ||
          name.includes(query) ||
          email.includes(query)
        );
      })
      .slice(0, 20);
  });

  readonly showQuickCreateCustomer = computed(() => {
    if (this.isFinalConsumer()) return false;
    const query = this.customerSearch().trim();
    if (query.length < 3) {
      return false;
    }

    return this.filteredCustomers().length === 0;
  });

  private readonly localLineCalculations = computed<InvoiceLineCalculation[]>(() => {
    this.totalsVersion();

    return (this.items.getRawValue() as InvoiceItemRawValue[]).map((item) =>
      this.calculateLine(item),
    );
  });

  readonly totals = computed<InvoiceTotals>(() => {
    const preview = this.invoicePreview();
    const localLines = this.localLineCalculations();
    const localTotals = localLines.reduce(
      (totals, line) => ({
        grossSubtotal: totals.grossSubtotal + line.commercialSubtotal,
        discountTotal: totals.discountTotal + line.discount,
        subtotal: totals.subtotal + line.taxableBase,
        taxTotal: totals.taxTotal + line.tax,
        total: totals.total + line.total,
      }),
      { grossSubtotal: 0, discountTotal: 0, subtotal: 0, taxTotal: 0, total: 0 },
    );

    return {
      grossSubtotal: this.roundMoney(localTotals.grossSubtotal),
      discountTotal: this.roundMoney(localTotals.discountTotal),
      subtotal: Number(preview?.subtotal ?? this.roundMoney(localTotals.subtotal)),
      taxTotal: Number(preview?.tax_total ?? this.roundMoney(localTotals.taxTotal)),
      total: Number(preview?.total ?? this.roundMoney(localTotals.total)),
    };
  });

  constructor() {
    this.restoreDraft();
    this.initializeBuyerMode();
    this.trackInvoiceFormChanges();
    this.trackProductSearch();
    this.loadCatalogs();
  }

  @HostListener('window:online')
  onOnline(): void {
    this.isOnline.set(true);
    this.retryPreview();
  }

  @HostListener('window:offline')
  onOffline(): void {
    this.isOnline.set(false);
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasPendingChanges()) {
      event.preventDefault();
    }
  }

  @HostListener('document:keydown', ['$event'])
  onWorkspaceShortcut(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;

    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      this.onSubmit();
      return;
    }

    if (!event.altKey || event.ctrlKey || event.metaKey) return;

    const shortcut = event.key.toLowerCase();
    if (shortcut === 'c') {
      event.preventDefault();
      this.customerSearchInput?.nativeElement.focus();
    } else if (shortcut === 'p') {
      event.preventDefault();
      this.productSearchInput?.nativeElement.focus();
    }
  }

  get items(): FormArray {
    return this.invoiceForm.get('items') as FormArray;
  }

  onProductSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.productSearch.set(target?.value ?? '');
    this.showProductResults.set(true);
    this.activeProductIndex.set(-1);
    this.productSearchRequests.next(this.productSearch());
  }

  onProductSearchFocus(): void {
    this.showProductResults.set(true);
    if (this.filteredProducts().length === 0) this.productSearchRequests.next(this.productSearch());
  }

  onCustomerSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    const value = target?.value ?? '';
    const trimmed = value.trim();
    const previousValue = this.customerSearch().trim();
    const isNinesSequence = /^9{3,}$/.test(trimmed);
    const previousWasNinesSequence = /^9{3,}$/.test(previousValue);
    const isAddingDigits = trimmed.length > previousValue.length;
    const shouldAutocompleteFinalConsumer =
      isNinesSequence && (!previousWasNinesSequence || isAddingDigits);
    const normalizedValue = shouldAutocompleteFinalConsumer ? FINAL_CONSUMER_IDENTIFICATION : value;
    const isFinalConsumerIdentification = normalizedValue.trim() === FINAL_CONSUMER_IDENTIFICATION;

    if (target && shouldAutocompleteFinalConsumer) target.value = normalizedValue;
    this.customerSearch.set(normalizedValue);
    this.customerCreateError.set(null);
    this.activeCustomerIndex.set(-1);

    if (isFinalConsumerIdentification) {
      this.showCustomerResults.set(false);
      this.resetQuickCustomerForm();
      if (!this.isFinalConsumer()) {
        this.invoiceForm.controls.is_final_consumer.setValue(true);
        this.invoiceForm.controls.is_final_consumer.markAsDirty();
      }
      return;
    }

    if (this.isFinalConsumer()) {
      this.invoiceForm.controls.is_final_consumer.setValue(false);
      this.invoiceForm.controls.is_final_consumer.markAsDirty();
    }

    if (!trimmed) {
      this.invoiceForm.controls.partner_id.setValue('');
      this.showCustomerResults.set(false);
      this.resetQuickCustomerForm();
      return;
    }

    this.showCustomerResults.set(true);
    this.invoiceForm.controls.partner_id.setValue('');

    const digits = this.onlyDigits(value);
    if (digits.length > 0 && this.newCustomerForm.controls.identification.pristine) {
      this.newCustomerForm.controls.identification.setValue(digits, { emitEvent: false });
    }
  }

  closeProductResultsDelayed(): void {
    setTimeout(() => this.showProductResults.set(false), 120);
  }

  closeCustomerResultsDelayed(): void {
    setTimeout(() => this.showCustomerResults.set(false), 120);
  }

  onCustomerSearchKeydown(event: KeyboardEvent): void {
    this.handleSearchKeydown(
      event,
      this.filteredCustomers(),
      this.activeCustomerIndex,
      (customer) => this.selectCustomer(customer),
      this.showCustomerResults,
    );
  }

  onProductSearchKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && this.activeProductIndex() < 0 && this.productSearch().trim()) {
      event.preventDefault();
      this.scanBarcode(this.productSearch());
      return;
    }

    this.handleSearchKeydown(
      event,
      this.filteredProducts(),
      this.activeProductIndex,
      (product) => this.addProductFromSearch(product),
      this.showProductResults,
    );
  }

  getItemQuantityStep(index: number): string {
    const product = this.getProductByItem(index);
    if (!product?.allow_fractional_quantity) return '1';

    const precision = Math.min(6, Math.max(1, product.base_unit?.decimal_precision ?? 6));
    return (1 / 10 ** precision).toFixed(precision);
  }

  getItemQuantityLabel(index: number): string {
    const unit = this.getProductByItem(index)?.base_unit;
    return unit ? `Cantidad (${unit.symbol})` : 'Cantidad';
  }

  onSearchBlur(event: FocusEvent, kind: 'customer' | 'product'): void {
    const nextTarget = event.relatedTarget;
    const resultsId = kind === 'customer' ? 'invoice-customer-results' : 'invoice-product-results';
    const results = document.getElementById(resultsId);
    if (nextTarget instanceof Node && results?.contains(nextTarget)) return;
    this.closeSearchResults(kind);
  }

  onResultsFocusOut(event: FocusEvent, kind: 'customer' | 'product'): void {
    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof Node && (event.currentTarget as HTMLElement).contains(nextTarget))
      return;
    this.closeSearchResults(kind);
  }

  addProductFromSearch(product: Product): void {
    if (!this.canAddProductFromSearch(product)) {
      return;
    }

    const existingIndex = this.items.controls.findIndex(
      (item) =>
        this.normalizeOptionalString(item.get('product_id')?.value as string) === product.id,
    );

    if (existingIndex >= 0) {
      const group = this.items.at(existingIndex);
      const currentQty = Number(group.get('quantity')?.value ?? 0);
      const nextQty = this.roundTo(currentQty + 1, 6);
      if (this.isQuantityAboveStock(product, nextQty)) {
        return;
      }

      group.patchValue({ quantity: nextQty });
    } else {
      this.items.push(this.createItemGroup(product));
    }

    this.productSearch.set('');
    this.showProductResults.set(false);
    this.bumpTotalsVersion();
  }

  selectCustomer(customer: Partner): void {
    this.invoiceForm.controls.partner_id.setValue(customer.id);
    this.customerSearch.set(
      customer.identification ? `${customer.identification} - ${customer.name}` : customer.name,
    );
    this.showCustomerResults.set(false);
  }

  setBuyerMode(isFinalConsumer: boolean): void {
    if (this.isFinalConsumer() === isFinalConsumer) return;

    this.invoiceForm.controls.is_final_consumer.setValue(isFinalConsumer);
    this.invoiceForm.controls.is_final_consumer.markAsDirty();
    this.customerSearch.set(isFinalConsumer ? FINAL_CONSUMER_IDENTIFICATION : '');
  }

  createCustomerFromInvoice(): void {
    if (!this.canCreateCustomer()) {
      return;
    }

    if (this.newCustomerForm.invalid || !this.showQuickCreateCustomer()) {
      this.newCustomerForm.markAllAsTouched();
      return;
    }

    const value = this.newCustomerForm.getRawValue();
    const identification = this.onlyDigits(value.identification);
    if (!identification) {
      this.customerCreateError.set('Ingresa una cedula o RUC valido para continuar.');
      return;
    }

    const companyId = this.auth.currentUser()?.company_id;
    if (!companyId) {
      this.customerCreateError.set('No se detecto la compania del usuario autenticado.');
      return;
    }

    const payload: CreatePartnerRequest = {
      company_id: companyId,
      name: value.name.trim(),
      type: 'customer',
      identification,
      identification_type: this.resolveIdentificationType(identification),
      email: this.normalizeOptionalString(value.email),
      phone: this.normalizeOptionalString(value.phone),
      address: this.normalizeOptionalString(value.address),
      active: true,
    };

    this.customerCreateError.set(null);
    this.isCreatingCustomer.set(true);

    this.customerService
      .create(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (customer) => {
          this.selectCustomer(customer);
          this.newCustomerForm.reset({
            identification: '',
            name: '',
            email: '',
            phone: '',
            address: '',
          });
          this.isCreatingCustomer.set(false);
        },
        error: (error: HttpErrorResponse) => {
          const message =
            typeof error.error?.message === 'string'
              ? error.error.message
              : 'No se pudo crear el cliente desde esta vista.';
          this.customerCreateError.set(message);
          this.isCreatingCustomer.set(false);
        },
      });
  }

  removeItem(index: number): void {
    this.items.removeAt(index);
    this.bumpTotalsVersion();
  }

  getLineSubtotal(index: number): number {
    return this.localLineCalculations()[index]?.commercialSubtotal ?? 0;
  }

  getLineTax(index: number): number {
    const previewLine = this.invoicePreview()?.lines.find((line) => line.index === index);
    return Number(previewLine?.tax_amount ?? this.localLineCalculations()[index]?.tax ?? 0);
  }

  getLineTotal(index: number): number {
    const previewLine = this.invoicePreview()?.lines.find((line) => line.index === index);
    return Number(previewLine?.total ?? this.localLineCalculations()[index]?.total ?? 0);
  }

  getProductLabelByItem(index: number): string {
    const productId = this.normalizeOptionalString(
      this.items.at(index).get('product_id')?.value as string,
    );
    if (!productId) {
      return 'Item manual';
    }

    const product = this.products().find((item) => item.id === productId);
    return product?.name ?? 'Producto';
  }

  getProductStockLabel(product: Product): string {
    if (!this.isStockManagedProduct(product)) {
      return 'Servicio sin control de stock';
    }

    if (this.inventoryLoadingProductIds().has(product.id)) {
      return 'Consultando stock...';
    }

    if (this.inventoryFailedProductIds().has(product.id)) {
      return 'No se pudo consultar el stock';
    }

    const stock = this.getProductAvailableStock(product);
    if (stock === null) {
      return 'Stock pendiente de consulta';
    }

    return `Stock disponible: ${this.formatQuantity(stock)}`;
  }

  canAddProductFromSearch(product: Product): boolean {
    if (!this.isStockManagedProduct(product)) {
      return true;
    }

    const stock = this.getProductAvailableStock(product);
    if (stock === null) {
      return false;
    }

    const selectedQuantity = this.getSelectedProductQuantity(product.id);
    return selectedQuantity < stock;
  }

  getItemStockLabel(index: number): string {
    const product = this.getProductByItem(index);
    if (!product) {
      return 'Sin control de stock';
    }

    return this.getProductStockLabel(product);
  }

  getItemQuantityMax(index: number): number | null {
    const product = this.getProductByItem(index);
    if (!product || !this.isStockManagedProduct(product)) {
      return null;
    }

    return this.getProductAvailableStock(product);
  }

  getItemTaxLabel(index: number): string {
    const tax = this.resolveTax(this.items.at(index).get('tax_id')?.value as string);
    if (!tax || tax.percentage <= 0) {
      return 'Sin IVA';
    }

    const taxIncluded = Boolean(this.items.at(index).get('tax_included')?.value);
    return `${tax.name} ${this.formatPercentage(tax.percentage)} · ${taxIncluded ? 'incluido' : 'se suma'}`;
  }

  isItemOverStock(index: number): boolean {
    const product = this.getProductByItem(index);
    if (!product || !this.isStockManagedProduct(product)) {
      return false;
    }

    const quantity = this.normalizeNumber(this.items.at(index).get('quantity')?.value);
    return this.isQuantityAboveStock(product, quantity);
  }

  onSubmit(): void {
    if (this.isSubmitting() || !this.isOnline()) {
      return;
    }

    if (this.items.length === 0) {
      this.previewError.set(
        'Selecciona al menos un producto registrado antes de guardar la factura.',
      );
      setTimeout(() => this.productSearchInput?.nativeElement.focus());
      return;
    }

    if (this.invoiceForm.invalid) {
      this.invoiceForm.markAllAsTouched();
      setTimeout(() => this.focusFirstInvalidControl());
      return;
    }

    if (this.finalConsumerLimitExceeded()) {
      this.previewError.set(
        'Consumidor final admite hasta USD 50,00. Selecciona un cliente identificado para este total.',
      );
      return;
    }

    this.isSubmitting.set(true);
    this.refreshSelectedInventoriesBeforeSubmit(
      () => this.createInvoice(),
      () => this.isSubmitting.set(false),
    );
  }

  goBack(): void {
    void this.router.navigate(['/invoices']);
  }

  hasPendingChanges(): boolean {
    if (this.submitted) return false;

    return (
      this.invoiceForm.dirty ||
      this.newCustomerForm.dirty ||
      this.items.length > 0 ||
      this.customerSearch().trim().length > 0 ||
      this.productSearch().trim().length > 0
    );
  }

  confirmDiscardChanges(): boolean {
    return window.confirm('Hay cambios sin guardar en esta factura. ¿Deseas descartarlos?');
  }

  retryPreview(): void {
    const payload = this.buildPreviewPayload();
    if (!payload || !this.isOnline()) return;

    this.isPreviewLoading.set(true);
    this.previewError.set(null);
    this.invoiceService
      .preview(payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isPreviewLoading.set(false)),
      )
      .subscribe({
        next: (preview) => this.invoicePreview.set(preview),
        error: (error: HttpErrorResponse) => {
          this.previewError.set(
            typeof error.error?.message === 'string'
              ? error.error.message
              : 'No se pudo recalcular. Revisa tu conexión y vuelve a intentar.',
          );
        },
      });
  }

  private createInvoice(): void {
    const calculationPayload = this.buildPreviewPayload();
    if (
      this.stockValidationMessage() ||
      !calculationPayload ||
      !this.invoicePreview() ||
      this.previewError()
    ) {
      this.invoiceForm.markAllAsTouched();
      this.isSubmitting.set(false);
      return;
    }

    const companyId = this.auth.currentUser()?.company_id;
    if (!companyId) {
      this.isSubmitting.set(false);
      return;
    }

    const value = this.invoiceForm.getRawValue();

    const payload: CreateInvoicePayload = {
      company_id: companyId,
      partner_id: value.is_final_consumer ? null : value.partner_id,
      is_final_consumer: value.is_final_consumer,
      currency: value.currency,
      issue_now: this.canIssueInvoice() ? value.issue_now : false,
      sale_condition: value.is_final_consumer || !value.is_credit_sale ? 'cash' : 'credit',
      payment_term_id:
        value.is_final_consumer || !value.is_credit_sale ? null : value.payment_term_id,
      payment_method_id: value.payment_method_id,
      items: calculationPayload.items,
    };

    const fingerprint = JSON.stringify(payload);
    if (this.submissionFingerprint !== fingerprint) {
      this.submissionFingerprint = fingerprint;
      this.submissionIdempotencyKey = crypto.randomUUID();
    }

    this.invoiceService
      .create(payload, this.submissionIdempotencyKey ?? crypto.randomUUID())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        next: () => {
          this.submitted = true;
          this.clearDraft();
          this.submissionFingerprint = null;
          this.submissionIdempotencyKey = null;
          void this.router.navigate(['/invoices']);
        },
        error: () => undefined,
      });
  }

  private createItemGroup(product?: Product) {
    const quantityValidators = [Validators.required, Validators.min(0.000001)];
    if (product && !product.allow_fractional_quantity) {
      quantityValidators.push(Validators.pattern(/^\d+$/));
    }

    return this.fb.nonNullable.group({
      product_id: [product?.id ?? ''],
      tax_id: [this.resolveInitialTaxId(product)],
      description: [product?.name ?? '', [Validators.required, Validators.minLength(3)]],
      quantity: [1, quantityValidators],
      unit_price: [
        this.roundMoney(Number(product?.price ?? 0)),
        [Validators.required, Validators.min(0)],
      ],
      discount: [0, [Validators.min(0)]],
      tax_included: [Boolean(product?.tax_included)],
    });
  }

  private trackProductSearch(): void {
    this.productSearchRequests
      .pipe(
        startWith(''),
        debounceTime(250),
        map((term) => term.trim()),
        distinctUntilChanged(),
        switchMap((term) => {
          this.isProductSearchLoading.set(true);
          this.productSearchError.set(null);

          return this.productService.search(term, term ? 20 : 12).pipe(
            catchError(() => {
              this.productSearchError.set('No se pudo consultar el catálogo. Intenta nuevamente.');
              return of([] as Product[]);
            }),
            finalize(() => this.isProductSearchLoading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((products) => {
        this.productSearchResults.set(products);
        this.activeProductIndex.set(-1);
      });
  }

  private scanBarcode(value: string): void {
    const barcode = value.trim();
    if (!barcode) return;

    this.isProductSearchLoading.set(true);
    this.productSearchError.set(null);
    this.productService
      .findByBarcode(barcode)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProductSearchLoading.set(false)),
      )
      .subscribe({
        next: (product) => {
          this.productSearchResults.set([product]);
          this.addProductFromSearch(product);
          setTimeout(() => this.productSearchInput?.nativeElement.focus());
        },
        error: (error: HttpErrorResponse) => {
          this.productSearchError.set(
            error.status === 404
              ? `No existe un producto activo con el código ${barcode}.`
              : 'No se pudo leer el código. Intenta nuevamente.',
          );
          this.showProductResults.set(true);
        },
      });
  }

  private loadCatalogs(): void {
    this.customerService
      .list({ type: 'customer' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();

    const companyId = this.auth.currentUser()?.company_id;
    this.setupCatalogService
      .listTaxes(companyId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((taxes) => {
        this.taxes.set(taxes.filter((tax) => tax.active));
        this.applyDefaultVatToManualItems();
      });

    this.setupCatalogService
      .listCompanies()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((companies) => {
        this.company.set(
          companies.find((company) => company.id === companyId) ?? companies[0] ?? null,
        );
        if (!this.allowCreditSales()) {
          this.invoiceForm.controls.is_credit_sale.setValue(false, { emitEvent: false });
        }
        this.updateCreditControls();
      });

    this.setupCatalogService
      .listPaymentMethods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((methods) => {
        this.paymentMethods.set(methods);
        const selectedId = this.invoiceForm.controls.payment_method_id.value;
        if (
          !methods.some((method) => method.id === selectedId && method.active) &&
          methods.filter((method) => method.active).length === 1
        ) {
          this.invoiceForm.controls.payment_method_id.setValue(
            methods.find((method) => method.active)?.id ?? '',
          );
        }
      });

    this.setupCatalogService
      .listPaymentTerms()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((terms) => {
        this.paymentTerms.set(terms.filter((term) => term.active));
        const selectedId = this.invoiceForm.controls.payment_term_id.value;
        if (!terms.some((term) => term.id === selectedId && term.active)) {
          this.invoiceForm.controls.payment_term_id.setValue('', { emitEvent: false });
        }
        this.updateCreditControls();
      });
  }

  private trackInvoiceFormChanges(): void {
    this.invoiceForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.bumpTotalsVersion();
      this.invoicePreview.set(null);
      this.previewError.set(null);
      this.persistDraft();
    });

    this.invoiceForm.valueChanges
      .pipe(
        startWith(this.invoiceForm.getRawValue()),
        debounceTime(250),
        map(() => this.buildPreviewPayload()),
        distinctUntilChanged(
          (previous, current) => JSON.stringify(previous) === JSON.stringify(current),
        ),
        switchMap((payload) => {
          if (!payload) {
            this.isPreviewLoading.set(false);
            return of(null);
          }

          this.isPreviewLoading.set(true);
          this.previewError.set(null);

          return this.invoiceService.preview(payload).pipe(
            catchError((error: HttpErrorResponse) => {
              const message =
                typeof error.error?.message === 'string'
                  ? error.error.message
                  : 'No se pudo calcular la vista previa de la factura.';
              this.previewError.set(message);
              return of(null);
            }),
            finalize(() => this.isPreviewLoading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((preview) => this.invoicePreview.set(preview));
  }

  private initializeBuyerMode(): void {
    this.applyBuyerMode(this.invoiceForm.controls.is_final_consumer.value);
    this.invoiceForm.controls.is_final_consumer.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((isFinalConsumer) => this.applyBuyerMode(isFinalConsumer));
    this.invoiceForm.controls.is_credit_sale.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.updateCreditControls());
  }

  private applyBuyerMode(isFinalConsumer: boolean): void {
    this.isFinalConsumer.set(isFinalConsumer);
    const partnerControl = this.invoiceForm.controls.partner_id;

    if (isFinalConsumer) {
      partnerControl.clearValidators();
      partnerControl.setValue('', { emitEvent: false });
      this.showCustomerResults.set(false);
      this.resetQuickCustomerForm();
      this.invoiceForm.controls.is_credit_sale.setValue(false, { emitEvent: false });
    } else {
      partnerControl.setValidators([Validators.required]);
    }

    partnerControl.updateValueAndValidity({ emitEvent: false });
    this.updateCreditControls();
  }

  private updateCreditControls(): void {
    const termControl = this.invoiceForm.controls.payment_term_id;
    if (this.company() === null) {
      termControl.disable({ emitEvent: false });
      return;
    }

    const enabled =
      this.allowCreditSales() &&
      !this.isFinalConsumer() &&
      this.invoiceForm.controls.is_credit_sale.value;

    if (enabled) {
      termControl.enable({ emitEvent: false });
      return;
    }

    termControl.setValue('', { emitEvent: false });
    termControl.disable({ emitEvent: false });
  }

  private resetQuickCustomerForm(): void {
    this.newCustomerForm.reset({ identification: '', name: '', email: '', phone: '', address: '' });
    this.customerCreateError.set(null);
  }

  private buildPreviewPayload(): InvoicePreviewPayload | null {
    if (this.items.length === 0 || this.items.invalid) {
      return null;
    }

    const rawItems = this.items.getRawValue() as InvoiceItemRawValue[];

    return {
      currency: 'USD',
      items: rawItems.map((item) => ({
        product_id: item.product_id || null,
        tax_id: item.tax_id || null,
        description: item.description.trim(),
        quantity: this.serializeDecimal(item.quantity, 6),
        unit_price: this.serializeDecimal(item.unit_price, 6),
        discount: this.serializeDecimal(item.discount ?? 0, 2),
        tax_included: Boolean(item.tax_included),
      })),
    };
  }

  private calculateLine(item: InvoiceItemRawValue): InvoiceLineCalculation {
    const quantity = Math.max(0, this.normalizeNumber(item.quantity));
    const unitPrice = Math.max(0, this.normalizeNumber(item.unit_price));
    const commercialSubtotal = this.roundMoney(quantity * unitPrice);
    const requestedDiscount = Math.max(0, this.roundMoney(this.normalizeNumber(item.discount)));
    const discount = Math.min(commercialSubtotal, requestedDiscount);
    const amountAfterDiscount = this.roundMoney(commercialSubtotal - discount);
    const taxRate = Math.max(0, this.normalizeNumber(this.resolveTax(item.tax_id)?.percentage));

    if (item.tax_included && taxRate > 0) {
      const taxableBase = this.roundMoney(amountAfterDiscount / (1 + taxRate / 100));
      const tax = this.roundMoney(amountAfterDiscount - taxableBase);

      return { commercialSubtotal, discount, taxableBase, tax, total: amountAfterDiscount };
    }

    const taxableBase = amountAfterDiscount;
    const tax = this.roundMoney(taxableBase * (taxRate / 100));

    return {
      commercialSubtotal,
      discount,
      taxableBase,
      tax,
      total: this.roundMoney(taxableBase + tax),
    };
  }

  private resolveTax(taxId?: string | null): Tax | null {
    const normalizedTaxId = this.normalizeOptionalString(taxId);
    if (!normalizedTaxId) {
      return null;
    }

    return this.taxes().find((tax) => String(tax.id) === normalizedTaxId) ?? null;
  }

  private resolveDefaultVatTax(): Tax | null {
    const activeTaxes = this.taxes().filter((tax) => tax.active && tax.percentage > 0);
    const vatTax = activeTaxes.find((tax) => {
      const name = this.normalizeSearch(tax.name);
      return name.includes('iva');
    });

    return vatTax ?? activeTaxes[0] ?? null;
  }

  private resolveInitialTaxId(product?: Product): string {
    const defaultVatTax = this.defaultVatTax();
    if (!product) {
      return defaultVatTax?.id ?? '';
    }

    const productTaxId = this.normalizeOptionalString(product.tax_id);
    const productAppliesVat = this.resolveProductVatFlag(product);
    if (productTaxId) {
      return productTaxId;
    }

    if (productAppliesVat === true) {
      return defaultVatTax?.id ?? '';
    }

    return '';
  }

  private applyDefaultVatToManualItems(): void {
    const defaultVatTax = this.defaultVatTax();
    if (!defaultVatTax) {
      return;
    }

    for (const item of this.items.controls) {
      const productId = this.normalizeOptionalString(item.get('product_id')?.value as string);
      const taxId = this.normalizeOptionalString(item.get('tax_id')?.value as string);
      if (taxId) {
        continue;
      }

      const product = productId
        ? this.products().find((current) => current.id === productId)
        : null;
      if (!product || this.shouldApplyDefaultVatToProduct(product)) {
        item.get('tax_id')?.setValue(defaultVatTax.id);
      }
    }
  }

  private shouldApplyDefaultVatToProduct(product: Product): boolean {
    return this.resolveProductVatFlag(product) === true;
  }

  private resolveProductVatFlag(product: Product): boolean | null {
    const record = product as unknown as Record<string, unknown>;
    const keys = ['has_iva', 'applies_iva', 'taxable', 'is_taxable', 'charges_iva', 'charges_tax'];

    for (const key of keys) {
      const value = record[key];
      if (typeof value === 'boolean') {
        return value;
      }

      if (typeof value === 'string') {
        const normalized = this.normalizeSearch(value);
        if (['true', '1', 'si', 'yes'].includes(normalized)) {
          return true;
        }

        if (['false', '0', 'no'].includes(normalized)) {
          return false;
        }
      }
    }

    return null;
  }

  private getProductByItem(index: number): Product | null {
    const productId = this.normalizeOptionalString(
      this.items.at(index).get('product_id')?.value as string,
    );
    if (!productId) {
      return null;
    }

    return this.products().find((product) => product.id === productId) ?? null;
  }

  private isStockManagedProduct(product: Product): boolean {
    return product.type !== 'service' && product.track_inventory !== false;
  }

  private getProductAvailableStock(product: Product): number | null {
    const summary = this.inventoryByProductId()[product.id] ?? null;
    if (!summary) {
      const catalogStock = this.normalizeNullableNumber(product.available_stock);
      return catalogStock !== null ? Math.max(0, catalogStock) : null;
    }

    const directAvailable = this.normalizeNullableNumber(summary.available_stock);
    if (directAvailable !== null) {
      return Math.max(0, directAvailable);
    }

    const stock = this.normalizeNullableNumber(summary.stock);
    if (stock === null) {
      return null;
    }

    const reservedStock = this.normalizeNullableNumber(summary.reserved_stock) ?? 0;
    return Math.max(0, stock - reservedStock);
  }

  private loadInventoryForProducts(products: Product[]): void {
    for (const product of products) {
      if (!this.isStockManagedProduct(product)) {
        continue;
      }

      if (
        this.inventoryByProductId()[product.id] ||
        this.inventoryLoadingProductIds().has(product.id)
      ) {
        continue;
      }

      this.markInventoryFailed(product.id, false);
      this.markInventoryLoading(product.id, true);
      this.productService
        .getInventorySnapshot(product.id)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.markInventoryLoading(product.id, false)),
        )
        .subscribe({
          next: (inventory) => {
            this.inventoryByProductId.update((current) => ({
              ...current,
              [product.id]: inventory.summary,
            }));
            this.markInventoryFailed(product.id, false);
            this.bumpTotalsVersion();
          },
          error: () => {
            this.markInventoryFailed(product.id, true);
            this.bumpTotalsVersion();
          },
        });
    }
  }

  private refreshSelectedInventoriesBeforeSubmit(
    onSuccess: () => void,
    onFailure: () => void,
  ): void {
    const products = this.getSelectedStockManagedProducts();
    if (products.length === 0) {
      onSuccess();
      return;
    }

    this.isRefreshingStock.set(true);
    for (const product of products) {
      this.markInventoryLoading(product.id, true);
      this.markInventoryFailed(product.id, false);
    }

    forkJoin(
      products.map((product) =>
        this.productService.getInventorySnapshot(product.id).pipe(
          map((inventory) => ({
            product,
            summary: inventory.summary,
            failed: false,
          })),
          catchError(() =>
            of({
              product,
              summary: null,
              failed: true,
            }),
          ),
          finalize(() => this.markInventoryLoading(product.id, false)),
        ),
      ),
    )
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isRefreshingStock.set(false)),
      )
      .subscribe((results) => {
        let hasFailedInventory = false;

        for (const result of results) {
          if (result.failed || !result.summary) {
            hasFailedInventory = true;
            this.markInventoryFailed(result.product.id, true);
            continue;
          }

          this.inventoryByProductId.update((current) => ({
            ...current,
            [result.product.id]: result.summary,
          }));
          this.markInventoryFailed(result.product.id, false);
        }

        this.bumpTotalsVersion();

        if (hasFailedInventory) {
          this.invoiceForm.markAllAsTouched();
          onFailure();
          return;
        }

        onSuccess();
      });
  }

  private persistDraft(): void {
    if (typeof sessionStorage === 'undefined' || this.submitted) return;

    try {
      sessionStorage.setItem(
        this.draftStorageKey,
        JSON.stringify({
          invoice: this.invoiceForm.getRawValue(),
          customerSearch: this.customerSearch(),
        }),
      );
    } catch {
      // La protección de navegación sigue activa si el almacenamiento está bloqueado.
    }
  }

  private restoreDraft(): void {
    if (typeof sessionStorage === 'undefined') return;

    try {
      const stored = sessionStorage.getItem(this.draftStorageKey);
      if (!stored) return;

      const draft = JSON.parse(stored) as InvoiceDraft;
      const draftItems = Array.isArray(draft.invoice?.items) ? draft.invoice.items : [];
      for (const item of draftItems) {
        if (!this.normalizeOptionalString(item.product_id)) continue;
        this.items.push(this.createItemGroup());
        this.items.at(this.items.length - 1).patchValue(item, { emitEvent: false });
      }
      this.invoiceForm.patchValue(
        {
          partner_id: draft.invoice?.partner_id ?? '',
          is_final_consumer: draft.invoice?.is_final_consumer ?? false,
          currency: draft.invoice?.currency ?? 'USD',
          issue_now: draft.invoice?.issue_now ?? this.canIssueInvoice(),
          payment_method_id: draft.invoice?.payment_method_id ?? '',
          is_credit_sale: draft.invoice?.is_credit_sale ?? false,
          payment_term_id: draft.invoice?.payment_term_id ?? '',
        },
        { emitEvent: false },
      );
      this.customerSearch.set(draft.customerSearch ?? '');
      this.invoiceForm.markAsDirty();
      this.draftRestored.set(true);
    } catch {
      this.clearDraft();
    }
  }

  private clearDraft(): void {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.removeItem(this.draftStorageKey);
  }

  private handleSearchKeydown<T>(
    event: KeyboardEvent,
    options: T[],
    activeIndex: WritableSignal<number>,
    select: (option: T) => void,
    expanded: WritableSignal<boolean>,
  ): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      expanded.set(false);
      activeIndex.set(-1);
      return;
    }
    if (options.length === 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      expanded.set(true);
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      activeIndex.set((activeIndex() + direction + options.length) % options.length);
    } else if (event.key === 'Enter' && activeIndex() >= 0) {
      event.preventDefault();
      select(options[activeIndex()]);
      activeIndex.set(-1);
    }
  }

  private focusFirstInvalidControl(): void {
    document
      .querySelector<HTMLElement>(
        'app-invoice-new input.ng-invalid, app-invoice-new select.ng-invalid',
      )
      ?.focus();
  }

  private closeSearchResults(kind: 'customer' | 'product'): void {
    if (kind === 'customer') {
      this.showCustomerResults.set(false);
      this.activeCustomerIndex.set(-1);
    } else {
      this.showProductResults.set(false);
      this.activeProductIndex.set(-1);
    }
  }

  private getSelectedStockManagedProducts(): Product[] {
    const productIds = new Set<string>();
    const products: Product[] = [];

    for (const item of this.items.controls) {
      const productId = this.normalizeOptionalString(item.get('product_id')?.value as string);
      if (!productId || productIds.has(productId)) {
        continue;
      }

      const product = this.products().find((current) => current.id === productId);
      if (!product || !this.isStockManagedProduct(product)) {
        continue;
      }

      productIds.add(product.id);
      products.push(product);
    }

    return products;
  }

  private markInventoryLoading(productId: string, isLoading: boolean): void {
    this.inventoryLoadingProductIds.update((current) => {
      const next = new Set(current);
      if (isLoading) {
        next.add(productId);
      } else {
        next.delete(productId);
      }

      return next;
    });
  }

  private markInventoryFailed(productId: string, hasFailed: boolean): void {
    this.inventoryFailedProductIds.update((current) => {
      const next = new Set(current);
      if (hasFailed) {
        next.add(productId);
      } else {
        next.delete(productId);
      }

      return next;
    });
  }

  private getItemAvailableStock(index: number): number | null {
    const product = this.getProductByItem(index);
    return product ? this.getProductAvailableStock(product) : null;
  }

  private getSelectedProductQuantity(productId: string): number {
    return this.items.controls.reduce((total, item) => {
      const itemProductId = this.normalizeOptionalString(item.get('product_id')?.value as string);
      if (itemProductId !== productId) {
        return total;
      }

      return total + this.normalizeNumber(item.get('quantity')?.value);
    }, 0);
  }

  private isQuantityAboveStock(product: Product, quantity: number): boolean {
    if (!this.isStockManagedProduct(product)) {
      return false;
    }

    const stock = this.getProductAvailableStock(product);
    return stock !== null && quantity > stock;
  }

  private isCustomerType(customer: Partner): boolean {
    const type = typeof customer.type === 'string' ? customer.type.toLowerCase() : '';
    return type === 'customer';
  }

  private normalizeSearch(value: unknown): string {
    return String(value ?? '')
      .toLowerCase()
      .trim();
  }

  private onlyDigits(value: unknown): string {
    return String(value ?? '').replace(/\D/g, '');
  }

  private normalizeNumber(value: unknown): number {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string') {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : 0;
    }

    return 0;
  }

  private normalizeNullableNumber(value: unknown): number | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }

    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string') {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    }

    return null;
  }

  private resolveIdentificationType(identification: string): IdentificationType {
    if (identification.length === 10) {
      return 'ci';
    }

    if (identification.length === 13) {
      return 'ruc';
    }

    return 'passport';
  }

  private normalizeOptionalString(value: unknown): string | null {
    const trimmed = String(value ?? '').trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private roundMoney(value: number): number {
    return this.roundTo(value, 2);
  }

  private roundTo(value: number, decimals: number): number {
    const factor = 10 ** decimals;
    return Math.round((value + Number.EPSILON) * factor) / factor;
  }

  private serializeDecimal(value: unknown, scale: number): string {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      return '0';
    }

    const fixed = numeric.toFixed(scale);
    const normalized = fixed.replace(/(\.\d*?[1-9])0+$|\.0+$/u, '$1');

    return normalized || '0';
  }

  private formatQuantity(value: number): string {
    return new Intl.NumberFormat('es-EC', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 6,
    }).format(value);
  }

  private formatPercentage(value: number): string {
    return (
      new Intl.NumberFormat('es-EC', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(value) + '%'
    );
  }

  private bumpTotalsVersion(): void {
    this.totalsVersion.update((value) => value + 1);
  }
}

import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Injector,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FormField, applyEach, form, min, required, submit } from '@angular/forms/signals';
import {
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  finalize,
  firstValueFrom,
  forkJoin,
  of,
  switchMap,
  timer,
} from 'rxjs';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';
import { Auth } from '../../../auth/service/auth';
import { Partner } from '../../../customers/models/customer.models';
import { CustomerService } from '../../../customers/services/customer';
import { Invoice, InvoicePreview } from '../../../invoices/models/invoice.models';
import { InvoiceService } from '../../../invoices/services/invoice.service';
import { Product } from '../../../products/models/product.models';
import { ProductService } from '../../../products/services/product.service';
import {
  CashMovementType,
  CashRegister,
  CashSession,
  CashSessionReport,
  PosCartLine,
  PosPromotion,
  CustomerCredit,
  PosPaymentLine,
  PosSalePayload,
  PosSaleResult,
  PosSetup,
} from '../../models/pos.models';
import { PosService } from '../../services/pos.service';
import { TicketPrinterService } from '../../services/ticket-printer.service';

type PosDialog =
  'opening' | 'payment' | 'movement' | 'closing' | 'suspended' | 'customer' | 'refund' | null;

@Component({
  selector: 'app-pos',
  imports: [AppIcon, PaginateTableDirective, CommonModule, FormField, FocusTrapDirective, RouterLink],
  templateUrl: './pos.html',
  styleUrl: './pos.css',
})
export class Pos implements OnInit {
  private readonly pos = inject(PosService);
  private readonly ticketPrinter = inject(TicketPrinterService);
  private readonly productsService = inject(ProductService);
  private readonly customersService = inject(CustomerService);
  private readonly invoices = inject(InvoiceService);
  private readonly auth = inject(Auth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly productQueries = new Subject<string>();
  private readonly customerQueries = new Subject<string>();
  private readonly previewRequests = new Subject<void>();
  private clockTimer?: ReturnType<typeof setInterval>;
  private saleKey: string | null = null;
  private catalogPrefetchStarted = false;
  private suppressProductOptionsOnce = false;

  @ViewChild('scanInput') private scanInput?: ElementRef<HTMLInputElement>;
  @ViewChild('customerInput') private customerInput?: ElementRef<HTMLInputElement>;
  @ViewChild('productCombobox') private productCombobox?: ElementRef<HTMLElement>;
  @ViewChild('customerCombobox') private customerCombobox?: ElementRef<HTMLElement>;

  readonly setup = signal<PosSetup | null>(null);
  readonly registers = signal<CashRegister[]>([]);
  private readonly registersLoaded = signal(false);
  readonly session = signal<CashSession | null>(null);
  readonly cart = signal<PosCartLine[]>([]);
  readonly preview = signal<InvoicePreview | null>(null);
  readonly productResults = signal<Product[]>([]);
  readonly customerResults = signal<Partner[]>([]);
  readonly defaultProducts = signal<Product[]>([]);
  readonly defaultCustomers = signal<Partner[]>([]);
  readonly productOptionsOpen = signal(false);
  readonly customerOptionsOpen = signal(false);
  readonly selectedCustomer = signal<Partner | null>(null);
  readonly customerCredits = signal<CustomerCredit[]>([]);
  readonly customerCreditTotal = signal(0);
  readonly creditsLoading = signal(false);
  readonly advanceAmount = signal(0);
  readonly keepExcessAsAdvance = signal(false);
  readonly suspendedSales = signal<Invoice[]>([]);
  readonly refundableSales = signal<Invoice[]>([]);
  readonly refundSale = signal<Invoice | null>(null);
  readonly refundConfirmation = signal<string | null>(null);
  readonly refundCreditNoteSource = signal<{ invoice: string; refund: string } | null>(null);
  readonly resumedDocumentId = signal<string | null>(null);
  readonly result = signal<PosSaleResult | null>(null);
  readonly lastSaleVisible = signal(true);
  readonly promotions = signal<PosPromotion[]>([]);
  readonly promotionsEnabled = signal(true);
  readonly promotionsLoadFailed = signal(false);
  readonly promotionsLoaded = signal(false);
  readonly promotionsOpen = signal(false);

  @HostListener('document:click', ['$event'])
  closePromotionsOnOutsideClick(event: MouseEvent): void {
    if (!this.promotionsOpen()) return;
    const target = event.target;
    if (target instanceof Element && target.closest('.pos-promotion-strip')) return;
    this.promotionsOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  closePromotionsOnEscape(): void {
    this.promotionsOpen.set(false);
  }
  readonly promotionHeadline = computed(() => {
    const list = this.promotions();
    return list.length ? list[Math.floor(this.now().getTime() / 6000) % list.length].name : '';
  });
  readonly closeReport = signal<CashSessionReport | null>(null);
  readonly printCount = signal(0);
  readonly denominationCounts = signal<Array<{ denomination: number; quantity: number }>>([]);
  readonly dialog = signal<PosDialog>(null);
  readonly scanQuery = signal('');
  readonly customerQuery = signal('');
  readonly now = signal(new Date());
  readonly isLoading = signal(true);
  readonly isSearching = signal(false);
  readonly isPreviewing = signal(false);
  readonly isSubmitting = signal(false);
  readonly isPrinting = signal(false);
  readonly error = signal<string | null>(null);
  readonly statusMessage = signal('Listo para escanear.');

  readonly openingModel = signal({ cash_register_id: '', opening_amount: 0, notes: '' });
  readonly openingForm = form(
    this.openingModel,
    (schema) => {
      required(schema.cash_register_id, { message: 'Selecciona una caja.' });
      min(schema.opening_amount, 0, { message: 'El fondo no puede ser negativo.' });
    },
    { injector: this.injector },
  );

  readonly movementModel = signal({
    type: 'cash_in' as CashMovementType,
    amount: 0,
    reason: '',
    reference: '',
  });
  readonly movementForm = form(
    this.movementModel,
    (schema) => {
      required(schema.type);
      min(schema.amount, 0.01, { message: 'Ingresa un importe mayor que cero.' });
      required(schema.reason, { message: 'Describe el motivo.' });
    },
    { injector: this.injector },
  );

  readonly closingModel = signal({ counted_cash: 0, difference_reason: '', notes: '' });
  readonly closingForm = form(
    this.closingModel,
    (schema) => {
      min(schema.counted_cash, 0, { message: 'El efectivo contado no puede ser negativo.' });
    },
    { injector: this.injector },
  );

  readonly customerModel = signal({
    identification: '',
    name: '',
    email: '',
    phone: '',
    address: '',
  });
  readonly customerForm = form(
    this.customerModel,
    (schema) => {
      required(schema.identification, { message: 'Ingresa la identificación.' });
      required(schema.name, { message: 'Ingresa el nombre del cliente.' });
    },
    { injector: this.injector },
  );

  readonly paymentModel = signal({
    credit_amount: 0,
    payment_term_id: '',
    payments: [] as PosPaymentLine[],
  });
  readonly creditEnabled = signal(false);
  readonly paymentForm = form(
    this.paymentModel,
    (schema) => {
      min(schema.credit_amount, 0);
      applyEach(schema.payments, (payment) => {
        required(payment.payment_method_id);
        min(payment.amount, 0.01, { message: 'El importe debe ser mayor que cero.' });
      });
    },
    { injector: this.injector },
  );

  readonly refundModel = signal({
    payment_method_id: '',
    reason: '',
    reference: '',
    restock: true,
    items: [] as Array<{ document_item_id: string; quantity: number }>,
  });
  readonly refundForm = form(
    this.refundModel,
    (schema) => {
      required(schema.payment_method_id);
      required(schema.reason, { message: 'Describe el motivo de la devolución.' });
      applyEach(schema.items, (item) => min(item.quantity, 0));
    },
    { injector: this.injector },
  );

  readonly liveTotals = computed(() => this.calculateLiveTotals(this.cart()));
  readonly total = computed(() => this.liveTotals().total);
  readonly subtotal = computed(() => this.liveTotals().subtotal);
  readonly taxTotal = computed(() => this.liveTotals().taxTotal);
  readonly discountTotal = computed(() => this.liveTotals().discountTotal);
  readonly promotionDiscountTotal = computed(() => this.fromCents(
    this.cart().reduce((total, line) => total + this.toCents(line.promotion_discount ?? 0), 0),
  ));
  readonly itemCount = computed(() =>
    this.cart().reduce((total, line) => total + line.quantity, 0),
  );
  readonly appliedAmount = computed(() =>
    this.paymentModel().payments.reduce((sum, line) => sum + Number(line.amount || 0), 0),
  );
  readonly paidAmount = computed(() =>
    this.paymentModel().payments.reduce(
      (sum, line) => sum + Math.min(Number(line.amount || 0), Number(line.received_amount || 0)),
      0,
    ),
  );
  readonly pendingAmount = computed(() =>
    this.fromCents(
      Math.max(
        0,
        this.toCents(this.total()) -
          this.toCents(this.paidAmount()) -
          this.toCents(this.advanceAmount()) -
          this.toCents(this.paymentModel().credit_amount),
      ),
    ),
  );
  readonly overappliedAmount = computed(() =>
    this.fromCents(
      Math.max(
        0,
        this.toCents(this.appliedAmount()) +
          this.toCents(this.advanceAmount()) +
          this.toCents(this.paymentModel().credit_amount) -
          this.toCents(this.total()),
      ),
    ),
  );
  readonly cashExcess = computed(() =>
    this.paymentModel().payments.reduce((sum, line) => {
      const method = this.setup()?.payment_methods.find(
        (item) => item.id === line.payment_method_id,
      );
      return method?.affects_cash
        ? sum + Math.max(0, Number(line.received_amount || 0) - Number(line.amount || 0))
        : sum;
    }, 0),
  );
  readonly cashChange = computed(() => (this.keepExcessAsAdvance() ? 0 : this.cashExcess()));
  readonly generatedAdvance = computed(() => (this.keepExcessAsAdvance() ? this.cashExcess() : 0));
  readonly advanceAllocations = computed(() => {
    let remaining = this.toCents(this.advanceAmount());
    const rows: Array<{ payment_id: string; amount: number }> = [];
    for (const credit of this.customerCredits()) {
      if (remaining <= 0) break;
      const amount = Math.min(remaining, this.toCents(credit.available_amount));
      if (amount > 0) rows.push({ payment_id: credit.payment_id, amount: this.fromCents(amount) });
      remaining -= amount;
    }
    return rows;
  });
  readonly canUseCredit = computed(
    () =>
      this.setup()?.allow_credit_sales === true && (this.setup()?.payment_terms.length ?? 0) > 0,
  );
  readonly availablePaymentMethod = computed(() => {
    const used = new Set(this.paymentModel().payments.map((line) => line.payment_method_id));
    return this.setup()?.payment_methods.find((method) => !used.has(method.id)) ?? null;
  });
  readonly receivedShortfall = computed(() =>
    this.fromCents(
      this.paymentModel().payments.reduce(
        (sum, line) =>
          sum + Math.max(0, this.toCents(line.amount) - this.toCents(line.received_amount)),
        0,
      ),
    ),
  );
  readonly canAddPayment = computed(
    () => this.availablePaymentMethod() !== null && this.receivedShortfall() > 0,
  );
  readonly paymentReady = computed(() => {
    const model = this.paymentModel();
    if (this.pendingAmount() !== 0 || this.overappliedAmount() !== 0) {
      return false;
    }
    if (
      this.advanceAmount() > this.customerCreditTotal() ||
      (this.advanceAmount() > 0 && !this.selectedCustomer())
    ) {
      return false;
    }
    if (this.keepExcessAsAdvance() && (!this.selectedCustomer() || this.cashExcess() <= 0)) {
      return false;
    }
    if (
      model.payments.some(
        (line) =>
          !line.payment_method_id ||
          Number(line.amount) <= 0 ||
          Number(line.received_amount) < Number(line.amount) ||
          (this.paymentRequiresReference(line.payment_method_id) && !line.reference?.trim()),
      )
    ) {
      return false;
    }
    if (!this.creditEnabled()) return Number(model.credit_amount) === 0;
    return (
      this.canUseCredit() &&
      Number(model.credit_amount) > 0 &&
      !!model.payment_term_id &&
      !!this.selectedCustomer()
    );
  });
  readonly canSell = computed(() => this.auth.hasPermission(PERMISSIONS.POS_SELL));
  readonly canReprint = computed(() => this.auth.hasPermission(PERMISSIONS.POS_REPRINT));
  readonly canCreateCustomer = computed(() => this.auth.hasPermission(PERMISSIONS.PARTNERS_CREATE));
  readonly canDiscount = computed(() => this.auth.hasPermission(PERMISSIONS.POS_DISCOUNT));
  readonly canSuspend = computed(() => this.auth.hasPermission(PERMISSIONS.POS_SUSPEND_SALE));
  readonly canResume = computed(() => this.auth.hasPermission(PERMISSIONS.POS_RESUME_SALE));
  readonly canRefund = computed(() => this.auth.hasPermission(PERMISSIONS.POS_REFUND));
  readonly canMoveCash = computed(() =>
    this.auth.hasAnyPermission([
      PERMISSIONS.CASH_IN,
      PERMISSIONS.CASH_OUT,
      PERMISSIONS.CASH_WITHDRAW,
    ]),
  );
  readonly canClose = computed(() => this.auth.hasPermission(PERMISSIONS.CASH_CLOSE));
  readonly selectedCustomerLabel = computed(
    () => this.selectedCustomer()?.name ?? 'Consumidor final',
  );
  readonly estimatedRefund = computed(() => {
    const sale = this.refundSale();
    if (!sale) return 0;
    return this.refundModel().items.reduce((total, row) => {
      const item = sale.items.find((current) => current.id === row.document_item_id);
      return item && item.quantity > 0
        ? total + (Number(item.total ?? 0) / item.quantity) * row.quantity
        : total;
    }, 0);
  });
  readonly denominationTotal = computed(() =>
    this.denominationCounts().reduce((total, row) => total + row.denomination * row.quantity, 0),
  );

  ngOnInit(): void {
    this.trackSearches();
    this.trackPreview();
    this.clockTimer = setInterval(() => {
      this.now.set(new Date());
      this.loadPromotions();
    }, 30_000);
    this.destroyRef.onDestroy(() => {
      if (this.clockTimer) clearInterval(this.clockTimer);
    });
    this.loadWorkspace();
    this.loadPromotions();
  }

  @HostListener('document:keydown', ['$event'])
  onShortcut(event: KeyboardEvent): void {
    if (event.defaultPrevented || this.isSubmitting()) return;
    if (event.key === 'Escape' && (this.productOptionsOpen() || this.customerOptionsOpen())) {
      event.preventDefault();
      this.closeSearchOptions();
    } else if (event.key === 'F2') {
      event.preventDefault();
      this.focusScanner();
    } else if (event.key === 'F4') {
      event.preventDefault();
      this.customerInput?.nativeElement.focus();
    } else if (event.key === 'F8') {
      event.preventDefault();
      this.openPayment();
    } else if (event.key === 'F9') {
      event.preventDefault();
      this.suspendSale();
    }
  }

  @HostListener('document:pointerdown', ['$event'])
  onDocumentPointerDown(event: PointerEvent): void {
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (this.productOptionsOpen() && !this.productCombobox?.nativeElement.contains(target)) {
      this.productOptionsOpen.set(false);
    }
    if (this.customerOptionsOpen() && !this.customerCombobox?.nativeElement.contains(target)) {
      this.customerOptionsOpen.set(false);
    }
  }

  private closeSearchOptions(): void {
    this.productOptionsOpen.set(false);
    this.customerOptionsOpen.set(false);
  }

  loadWorkspace(): void {
    this.isLoading.set(true);
    this.error.set(null);
    this.registersLoaded.set(false);
    this.pos
      .setup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (setup) => {
          this.setup.set(setup);
          this.session.set(setup.session);
          this.completeWorkspaceLoad();
          if (setup.session) this.prefetchOptions();
        },
        error: (error: HttpErrorResponse) => {
          this.error.set(this.apiMessage(error, 'No se pudo iniciar el punto de venta.'));
          this.isLoading.set(false);
        },
      });
    this.pos
      .registers()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (registers) => {
          this.registers.set(registers.filter((register) => register.active));
          this.registersLoaded.set(true);
          this.completeWorkspaceLoad();
        },
        error: (error: HttpErrorResponse) => {
          this.registersLoaded.set(true);
          if (!this.session())
            this.error.set(this.apiMessage(error, 'No se pudieron cargar las cajas.'));
          this.completeWorkspaceLoad();
        },
      });
  }

  private loadPromotions(): void {
    this.pos
      .todayPromotions()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ enabled, promotions }) => {
          const changed = this.promotionsEnabled() !== enabled ||
            JSON.stringify(this.promotions()) !== JSON.stringify(promotions);
          this.promotionsEnabled.set(enabled);
          this.promotionsLoadFailed.set(false);
          this.promotionsLoaded.set(true);
          this.promotions.set(promotions);
          if (changed && this.cart().length > 0) this.requestPreview();
        },
        error: () => {
          this.promotionsLoadFailed.set(true);
          this.promotionsLoaded.set(true);
          this.promotions.set([]);
        },
      });
  }

  productPromotion(product: Product): string | null {
    const matching = this.promotions().filter(
      (promotion) =>
        promotion.scope === 'all' ||
        (promotion.scope === 'product' && promotion.product_id === product.id) ||
        (promotion.scope === 'category' && promotion.category_id === product.category_id),
    );
    const offer = matching.find((promotion) => promotion.active_now) ?? matching[0];
    if (!offer) return null;
    const label = this.promotionSummary(offer);
    return offer.active_now ? `${offer.name} · ${label}` : `Programado: ${offer.name} · ${label}`;
  }

  productPromotionalPrice(product: Product): { amount: number } | null {
    const price = Number(product.price);
    if (!Number.isFinite(price) || price <= 0) return null;
    const { discount } = this.estimatePromotion(product.id, product.category_id, 1, price, 0);
    return discount > 0 ? { amount: this.fromCents(this.toCents(price - discount)) } : null;
  }

  lineDiscountedUnitPrice(line: PosCartLine): number {
    if (line.quantity <= 0) return 0;
    const gross = this.toCents(line.quantity * line.unit_price);
    const discount = Math.min(gross, this.toCents(line.discount + (line.promotion_discount ?? 0)));
    return this.fromCents(Math.round((gross - discount) / line.quantity));
  }

  promotionSummary(offer: PosPromotion): string {
    return offer.kind === 'percent'
      ? `${offer.value}% de descuento`
      : offer.kind === 'fixed'
        ? `$${offer.value} de descuento`
        : offer.kind === 'bundle'
          ? `Compra ${offer.buy_quantity} y recibe ${offer.get_quantity}`
          : 'Beneficio por compras';
  }

  private completeWorkspaceLoad(): void {
    const setup = this.setup();
    if (!setup) return;
    if (setup.session) {
      if (this.isLoading()) {
        this.isLoading.set(false);
        this.focusScanner();
      }
      return;
    }
    if (!this.registersLoaded()) return;
    this.openingModel.update((model) => ({
      ...model,
      cash_register_id: this.registers().find((register) => !register.occupied)?.id ?? '',
    }));
    this.dialog.set('opening');
    this.isLoading.set(false);
  }

  submitOpening(): void {
    submit(this.openingForm, async () => {
      this.isSubmitting.set(true);
      this.error.set(null);
      try {
        const model = this.openingModel();
        const session = await firstValueFrom(
          this.pos.openSession(model.cash_register_id, model.opening_amount, model.notes),
        );
        this.session.set(session);
        this.dialog.set(null);
        this.statusMessage.set(`Turno abierto en ${session.register.name}.`);
        this.focusScanner();
        this.prefetchOptions();
      } catch (error) {
        this.error.set(this.apiMessage(error, 'No se pudo abrir la caja.'));
      } finally {
        this.isSubmitting.set(false);
      }
    });
  }

  onScanInput(event: Event): void {
    const query = (event.target as HTMLInputElement).value;
    this.scanQuery.set(query);
    this.productOptionsOpen.set(true);
    this.productQueries.next(query);
  }

  showProductOptions(): void {
    if (this.suppressProductOptionsOnce) {
      this.suppressProductOptionsOnce = false;
      return;
    }
    this.productOptionsOpen.set(true);
    this.prefetchOptions();
    this.productResults.set(
      this.filterProducts(this.defaultProducts(), this.scanQuery().trim().toLocaleLowerCase()),
    );
    this.productQueries.next(this.scanQuery());
  }

  scanBarcode(): void {
    const barcode = this.scanQuery().trim();
    if (!barcode || !this.session()) return;
    this.isSearching.set(true);
    this.productsService
      .findByBarcode(barcode, this.session()?.register.warehouse_id, true)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSearching.set(false)),
      )
      .subscribe({
        next: (product) => this.addProduct(product),
        error: (error: HttpErrorResponse) => {
          this.error.set(
            this.apiMessage(error, `No encontramos el código ${barcode}. Busca por nombre o SKU.`),
          );
          this.focusScanner(false);
        },
      });
  }

  addProduct(product: Product): void {
    if (product.type === 'raw_material') {
      this.error.set(`${product.name} es materia prima y no se puede vender.`);
      return;
    }
    const price = Number(product.price);
    if (!Number.isFinite(price) || price < 0) {
      this.error.set(`${product.name} no tiene un precio de venta válido.`);
      return;
    }
    const current = this.cart().find((line) => line.product_id === product.id);
    const nextQuantity = (current?.quantity ?? 0) + 1;
    const stock = product.available_stock == null ? null : Number(product.available_stock);
    if (product.track_inventory !== false && stock !== null && nextQuantity > stock) {
      this.error.set(
        `Stock insuficiente para ${product.name}: hay ${this.quantity(stock)} disponible.`,
      );
      return;
    }
    if (current) {
      this.cart.update((lines) =>
        lines.map((line) =>
          line.product_id === product.id ? { ...line, quantity: nextQuantity } : line,
        ),
      );
    } else {
      this.cart.update((lines) => [
        ...lines,
        {
          product_id: product.id,
          category_id: product.category_id ?? null,
          type: product.type === 'service' ? 'service' : 'product',
          name: product.name,
          code: product.barcode || product.sku || 'Sin código',
          quantity: 1,
          unit_price: price,
          discount: 0,
          tax_id: product.tax_id ?? null,
          tax_rate: Number(product.tax?.percentage ?? 0),
          tax_included: product.tax_included === true,
          tax_configurable: !product.tax_id,
          available_stock: stock,
          track_inventory: product.track_inventory !== false,
          allow_fractional_quantity: product.allow_fractional_quantity === true,
          unit_symbol: product.base_unit?.symbol,
        },
      ]);
    }
    this.error.set(null);
    this.statusMessage.set(`${product.name} agregado. Cantidad ${this.quantity(nextQuantity)}.`);
    this.scanQuery.set('');
    this.productResults.set([]);
    this.productOptionsOpen.set(false);
    this.requestPreview();
    this.focusScanner();
  }

  updateLine(index: number, field: 'quantity' | 'unit_price' | 'discount', event: Event): void {
    if (field === 'unit_price' && this.cart()[index]?.type !== 'service') return;
    const value = Math.max(0, Number((event.target as HTMLInputElement).value) || 0);
    this.cart.update((lines) =>
      lines.map((line, current) => current === index
        ? { ...line, [field]: field === 'discount'
          ? Math.max(0, this.fromCents(this.toCents(value) - this.toCents(line.promotion_discount ?? 0)))
          : value }
        : line),
    );
    this.requestPreview();
  }

  updateLineTax(index: number, event: Event): void {
    const taxId = (event.target as HTMLSelectElement).value || null;
    const tax = this.setup()?.taxes.find((item) => item.id === taxId) ?? null;
    this.cart.update((lines) =>
      lines.map((line, current) =>
        current === index && line.tax_configurable
          ? { ...line, tax_id: tax?.id ?? null, tax_rate: Number(tax?.percentage ?? 0) }
          : line,
      ),
    );
    this.requestPreview();
  }

  removeLine(index: number): void {
    this.cart.update((lines) => lines.filter((_, current) => current !== index));
    this.requestPreview();
    this.focusScanner();
  }

  clearCart(): void {
    this.cart.set([]);
    this.preview.set(null);
    this.resumedDocumentId.set(null);
    this.statusMessage.set('Venta limpiada. Listo para escanear.');
    this.focusScanner();
  }

  onCustomerInput(event: Event): void {
    const query = (event.target as HTMLInputElement).value;
    this.customerQuery.set(query);
    this.selectedCustomer.set(null);
    this.clearCustomerCredit();
    this.customerOptionsOpen.set(true);
    this.customerQueries.next(query);
  }

  showCustomerOptions(): void {
    this.customerOptionsOpen.set(true);
    this.prefetchOptions();
    this.customerResults.set(
      this.filterCustomers(
        this.defaultCustomers(),
        this.customerQuery().trim().toLocaleLowerCase(),
      ),
    );
    this.customerQueries.next(this.customerQuery());
  }

  selectCustomer(customer: Partner): void {
    this.selectedCustomer.set(customer);
    this.clearCustomerCredit();
    this.customerQuery.set(customer.name);
    this.customerResults.set([]);
    this.customerOptionsOpen.set(false);
    this.statusMessage.set(`Cliente seleccionado: ${customer.name}.`);
    this.requestPreview();
    this.creditsLoading.set(true);
    this.pos
      .customerCredits(customer.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.creditsLoading.set(false)),
      )
      .subscribe({
        next: (balance) => {
          if (this.selectedCustomer()?.id !== customer.id) return;
          this.customerCredits.set(balance.credits);
          this.customerCreditTotal.set(balance.total);
        },
        error: () => {
          this.customerCredits.set([]);
          this.customerCreditTotal.set(0);
        },
      });
    this.focusScanner();
  }

  useFinalConsumer(): void {
    this.selectedCustomer.set(null);
    this.clearCustomerCredit();
    this.customerQuery.set('');
    this.customerResults.set([]);
    this.customerOptionsOpen.set(false);
    this.statusMessage.set('Venta asignada a consumidor final.');
    this.requestPreview();
    this.focusScanner();
  }

  submitCustomer(): void {
    submit(this.customerForm, async () => {
      this.isSubmitting.set(true);
      try {
        const model = this.customerModel();
        const customer = await firstValueFrom(
          this.customersService.create({
            ...model,
            type: 'customer',
            roles: ['customer'],
            identification_type: this.identificationType(model.identification),
            email: model.email || null,
            phone: model.phone || null,
            address: model.address || null,
            active: true,
          }),
        );
        this.selectCustomer(customer);
        this.customerModel.set({ identification: '', name: '', email: '', phone: '', address: '' });
        this.dialog.set(null);
      } catch (error) {
        this.error.set(this.apiMessage(error, 'No se pudo crear el cliente.'));
      } finally {
        this.isSubmitting.set(false);
      }
    });
  }

  openPayment(): void {
    if (
      !this.session() ||
      this.cart().length === 0 ||
      !this.preview() ||
      this.isPreviewing() ||
      !this.canSell()
    ) return;
    const method =
      this.setup()?.payment_methods.find((item) => item.affects_cash) ??
      this.setup()?.payment_methods[0];
    if (!method) {
      this.error.set('Configura al menos un medio de pago activo antes de cobrar.');
      return;
    }
    this.creditEnabled.set(false);
    this.advanceAmount.set(0);
    this.keepExcessAsAdvance.set(false);
    this.paymentModel.set({
      credit_amount: 0,
      payment_term_id: '',
      payments: [
        {
          payment_method_id: method.id,
          amount: this.total(),
          received_amount: this.total(),
          reference: '',
        },
      ],
    });
    this.saleKey = crypto.randomUUID();
    this.dialog.set('payment');
  }

  addPayment(): void {
    const method = this.availablePaymentMethod();
    const shortfall = this.receivedShortfall();
    if (!method || shortfall <= 0) return;
    this.paymentModel.update((model) => ({
      ...model,
      payments: [
        ...model.payments.map((line) => ({
          ...line,
          amount: this.fromCents(
            Math.min(this.toCents(line.amount), this.toCents(line.received_amount)),
          ),
        })),
        {
          payment_method_id: method.id,
          amount: shortfall,
          received_amount: 0,
          reference: '',
        },
      ],
    }));
  }

  removePayment(index: number): void {
    this.paymentModel.update((model) => {
      if (model.payments.length <= 1) return model;
      const removed = model.payments[index];
      if (!removed) return model;
      const remaining = model.payments.filter((_, current) => current !== index);
      return {
        ...model,
        payments: remaining.map((line, current) =>
          current === 0
            ? {
                ...line,
                amount: this.fromCents(this.toCents(line.amount) + this.toCents(removed.amount)),
              }
            : line,
        ),
      };
    });
  }

  updateReceived(index: number, event: Event): void {
    const received = Math.max(0, Number((event.target as HTMLInputElement).value) || 0);
    this.paymentModel.update((model) => ({
      ...model,
      payments: model.payments.map((line, current) =>
        current === index ? { ...line, received_amount: received } : line,
      ),
    }));
  }

  toggleCredit(event: Event): void {
    const enabled = (event.target as HTMLInputElement).checked && this.canUseCredit();
    const shortfall = this.receivedShortfall();
    this.creditEnabled.set(enabled);
    this.paymentModel.update((model) => ({
      ...model,
      payments: enabled
        ? model.payments.map((line) => ({
            ...line,
            amount: this.fromCents(
              Math.min(this.toCents(line.amount), this.toCents(line.received_amount)),
            ),
          }))
        : model.payments,
      credit_amount: enabled ? shortfall : 0,
      payment_term_id: enabled
        ? model.payment_term_id || this.setup()?.payment_terms[0]?.id || ''
        : '',
    }));
  }

  toggleCustomerCredit(event: Event): void {
    const enabled = (event.target as HTMLInputElement).checked && !!this.selectedCustomer();
    const amount = enabled
      ? this.fromCents(
          Math.min(
            this.toCents(this.customerCreditTotal()),
            Math.max(
              0,
              this.toCents(this.total()) - this.toCents(this.paymentModel().credit_amount),
            ),
          ),
        )
      : 0;
    this.advanceAmount.set(amount);
    this.rebalancePrimaryPayment();
  }

  toggleKeepExcess(event: Event): void {
    this.keepExcessAsAdvance.set(
      (event.target as HTMLInputElement).checked &&
        !!this.selectedCustomer() &&
        this.cashExcess() > 0,
    );
  }

  submitSale(): void {
    if (!this.paymentReady()) {
      this.error.set(
        'Define el total completo: corrige importes, efectivo recibido, referencias o crédito pendiente.',
      );
      return;
    }
    if (this.paymentModel().credit_amount > 0 && !this.selectedCustomer()) {
      this.error.set('Selecciona un cliente identificado para vender a crédito.');
      return;
    }
    submit(this.paymentForm, async () => {
      this.isSubmitting.set(true);
      this.error.set(null);
      try {
        const sale = await firstValueFrom(
          this.pos.sell(this.salePayload(), this.saleKey ?? crypto.randomUUID()),
        );
        this.result.set(sale);
        this.lastSaleVisible.set(true);
        this.printCount.set(0);
        this.dialog.set(null);
        this.cart.set([]);
        this.preview.set(null);
        this.paymentModel.set({ credit_amount: 0, payment_term_id: '', payments: [] });
        this.creditEnabled.set(false);
        this.advanceAmount.set(0);
        this.keepExcessAsAdvance.set(false);
        this.selectedCustomer.set(null);
        this.clearCustomerCredit();
        this.customerQuery.set('');
        this.customerResults.set([]);
        this.productResults.set([]);
        this.productOptionsOpen.set(false);
        this.customerOptionsOpen.set(false);
        this.resumedDocumentId.set(null);
        this.saleKey = null;
        this.statusMessage.set(`Venta ${sale.document.number || sale.document.id} registrada.`);
        this.focusScanner();
        void this.autoPrintTicket(sale);
      } catch (error) {
        this.error.set(
          this.apiMessage(
            error,
            'No se pudo registrar la venta. Corrige el problema y vuelve a intentar.',
          ),
        );
      } finally {
        this.isSubmitting.set(false);
      }
    });
  }

  async suspendSale(): Promise<void> {
    const session = this.session();
    if (!session || !this.canSuspend() || this.cart().length === 0 || this.resumedDocumentId())
      return;
    this.isSubmitting.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(
        this.pos.suspend({
          cash_session_id: session.id,
          partner_id: this.selectedCustomer()?.id ?? null,
          is_final_consumer: !this.selectedCustomer(),
          items: this.saleItems(),
          total: this.money(this.total()),
        }),
      );
      this.clearCart();
      this.selectedCustomer.set(null);
      this.customerQuery.set('');
      this.statusMessage.set('Venta suspendida sin afectar caja ni inventario.');
    } catch (error) {
      this.error.set(this.apiMessage(error, 'No se pudo suspender la venta.'));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  openSuspended(): void {
    if (!this.canResume()) return;
    this.isSubmitting.set(true);
    this.pos
      .suspended()
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (sales) => {
          this.suspendedSales.set(sales);
          this.dialog.set('suspended');
        },
        error: (error) =>
          this.error.set(this.apiMessage(error, 'No se pudieron cargar las ventas suspendidas.')),
      });
  }

  openRefund(): void {
    const registerId = this.session()?.cash_register_id;
    if (!registerId || !this.auth.hasPermission(PERMISSIONS.POS_REFUND)) return;
    this.isSubmitting.set(true);
    this.refundConfirmation.set(null);
    this.refundCreditNoteSource.set(null);
    this.refundSale.set(null);
    this.pos
      .salesForRefund(registerId)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (sales) => {
          this.refundableSales.set(sales);
          this.dialog.set('refund');
        },
        error: (error) =>
          this.error.set(
            this.apiMessage(error, 'No se pudieron cargar las ventas para devolución.'),
          ),
      });
  }

  selectRefundSale(sale: Invoice): void {
    const method =
      this.setup()?.payment_methods.find((item) => item.affects_cash) ??
      this.setup()?.payment_methods[0];
    this.refundSale.set(sale);
    this.refundModel.set({
      payment_method_id: method?.id ?? '',
      reason: '',
      reference: '',
      restock: true,
      items: sale.items.map((item) => ({ document_item_id: item.id ?? '', quantity: 0 })),
    });
  }

  submitRefund(): void {
    const session = this.session();
    const sale = this.refundSale();
    if (!session || !sale) return;
    const selectedItems = this.refundModel().items.filter((item) => item.quantity > 0);
    if (selectedItems.length === 0) {
      this.error.set('Ingresa la cantidad que el cliente devuelve.');
      return;
    }
    submit(this.refundForm, async () => {
      this.isSubmitting.set(true);
      try {
        const model = this.refundModel();
        const refund = await firstValueFrom(
          this.pos.refund(sale.id, {
            cash_session_id: session.id,
            payment_method_id: model.payment_method_id,
            reason: model.reason,
            reference: model.reference || null,
            restock: model.restock,
            items: selectedItems.map((item) => ({
              document_item_id: item.document_item_id,
              quantity: this.decimal(item.quantity, 6),
            })),
          }),
        );
        this.refundConfirmation.set(
          `Reembolso de ${this.money(Number(refund.total))} registrado. La nota de crédito consta como pendiente.`,
        );
        this.refundSale.set(null);
        this.refundCreditNoteSource.set(refund.fiscal_status === 'credit_note_required' ? { invoice: sale.id, refund: refund.id } : null);
        if (refund.fiscal_status === 'not_permitted') {
          this.refundConfirmation.set('Reembolso registrado. La factura de consumidor final transmitida al SRI no admite nota de crédito.');
        }
        this.refundableSales.update((sales) => sales.filter((item) => item.id !== sale.id));
      } catch (error) {
        this.error.set(this.apiMessage(error, 'No se pudo completar la devolución.'));
      } finally {
        this.isSubmitting.set(false);
      }
    });
  }

  async resumeSale(document: Invoice): Promise<void> {
    this.isSubmitting.set(true);
    try {
      const resumed = await firstValueFrom(this.pos.resume(document.id));
      this.cart.set(
        resumed.items.map((item) => ({
          product_id: item.product_id ?? '',
          type: item.product_type === 'service' ? 'service' : 'product',
          name: item.description,
          code: item.code || item.sku || 'Venta recuperada',
          quantity: Number(item.quantity),
          unit_price: Number(item.source_unit_price ?? item.unit_price),
          discount: Number(item.source_discount ?? item.discount ?? 0),
          tax_id: item.tax?.id ?? item.tax_id ?? null,
          tax_rate: Number(item.tax_rate ?? item.tax?.percentage ?? 0),
          tax_included: item.tax_included === true,
          tax_configurable: item.product_tax_id == null,
          available_stock: null,
          track_inventory: true,
          allow_fractional_quantity: true,
        })),
      );
      this.selectedCustomer.set(
        resumed.partner
          ? {
              id: resumed.partner.id,
              company_id: resumed.company_id,
              name: resumed.partner.name,
              type: 'customer',
              identification_type: 'passport',
              identification: resumed.partner.identification ?? undefined,
              email: resumed.partner.email ?? undefined,
              phone: resumed.partner.phone ?? undefined,
              address: resumed.partner.address ?? undefined,
            }
          : null,
      );
      this.customerQuery.set(resumed.partner?.name ?? '');
      this.resumedDocumentId.set(resumed.id);
      this.dialog.set(null);
      this.requestPreview();
      this.statusMessage.set('Venta recuperada. Revisa los datos antes de cobrar.');
      this.focusScanner();
    } catch (error) {
      this.error.set(this.apiMessage(error, 'La venta suspendida ya no está disponible.'));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  submitMovement(): void {
    const session = this.session();
    if (!session) return;
    submit(this.movementForm, async () => {
      this.isSubmitting.set(true);
      try {
        await firstValueFrom(
          this.pos.addMovement(
            session.id,
            this.movementModel().type,
            this.movementModel().amount,
            this.movementModel().reason,
            this.movementModel().reference,
          ),
        );
        this.movementModel.set({ type: 'cash_in', amount: 0, reason: '', reference: '' });
        this.dialog.set(null);
        this.statusMessage.set('Movimiento de caja registrado.');
      } catch (error) {
        this.error.set(this.apiMessage(error, 'No se pudo registrar el movimiento.'));
      } finally {
        this.isSubmitting.set(false);
      }
    });
  }

  submitClosing(): void {
    const session = this.session();
    if (!session) return;
    submit(this.closingForm, async () => {
      this.isSubmitting.set(true);
      try {
        const model = this.closingModel();
        const breakdown = this.denominationCounts().filter((row) => row.quantity > 0);
        const closed = await firstValueFrom(
          this.pos.closeSessionWithCount(
            session.id,
            model.counted_cash,
            model.notes,
            model.difference_reason,
            breakdown,
          ),
        );
        this.session.set(closed);
        if (closed.status === 'closed') {
          this.closeReport.set(await firstValueFrom(this.pos.report(closed.id)));
          this.statusMessage.set('Turno cerrado correctamente.');
        } else {
          this.statusMessage.set('Arqueo enviado para aprobación de supervisor.');
        }
      } catch (error) {
        this.error.set(this.apiMessage(error, 'No se pudo cerrar el turno.'));
      } finally {
        this.isSubmitting.set(false);
      }
    });
  }

  openClosing(): void {
    const denominations = this.session()?.register.settings?.denominations ?? [];
    this.denominationCounts.set(
      denominations.map((denomination) => ({ denomination: Number(denomination), quantity: 0 })),
    );
    this.closingModel.set({ counted_cash: 0, difference_reason: '', notes: '' });
    this.closeReport.set(null);
    this.dialog.set('closing');
  }

  updateDenomination(index: number, event: Event): void {
    const quantity = Math.max(0, Math.trunc(Number((event.target as HTMLInputElement).value) || 0));
    this.denominationCounts.update((rows) =>
      rows.map((row, current) => (current === index ? { ...row, quantity } : row)),
    );
    this.closingModel.update((model) => ({
      ...model,
      counted_cash: this.fromCents(this.toCents(this.denominationTotal())),
    }));
  }

  async printTicket(): Promise<void> {
    const sale = this.result();
    if (!sale || this.isPrinting() || !this.auth.hasPermission(PERMISSIONS.POS_REPRINT)) return;
    const width = this.session()?.register.settings?.receipt_width_mm ?? 80;
    this.isPrinting.set(true);
    try {
      if (!(await this.ticketPrinter.printDirect(sale, width, this.printCount() + 1))) {
        this.error.set(
          'No hay una impresora térmica directa configurada y disponible en esta estación.',
        );
        return;
      }
      const event = await firstValueFrom(this.pos.recordPrint(sale.document.id, 'ticket', width));
      this.printCount.set(event.print_count);
    } catch (error) {
      this.error.set(this.apiMessage(error, 'No se pudo registrar la impresión del ticket.'));
    } finally {
      this.isPrinting.set(false);
    }
  }

  private async autoPrintTicket(sale: PosSaleResult): Promise<void> {
    const width = this.session()?.register.settings?.receipt_width_mm ?? 80;
    this.isPrinting.set(true);
    try {
      if (!(await this.ticketPrinter.printDirect(sale, width))) return;
      const event = await firstValueFrom(this.pos.recordPrint(sale.document.id, 'ticket', width));
      if (this.result()?.document.id === sale.document.id) this.printCount.set(event.print_count);
    } catch {
      this.statusMessage.set(
        `Venta ${sale.document.number || sale.document.id} registrada. Revisa la impresora de tickets.`,
      );
    } finally {
      this.isPrinting.set(false);
    }
  }

  async openRide(): Promise<void> {
    const sale = this.result();
    if (!sale || !this.auth.hasPermission(PERMISSIONS.POS_REPRINT)) return;
    const popup = window.open('', '_blank');
    try {
      await firstValueFrom(this.pos.recordPrint(sale.document.id, 'ride'));
      const url = await firstValueFrom(this.invoices.rideViewUrl(sale.document.id));
      if (popup) popup.location.href = url;
    } catch (error) {
      popup?.close();
      this.error.set(
        this.apiMessage(
          error,
          'El RIDE aún no está disponible. Intenta cuando el SRI autorice el comprobante.',
        ),
      );
    }
  }

  sriStatusLabel(sale: PosSaleResult): string {
    const state = sale.document.sri_status || sale.document.sri_process?.state || 'queued';
    return (
      (
        {
          queued: 'Procesando',
          processing: 'Procesando',
          pending: 'Pendiente',
          received: 'Recibida',
          authorized: 'Autorizada',
          rejected: 'Rechazada',
          failed: 'Requiere revisión',
        } as Record<string, string>
      )[state] ?? state
    );
  }

  resultAppliedCredit(sale: PosSaleResult): number {
    return sale.applied_credits.reduce((total, row) => total + Number(row.amount || 0), 0);
  }

  resultGeneratedAdvance(sale: PosSaleResult): number {
    return sale.payments
      .filter((payment) => payment.is_advance)
      .reduce((total, payment) => total + Number(payment.amount || 0), 0);
  }

  closeDialog(): void {
    this.dialog.set(null);
    this.error.set(null);
    this.focusScanner();
  }

  isCashPayment(methodId: string): boolean {
    return (
      this.setup()?.payment_methods.find((method) => method.id === methodId)?.affects_cash === true
    );
  }

  paymentRequiresReference(methodId: string): boolean {
    return (
      this.setup()?.payment_methods.find((method) => method.id === methodId)?.requires_reference ===
      true
    );
  }

  private trackSearches(): void {
    this.productQueries
      .pipe(
        debounceTime(90),
        distinctUntilChanged(),
        switchMap((query) => {
          const term = query.trim().toLocaleLowerCase();
          if (term.length < 2) return of(this.filterProducts(this.defaultProducts(), term));
          return this.productsService
            .search(term, 12, this.session()?.register.warehouse_id, true)
            .pipe(catchError(() => of([])));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((products) => this.productResults.set(products));

    this.customerQueries
      .pipe(
        debounceTime(100),
        distinctUntilChanged(),
        switchMap((query) => {
          const term = query.trim().toLocaleLowerCase();
          if (term.length < 2) return of(this.filterCustomers(this.defaultCustomers(), term));
          return this.customersService
            .list({ search: term, limit: 10, role: 'customer' })
            .pipe(catchError(() => of([])));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((customers) =>
        this.customerResults.set(customers.filter((customer) => customer.active !== false)),
      );
  }

  private trackPreview(): void {
    this.previewRequests
      .pipe(
        switchMap(() => timer(50).pipe(switchMap(() => {
          if (this.cart().length === 0) return of(null);
          this.isPreviewing.set(true);
          return this.pos.preview(this.saleItems(), this.selectedCustomer()?.id ?? null).pipe(
            catchError((error) => {
              this.error.set(this.apiMessage(error, 'No se pudo calcular la venta.'));
              return of(null);
            }),
            finalize(() => this.isPreviewing.set(false)),
          );
        }))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((preview) => {
        this.preview.set(preview);
        if (!preview) return;
        const applied = preview?.promotions ?? [];
        this.cart.update((lines) =>
          lines.map((line, index) => ({
            ...line,
            promotion_discount: applied.find((offer) => offer.line === index)?.amount ?? 0,
            promotion_name: applied.find((offer) => offer.line === index)?.name ?? null,
          })),
        );
      });
  }

  private requestPreview(): void {
    this.preview.set(null);
    this.applyLocalPromotions();
    this.previewRequests.next();
  }

  private applyLocalPromotions(): void {
    this.cart.update((lines) => lines.map((line) => {
      const { discount, name } = this.estimatePromotion(
        line.product_id, line.category_id, line.quantity, line.unit_price, line.discount,
      );
      return { ...line, promotion_discount: discount, promotion_name: name };
    }));
  }

  private estimatePromotion(
    productId: string, categoryId: string | null | undefined, quantity: number,
    unitPrice: number, manualDiscount: number,
  ): { discount: number; name: string | null } {
    const gross = this.fromCents(this.toCents(quantity * unitPrice));
    let best = 0;
    let winner: PosPromotion | null = null;
    if (this.promotionsEnabled()) {
      for (const offer of this.promotions()) {
        if (!offer.active_now) continue;
        if (offer.scope !== 'all' &&
          !(offer.scope === 'product' && offer.product_id === productId) &&
          !(offer.scope === 'category' && categoryId && offer.category_id === categoryId)) continue;
        const value = Number(offer.value) || 0;
        const amount = offer.kind === 'percent'
          ? this.fromCents(this.toCents(gross * value / 100))
          : offer.kind === 'fixed'
            ? this.fromCents(this.toCents(Math.min(gross, value * quantity)))
            : offer.kind === 'bundle' && offer.buy_quantity && offer.get_quantity &&
                offer.get_quantity > offer.buy_quantity && quantity >= offer.get_quantity
              ? this.fromCents(this.toCents(
                  Math.floor(quantity / offer.get_quantity) *
                  (offer.get_quantity - offer.buy_quantity) * (gross / quantity),
                ))
              : 0;
        if (amount > best) {
          best = amount;
          winner = offer;
        }
      }
    }
    const discount = this.fromCents(Math.min(
      this.toCents(Math.max(0, gross - manualDiscount)), this.toCents(best),
    ));
    return { discount, name: discount > 0 ? winner?.name ?? null : null };
  }

  private prefetchOptions(): void {
    if (this.catalogPrefetchStarted) return;
    this.catalogPrefetchStarted = true;
    forkJoin({
      products: this.productsService
        .search('', 12, this.session()?.register.warehouse_id, true)
        .pipe(catchError(() => of([]))),
      customers: this.customersService
        .list({ limit: 10, role: 'customer' })
        .pipe(catchError(() => of([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ products, customers }) => {
        const activeCustomers = customers.filter((customer) => customer.active !== false);
        this.defaultProducts.set(products);
        this.defaultCustomers.set(activeCustomers);
        if (this.productOptionsOpen() && this.scanQuery().trim() === '') {
          this.productResults.set(products);
        }
        if (this.customerOptionsOpen() && this.customerQuery().trim() === '') {
          this.customerResults.set(activeCustomers);
        }
      });
  }

  private filterProducts(products: Product[], term: string): Product[] {
    const sellable = products.filter((product) => product.type !== 'raw_material');
    if (!term) return sellable;
    return sellable.filter((product) =>
      [product.name, product.sku, product.barcode].some((value) =>
        value?.toLocaleLowerCase().includes(term),
      ),
    );
  }

  private filterCustomers(customers: Partner[], term: string): Partner[] {
    if (!term) return customers;
    return customers.filter((customer) =>
      [customer.name, customer.identification, customer.email].some((value) =>
        value?.toLocaleLowerCase().includes(term),
      ),
    );
  }

  private salePayload(): PosSalePayload {
    const session = this.session();
    if (!session) throw new Error('No existe un turno abierto.');
    const model = this.paymentModel();
    return {
      cash_session_id: session.id,
      suspended_sale_id: this.resumedDocumentId() ?? undefined,
      partner_id: this.selectedCustomer()?.id ?? null,
      is_final_consumer: !this.selectedCustomer(),
      payment_term_id: model.credit_amount > 0 ? model.payment_term_id : null,
      credit_amount: this.money(model.credit_amount),
      keep_excess_as_advance: this.keepExcessAsAdvance(),
      advance_allocations: this.advanceAllocations().map((row) => ({
        payment_id: row.payment_id,
        amount: this.money(row.amount),
      })),
      payments: model.payments.map((line) => ({
        payment_method_id: line.payment_method_id,
        amount: this.money(line.amount),
        received_amount: this.money(Math.max(line.amount, line.received_amount)),
        reference: line.reference || undefined,
      })),
      items: this.saleItems(),
    };
  }

  private saleItems(): PosSalePayload['items'] {
    return this.cart().map((line) => ({
      product_id: line.product_id,
      tax_id: line.tax_id,
      description: line.name,
      quantity: this.decimal(line.quantity, 6),
      unit_price: this.decimal(line.unit_price, 6),
      discount: this.money(line.discount),
      tax_included: line.tax_included,
    }));
  }

  private clearCustomerCredit(): void {
    this.customerCredits.set([]);
    this.customerCreditTotal.set(0);
    this.advanceAmount.set(0);
    this.keepExcessAsAdvance.set(false);
  }

  private rebalancePrimaryPayment(): void {
    const due = this.fromCents(
      Math.max(
        0,
        this.toCents(this.total()) -
          this.toCents(this.advanceAmount()) -
          this.toCents(this.paymentModel().credit_amount),
      ),
    );
    const current = this.paymentModel().payments[0];
    const method = current?.payment_method_id
      ? current
      : this.setup()?.payment_methods[0]
        ? {
            payment_method_id: this.setup()!.payment_methods[0].id,
            amount: 0,
            received_amount: 0,
            reference: '',
          }
        : null;
    this.keepExcessAsAdvance.set(false);
    this.paymentModel.update((model) => ({
      ...model,
      payments: due > 0 && method ? [{ ...method, amount: due, received_amount: due }] : [],
    }));
  }

  private focusScanner(clear = true): void {
    queueMicrotask(() => {
      if (clear) this.scanQuery.set('');
      const input = this.scanInput?.nativeElement;
      if (input && document.activeElement !== input) {
        this.suppressProductOptionsOnce = true;
        input.focus();
      }
    });
  }

  private calculateLiveTotals(lines: PosCartLine[]): {
    subtotal: number;
    discountTotal: number;
    taxTotal: number;
    total: number;
  } {
    let subtotalCents = 0;
    let discountCents = 0;
    let taxCents = 0;

    for (const line of lines) {
      const gross = this.toCents(line.quantity * line.unit_price);
      const sourceDiscount = Math.min(
        gross,
        this.toCents(line.discount + (line.promotion_discount ?? 0)),
      );
      const net = Math.max(0, gross - sourceDiscount);
      const rate = Math.max(0, Number(line.tax_rate) || 0);

      if (line.tax_included && rate > 0) {
        const factor = 1 + rate / 100;
        const lineSubtotal = Math.round(net / factor);
        const normalizedGross = this.toCents(line.quantity * (line.unit_price / factor));
        subtotalCents += lineSubtotal;
        discountCents += Math.max(0, normalizedGross - lineSubtotal);
        taxCents += net - lineSubtotal;
      } else {
        const lineSubtotal = gross - sourceDiscount;
        subtotalCents += lineSubtotal;
        discountCents += sourceDiscount;
        taxCents += Math.round((lineSubtotal * rate) / 100);
      }
    }

    return {
      subtotal: this.fromCents(subtotalCents),
      discountTotal: this.fromCents(discountCents),
      taxTotal: this.fromCents(taxCents),
      total: this.fromCents(subtotalCents + taxCents),
    };
  }

  private apiMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (typeof error.error?.message === 'string') return error.error.message;
      const first = Object.values(error.error?.errors ?? {})
        .flat()
        .find((message) => typeof message === 'string');
      if (typeof first === 'string') return first;
    }
    return fallback;
  }

  private identificationType(value: string): 'ci' | 'ruc' | 'passport' {
    const length = value.replace(/\D/g, '').length;
    return length === 10 ? 'ci' : length === 13 ? 'ruc' : 'passport';
  }

  private money(value: number): string {
    return this.fromCents(this.toCents(value)).toFixed(2);
  }
  private decimal(value: number, scale: number): string {
    return Number.isFinite(value) ? value.toFixed(scale).replace(/\.?0+$/u, '') || '0' : '0';
  }
  private toCents(value: number): number {
    return Math.round((Number(value) || 0) * 100);
  }
  private fromCents(value: number): number {
    return value / 100;
  }
  quantity(value: number): string {
    return new Intl.NumberFormat('es-EC', { maximumFractionDigits: 6 }).format(value);
  }
}
